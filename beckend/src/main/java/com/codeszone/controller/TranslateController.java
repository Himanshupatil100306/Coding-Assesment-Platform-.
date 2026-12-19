package com.codeszone.controller;

import com.codeszone.service.TranslationService;
import com.codeszone.service.TranslationService.TranslationException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * POST /api/translate
 * Body: { "target": "mr", "texts": { "nav.home": "Home", ... } }
 * Returns: { "target": "mr", "translations": { "nav.home": "मुख्यपृष्ठ", ... } }
 *
 * Public on purpose (the login page needs it), so the request size is capped
 * and only whitelisted target languages are accepted to protect the API quota.
 */
@RestController
@RequestMapping("/api/translate")
public class TranslateController {

    private static final Logger log = LoggerFactory.getLogger(TranslateController.class);

    private static final int MAX_ENTRIES = 600;
    private static final int MAX_TEXT_LENGTH = 2_000;
    private static final int MAX_TOTAL_CHARS = 60_000;

    private final TranslationService translationService;

    public TranslateController(TranslationService translationService) {
        this.translationService = translationService;
    }

    public record TranslateRequest(String target, Map<String, String> texts) {}

    /** GET /api/translate/status -> { "configured": true, "languages": 98 }  (handy to check the API key is picked up) */
    @GetMapping("/status")
    public Map<String, Object> status() {
        return Map.of("configured", translationService.isConfigured(),
                "mode", translationService.mode(),
                "languages", TranslationService.SUPPORTED_TARGETS.size());
    }

    @PostMapping
    public ResponseEntity<?> translate(@RequestBody TranslateRequest request) {
        if (request == null || request.target() == null
                || !TranslationService.SUPPORTED_TARGETS.contains(request.target())) {
            return ResponseEntity.badRequest().body(Map.of("message", "Unsupported target language"));
        }

        Map<String, String> texts = request.texts();
        if (texts == null || texts.isEmpty() || texts.size() > MAX_ENTRIES) {
            return ResponseEntity.badRequest().body(Map.of("message", "Invalid number of texts"));
        }

        int total = 0;
        for (String value : texts.values()) {
            int len = value == null ? 0 : value.length();
            if (len > MAX_TEXT_LENGTH) {
                return ResponseEntity.badRequest().body(Map.of("message", "A text is too long"));
            }
            total += len;
        }
        if (total > MAX_TOTAL_CHARS) {
            return ResponseEntity.badRequest().body(Map.of("message", "Request too large"));
        }

        if (!translationService.isConfigured()) {
            return ResponseEntity.status(503).body(Map.of("message", "Translation service is not configured"));
        }

        try {
            Map<String, String> translated = translationService.translate(request.target(), texts);
            return ResponseEntity.ok(Map.of("target", request.target(), "translations", translated));
        } catch (TranslationException ex) {
            // The real reason (bad key, API not enabled, billing off, quota...) goes to the server log only.
            log.error("Translation to '{}' failed: {}", request.target(), ex.getMessage());
            return ResponseEntity.status(502).body(Map.of("message", "Translation failed. Please try again later."));
        }
    }
}
