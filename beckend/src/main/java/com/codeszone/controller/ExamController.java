package com.codeszone.controller;

import com.codeszone.service.ExamGrader;
import com.codeszone.service.ExamService;
import com.codeszone.service.InvitationService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Candidate endpoints. All need a login; ownership and invitation checks are in ExamService. */
@RestController
@RequestMapping("/api/exams")
@RequiredArgsConstructor
public class ExamController {

    private final ExamService service;
    private final ExamGrader grader;
    private final InvitationService invitations;

    public record Link(@NotBlank @Size(max = 100) String token) {
    }

    public record Start(@NotBlank @Size(max = 100) String token, Boolean rulesAccepted, Boolean cameraReady, Boolean fullScreenReady) {
    }

    public record Answer(@Size(max = 10) List<Integer> selected, @Size(max = 50000) String text,
                         @Size(max = 20) String language, Long revision) {
    }

    public record Code(@NotBlank @Size(max = 20) String language, @NotBlank @Size(max = 50000) String code,
                       @Size(max = 10000) String customInput) {
    }

    public record Event(@NotBlank @Size(max = 30) String type, Integer durationSeconds) {
    }

    /** Public: the emailed link itself is the credential. Returns a token that only works for the exam endpoints. */
    @PostMapping("/join")
    public Map<String, Object> join(@Valid @RequestBody Link link) {
        return invitations.join(link.token());
    }

    @PostMapping("/session")
    public Map<String, Object> session(Authentication auth, @Valid @RequestBody Link link) {
        return service.session(auth.getName(), link.token());
    }

    @PostMapping("/start")
    public Map<String, Object> start(Authentication auth, @Valid @RequestBody Start s) {
        return service.start(auth.getName(), s.token(), Boolean.TRUE.equals(s.rulesAccepted()),
                Boolean.TRUE.equals(s.cameraReady()), Boolean.TRUE.equals(s.fullScreenReady()));
    }

    @GetMapping("/attempts/{id}")
    public Map<String, Object> state(Authentication auth, @PathVariable Long id) {
        return service.state(auth.getName(), id);
    }

    @PutMapping("/attempts/{id}/answers/{questionId}")
    public Map<String, Object> save(Authentication auth, @PathVariable Long id, @PathVariable Long questionId,
                                    @Valid @RequestBody Answer a) {
        return service.save(auth.getName(), id, questionId, a.selected(), a.text(), a.language(), revision(a), false);
    }

    @PostMapping("/attempts/{id}/answers/{questionId}/submit")
    public Map<String, Object> submitAnswer(Authentication auth, @PathVariable Long id, @PathVariable Long questionId,
                                            @Valid @RequestBody Answer a) {
        Map<String, Object> saved = new LinkedHashMap<>(
                service.save(auth.getName(), id, questionId, a.selected(), a.text(), a.language(), revision(a), true));
        if (Boolean.TRUE.equals(saved.get("coding"))) {
            saved.put("evaluation", grader.evaluateNow(id, questionId)); // ownership was checked by save()
        }
        return saved;
    }

    @PostMapping("/attempts/{id}/answers/{questionId}/run")
    public Map<String, Object> run(Authentication auth, @PathVariable Long id, @PathVariable Long questionId,
                                   @Valid @RequestBody Code c) {
        return service.run(auth.getName(), id, questionId, c.language(), c.code(), c.customInput());
    }

    @PutMapping("/attempts/{id}/position/{questionId}")
    public ResponseEntity<Void> position(Authentication auth, @PathVariable Long id, @PathVariable Long questionId) {
        service.position(auth.getName(), id, questionId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/attempts/{id}/submit")
    public Map<String, Object> submit(Authentication auth, @PathVariable Long id) {
        return service.submit(auth.getName(), id);
    }

    @PostMapping("/attempts/{id}/events")
    public Map<String, Object> event(Authentication auth, @PathVariable Long id, @Valid @RequestBody Event e) {
        return service.event(auth.getName(), id, e.type(), e.durationSeconds());
    }

    private static long revision(Answer a) {
        return a.revision() == null ? 0 : a.revision();
    }
}
