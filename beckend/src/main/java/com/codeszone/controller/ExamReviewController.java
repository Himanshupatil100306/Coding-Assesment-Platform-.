package com.codeszone.controller;

import com.codeszone.service.ExamReviewService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/** Organizer only: the service checks that the assessment belongs to the caller. */
@RestController
@RequestMapping("/api/assessments/{publicId}/review")
@RequiredArgsConstructor
public class ExamReviewController {

    private final ExamReviewService service;

    public record Decision(@NotBlank @Size(max = 30) String decision, @Size(max = 1000) String note) {
    }

    public record Settings(@NotNull Boolean showEventWarnings, @NotNull @Min(1) @Max(100) Integer reviewThreshold) {
    }

    @GetMapping
    public Map<String, Object> overview(Authentication auth, @PathVariable String publicId) {
        return service.overview(auth.getName(), publicId);
    }

    @GetMapping("/{attemptId}")
    public Map<String, Object> detail(Authentication auth, @PathVariable String publicId, @PathVariable Long attemptId) {
        return service.detail(auth.getName(), publicId, attemptId);
    }

    @PutMapping("/{attemptId}")
    public ResponseEntity<Void> review(Authentication auth, @PathVariable String publicId, @PathVariable Long attemptId,
                                       @Valid @RequestBody Decision d) {
        service.review(auth.getName(), publicId, attemptId, d.decision(), d.note());
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/settings")
    public ResponseEntity<Void> settings(Authentication auth, @PathVariable String publicId, @Valid @RequestBody Settings s) {
        service.settings(auth.getName(), publicId, s.showEventWarnings(), s.reviewThreshold());
        return ResponseEntity.noContent().build();
    }
}
