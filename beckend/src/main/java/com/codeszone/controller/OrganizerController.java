package com.codeszone.controller;

import com.codeszone.dto.OrganizerApplicationForm;
import com.codeszone.entity.DocumentType;
import com.codeszone.entity.OrganizerApplication;
import com.codeszone.entity.OrganizerDocument;
import com.codeszone.service.OrganizerException;
import com.codeszone.service.OrganizerNotifier;
import com.codeszone.service.OrganizerService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.multipart.MultipartHttpServletRequest;

import java.nio.charset.StandardCharsets;
import java.util.EnumMap;
import java.util.Map;

@RestController
@RequiredArgsConstructor
public class OrganizerController {

    private final OrganizerService service;
    private final OrganizerNotifier notifier;

    @GetMapping("/api/organizer/application")
    public Map<String, Object> mine(Authentication auth) {
        return service.mine(auth.getName());
    }

    /** Creates the application, or resubmits it when a resubmission was requested. */
    @PostMapping(value = "/api/organizer/application", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Map<String, Object>> submit(Authentication auth,
                                                      @Valid @ModelAttribute OrganizerApplicationForm form,
                                                      MultipartHttpServletRequest request) {
        Map<DocumentType, MultipartFile> files = new EnumMap<>(DocumentType.class);
        request.getMultiFileMap().forEach((name, list) -> {
            DocumentType type;
            try {
                type = DocumentType.valueOf(name);
            } catch (IllegalArgumentException e) {
                throw new OrganizerException(400, "INVALID_FILE", "Unknown document type.");
            }
            if (list.size() != 1) {
                throw new OrganizerException(400, "INVALID_FILE", "Upload one file per document type.");
            }
            files.put(type, list.get(0));
        });
        OrganizerApplication saved = service.submit(auth.getName(), form, files);
        notifier.statusChanged(saved);
        return ResponseEntity.status(HttpStatus.CREATED).body(service.mine(auth.getName()));
    }

    @DeleteMapping("/api/organizer/application")
    public Map<String, Object> delete(Authentication auth) {
        service.delete(auth.getName());
        return service.mine(auth.getName());
    }

    @GetMapping("/api/organizer/application/documents/{documentId}")
    public ResponseEntity<byte[]> download(Authentication auth, @PathVariable Long documentId) {
        return file(service.ownDocument(auth.getName(), documentId));
    }

    /** Reaching this method means the organizer interceptor has already approved the request. */
    @GetMapping("/api/assessments/create-access")
    public Map<String, Object> createAccess() {
        return Map.of("allowed", true);
    }

    static ResponseEntity<byte[]> file(OrganizerDocument document) {
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(document.getContentType()))
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                        .filename(document.getOriginalName(), StandardCharsets.UTF_8).build().toString())
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .header("X-Content-Type-Options", "nosniff")
                .body(document.getContent());
    }
}
