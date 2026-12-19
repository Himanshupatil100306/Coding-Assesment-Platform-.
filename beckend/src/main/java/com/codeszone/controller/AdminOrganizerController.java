package com.codeszone.controller;

import com.codeszone.entity.ApplicationStatus;
import com.codeszone.entity.OrganizerApplication;
import com.codeszone.service.OrganizerNotifier;
import com.codeszone.service.OrganizerService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** Under /api/admin, so SecurityConfig already requires the ADMIN role. */
@RestController
@RequestMapping("/api/admin/organizer-applications")
@RequiredArgsConstructor
public class AdminOrganizerController {

    public record Decision(@NotNull ApplicationStatus status, @Size(max = 1000) String note) {
    }

    public record NoteRequest(@NotBlank(message = "Write a note first") @Size(max = 1000) String note) {
    }

    private final OrganizerService service;
    private final OrganizerNotifier notifier;

    @GetMapping
    public List<Map<String, Object>> list(Authentication auth, @RequestParam(required = false) ApplicationStatus status) {
        return service.list(auth.getName(), status);
    }

    @GetMapping("/stats")
    public Map<String, Long> stats(Authentication auth) {
        return service.stats(auth.getName());
    }

    @PostMapping("/{id}/notes")
    public Map<String, Object> addNote(Authentication auth, @PathVariable Long id, @Valid @RequestBody NoteRequest request) {
        service.addNote(auth.getName(), id, request.note());
        return service.detail(auth.getName(), id);
    }

    @GetMapping("/{id}")
    public Map<String, Object> detail(Authentication auth, @PathVariable Long id) {
        return service.detail(auth.getName(), id);
    }

    @PostMapping("/{id}/decision")
    public Map<String, Object> decide(Authentication auth, @PathVariable Long id, @Valid @RequestBody Decision decision) {
        OrganizerApplication saved = service.decide(auth.getName(), id, decision.status(), decision.note());
        notifier.statusChanged(saved);
        return service.detail(auth.getName(), id);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(Authentication auth, @PathVariable Long id) {
        service.adminDelete(auth.getName(), id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{id}/documents/{documentId}")
    public ResponseEntity<byte[]> download(Authentication auth, @PathVariable Long id, @PathVariable Long documentId) {
        return OrganizerController.file(service.adminDocument(auth.getName(), id, documentId));
    }
}
