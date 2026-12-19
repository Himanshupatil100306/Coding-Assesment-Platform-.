package com.codeszone.controller;

import com.codeszone.service.AssessmentService;
import com.codeszone.service.InvitationService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Map;

/** All endpoints need a login. Writes under /api/assessments also need an approved organizer. */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class InvitationController {

    private final InvitationService service;
    private final AssessmentService assessments;

    public record Link(@NotBlank @Size(max = 100) String token) {
    }

    public record Schedule(@NotNull LocalDate examDate, @NotNull LocalTime startTime, @NotNull LocalTime endTime,
                           @NotBlank @Size(max = 60) String timeZone) {
    }

    @GetMapping("/assessments/{publicId}/invitations")
    public Map<String, Object> tracking(Authentication auth, @PathVariable String publicId) {
        return service.tracking(auth.getName(), publicId);
    }

    @PostMapping("/assessments/{publicId}/invitations/{id}/resend")
    public ResponseEntity<Void> resend(Authentication auth, @PathVariable String publicId, @PathVariable Long id) {
        service.resend(auth.getName(), publicId, id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/assessments/{publicId}/invitations/{id}/revoke")
    public ResponseEntity<Void> revoke(Authentication auth, @PathVariable String publicId, @PathVariable Long id) {
        service.revoke(auth.getName(), publicId, id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/assessments/test-email")
    public Map<String, Object> testEmail(Authentication auth) {
        return service.sendTest(auth.getName());
    }

    @PostMapping("/assessments/{publicId}/reschedule")
    public Map<String, Object> reschedule(Authentication auth, @PathVariable String publicId, @Valid @RequestBody Schedule s) {
        return assessments.reschedule(auth.getName(), publicId, s.examDate(), s.startTime(), s.endTime(), s.timeZone());
    }

    @PostMapping("/invitations/lookup")
    public Map<String, Object> lookup(Authentication auth, @Valid @RequestBody Link link) {
        return service.lookup(auth.getName(), link.token());
    }

    @PostMapping("/invitations/accept")
    public Map<String, Object> accept(Authentication auth, @Valid @RequestBody Link link) {
        return service.accept(auth.getName(), link.token());
    }
}
