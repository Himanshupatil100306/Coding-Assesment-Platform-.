package com.codeszone.controller;

import com.codeszone.entity.PracticeCertificate;
import com.codeszone.entity.Submission;
import com.codeszone.entity.SubmissionStatus;
import com.codeszone.entity.User;
import com.codeszone.repository.PracticeCertificateRepository;
import com.codeszone.repository.SubmissionRepository;
import com.codeszone.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

/** Read-only user activity for the admin. Under /api/admin, so only the ADMIN role can call it. */
@RestController
@RequestMapping("/api/admin/user-insights")
@RequiredArgsConstructor
public class AdminUserController {

    private final UserRepository userRepository;
    private final SubmissionRepository submissionRepository;
    private final PracticeCertificateRepository certificateRepository;

    @GetMapping
    @Transactional(readOnly = true)
    public List<Map<String, Object>> list() {
        Map<Long, List<Submission>> submissions = submissionRepository.findAll().stream()
                .collect(Collectors.groupingBy(s -> s.getUser().getId()));
        Map<Long, Long> certificates = certificateRepository.findAll().stream()
                .filter(c -> !Boolean.TRUE.equals(c.getRevoked()))
                .collect(Collectors.groupingBy(PracticeCertificate::getUserId, Collectors.counting()));

        return userRepository.findAll().stream()
                .map(u -> summary(u, submissions.getOrDefault(u.getId(), List.of()),
                        certificates.getOrDefault(u.getId(), 0L)))
                .toList();
    }

    @GetMapping("/{id}")
    @Transactional(readOnly = true)
    public ResponseEntity<?> detail(@PathVariable Long id) {
        User user = userRepository.findById(id).orElse(null);
        if (user == null) return ResponseEntity.status(404).body(Map.of("message", "User not found"));

        List<Submission> submissions = submissionRepository.findAll().stream()
                .filter(s -> s.getUser().getId().equals(id))
                .sorted(Comparator.comparing(Submission::getSubmittedAt,
                        Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
        List<PracticeCertificate> certificates = certificateRepository.findByUserIdOrderByIssuedAtDesc(id);

        Map<String, Object> result = summary(user, submissions,
                certificates.stream().filter(c -> !Boolean.TRUE.equals(c.getRevoked())).count());
        result.put("languages", submissions.stream()
                .collect(Collectors.groupingBy(Submission::getLanguage, TreeMap::new, Collectors.counting())));
        result.put("recent", submissions.stream().limit(8).map(s -> {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", s.getId());
            row.put("problem", s.getProblem().getTitle());
            row.put("language", s.getLanguage());
            row.put("status", s.getStatus().name());
            row.put("submittedAt", text(s.getSubmittedAt()));
            return row;
        }).toList());
        result.put("certificateList", certificates.stream().map(c -> {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", c.getId());
            row.put("title", c.getTitle());
            row.put("issuedAt", text(c.getIssuedAt()));
            row.put("revoked", Boolean.TRUE.equals(c.getRevoked()));
            return row;
        }).toList());
        return ResponseEntity.ok(result);
    }

    /** Never includes the password. */
    private static Map<String, Object> summary(User user, List<Submission> submissions, long certificates) {
        List<Submission> accepted = submissions.stream()
                .filter(s -> s.getStatus() == SubmissionStatus.ACCEPTED)
                .toList();
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("id", user.getId());
        row.put("name", user.getName());
        row.put("email", user.getEmail());
        row.put("role", user.getRole().name());
        row.put("active", user.isActive());
        row.put("joinedAt", text(user.getCreatedAt()));
        row.put("submissions", submissions.size());
        row.put("accepted", accepted.size());
        row.put("solved", accepted.stream().map(s -> s.getProblem().getId()).distinct().count());
        row.put("lastActive", text(submissions.stream().map(Submission::getSubmittedAt)
                .filter(Objects::nonNull).max(Comparator.naturalOrder()).orElse(null)));
        row.put("certificates", certificates);
        return row;
    }

    private static String text(LocalDateTime value) {
        return value == null ? null : value.toString();
    }
}
