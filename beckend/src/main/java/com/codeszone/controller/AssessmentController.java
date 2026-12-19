package com.codeszone.controller;

import com.codeszone.dto.AssessmentRequest;
import com.codeszone.entity.Assessment;
import com.codeszone.service.AssessmentInviter;
import com.codeszone.service.AssessmentService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/** Changing requests are also blocked for non-organizers by OrganizerAccessConfig. */
@RestController
@RequestMapping("/api/assessments")
@RequiredArgsConstructor
public class AssessmentController {

    private final AssessmentService service;
    private final AssessmentInviter inviter;

    @GetMapping("/overview")
    public Map<String, Object> overview(Authentication auth) {
        return service.overview(auth.getName());
    }

    @GetMapping("/form-context")
    public Map<String, Object> formContext(Authentication auth) {
        return service.formContext(auth.getName());
    }

    @GetMapping("/{publicId}")
    public Map<String, Object> get(Authentication auth, @PathVariable String publicId) {
        return service.get(auth.getName(), publicId);
    }

    @PostMapping
    public ResponseEntity<Map<String, Object>> create(Authentication auth, @Valid @RequestBody AssessmentRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(auth.getName(), request));
    }

    @PutMapping("/{publicId}")
    public Map<String, Object> update(Authentication auth, @PathVariable String publicId, @Valid @RequestBody AssessmentRequest request) {
        return service.update(auth.getName(), publicId, request);
    }

    @PostMapping("/{publicId}/publish")
    public Map<String, Object> publish(Authentication auth, @PathVariable String publicId) {
        Assessment published = service.publish(auth.getName(), publicId); // emails are queued, not sent here
        return Map.of("id", published.getPublicId(), "invitationsSending", inviter.mailConfigured());
    }

    @PostMapping("/{publicId}/cancel")
    public Map<String, Object> cancel(Authentication auth, @PathVariable String publicId) {
        return service.cancel(auth.getName(), publicId);
    }

    @DeleteMapping("/{publicId}")
    public ResponseEntity<Void> delete(Authentication auth, @PathVariable String publicId) {
        service.deleteDraft(auth.getName(), publicId);
        return ResponseEntity.noContent().build();
    }
}
