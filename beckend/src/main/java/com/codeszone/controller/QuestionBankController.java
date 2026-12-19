package com.codeszone.controller;

import com.codeszone.dto.QuestionRequest;
import com.codeszone.service.QuestionBankService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/** Organizer-only. There is deliberately no candidate endpoint that returns stored questions. */
@RestController
@RequestMapping("/api/questions")
@RequiredArgsConstructor
public class QuestionBankController {

    private final QuestionBankService service;

    @GetMapping
    public Map<String, Object> list(Authentication auth,
                                    @RequestParam(required = false) String search,
                                    @RequestParam(required = false) String difficulty,
                                    @RequestParam(required = false) String language,
                                    @RequestParam(required = false) String type,
                                    @RequestParam(required = false) String category) {
        return service.list(auth.getName(), search, difficulty, language, type, category);
    }

    @GetMapping("/{publicId}")
    public Map<String, Object> get(Authentication auth, @PathVariable String publicId) {
        return service.get(auth.getName(), publicId);
    }

    @GetMapping("/{publicId}/preview")
    public Map<String, Object> preview(Authentication auth, @PathVariable String publicId) {
        return service.preview(auth.getName(), publicId);
    }

    @PostMapping("/import-problems")
    public Map<String, Object> importProblems(Authentication auth) {
        return service.importProblems(auth.getName());
    }

    @PostMapping
    public ResponseEntity<Map<String, Object>> create(Authentication auth, @Valid @RequestBody QuestionRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(auth.getName(), request));
    }

    @PutMapping("/{publicId}")
    public Map<String, Object> update(Authentication auth, @PathVariable String publicId, @Valid @RequestBody QuestionRequest request) {
        return service.update(auth.getName(), publicId, request);
    }

    @DeleteMapping("/{publicId}")
    public ResponseEntity<Void> delete(Authentication auth, @PathVariable String publicId) {
        service.delete(auth.getName(), publicId);
        return ResponseEntity.noContent().build();
    }
}
