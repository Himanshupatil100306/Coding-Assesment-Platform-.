package com.codeszone.controller;

import com.codeszone.entity.User;
import com.codeszone.repository.UserRepository;
import com.codeszone.service.CompetitionService;
import com.codeszone.service.CompetitionService.ApiException;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** Competitions as seen by logged-in users. Every endpoint needs a valid login (see SecurityConfig). */
@RestController
@RequestMapping("/api/competitions")
@RequiredArgsConstructor
public class CompetitionController {

    private final CompetitionService competitionService;
    private final UserRepository userRepository;

    private User currentUser(Authentication auth) {
        if (auth == null || auth.getName() == null) {
            throw new ApiException(401, "UNAUTHORIZED", "Please log in first.");
        }
        return userRepository.findByEmail(auth.getName())
                .orElseThrow(() -> new ApiException(401, "UNAUTHORIZED", "Please log in first."));
    }

    @GetMapping
    public ResponseEntity<?> list(Authentication auth) {
        return ResponseEntity.ok(competitionService.listForUser(currentUser(auth)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> detail(@PathVariable Long id, Authentication auth) {
        return ResponseEntity.ok(competitionService.detail(currentUser(auth), id));
    }

    @PostMapping("/{id}/join")
    public ResponseEntity<?> join(@PathVariable Long id, @RequestBody Map<String, Object> form, Authentication auth) {
        return ResponseEntity.ok(competitionService.join(currentUser(auth), id, form));
    }

    /** The participant presses Start: their personal time limit begins. */
    @PostMapping("/{id}/begin")
    public ResponseEntity<?> begin(@PathVariable Long id, Authentication auth) {
        return ResponseEntity.ok(competitionService.begin(currentUser(auth), id));
    }

    /** The participant ends their own exam early (over for them only; their score stays). */
    @PostMapping("/{id}/finish")
    public ResponseEntity<?> finish(@PathVariable Long id, Authentication auth) {
        return ResponseEntity.ok(competitionService.finish(currentUser(auth), id));
    }

    /** The browser reports that the participant switched tab / window or left full screen during the exam. */
    @PostMapping("/{id}/violation")
    public ResponseEntity<?> violation(@PathVariable Long id, @RequestBody Map<String, Object> payload, Authentication auth) {
        Object type = payload.get("type");
        return ResponseEntity.ok(competitionService.reportViolation(currentUser(auth), id, type == null ? null : type.toString()));
    }

    /** The pass certificate of the logged-in participant (issued on first request, only if they passed). */
    @PostMapping("/{id}/certificate")
    public ResponseEntity<?> certificate(@PathVariable Long id, Authentication auth) {
        return ResponseEntity.ok(competitionService.certificateFor(currentUser(auth), id));
    }

    @PostMapping("/{id}/run")
    public ResponseEntity<?> run(@PathVariable Long id, @RequestBody Map<String, Object> payload, Authentication auth) {
        User user = currentUser(auth);
        return ResponseEntity.ok(competitionService.run(user, id, problemId(payload), language(payload), code(payload)));
    }

    @PostMapping("/{id}/submit")
    public ResponseEntity<?> submit(@PathVariable Long id, @RequestBody Map<String, Object> payload, Authentication auth) {
        User user = currentUser(auth);
        return ResponseEntity.ok(competitionService.submit(user, id, problemId(payload), language(payload), code(payload)));
    }

    /** Global ranking: total score and number of contests attended per user, over all contests. */
    @GetMapping("/global-leaderboard")
    public ResponseEntity<?> globalLeaderboard() {
        return ResponseEntity.ok(competitionService.globalLeaderboard());
    }

    @GetMapping("/{id}/leaderboard")
    public ResponseEntity<?> leaderboard(@PathVariable Long id) {
        return ResponseEntity.ok(competitionService.leaderboard(id));
    }

    @GetMapping("/{id}/my-submissions")
    public ResponseEntity<?> mySubmissions(@PathVariable Long id, Authentication auth) {
        return ResponseEntity.ok(competitionService.mySubmissions(currentUser(auth), id));
    }

    /** Which problem of a 3-problem contest the code is for (ignored by one-problem contests). */
    private static Long problemId(Map<String, Object> payload) {
        Object value = payload.get("problemId");
        if (value instanceof Number n) return n.longValue();
        if (value == null) return null;
        try {
            return Long.parseLong(value.toString());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static String language(Map<String, Object> payload) {
        return String.valueOf(payload.getOrDefault("language", "java"));
    }

    private static String code(Map<String, Object> payload) {
        Object code = payload.get("code");
        return code == null ? "" : code.toString();
    }
}
