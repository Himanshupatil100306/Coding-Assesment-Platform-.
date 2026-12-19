package com.codeszone.controller;

import com.codeszone.entity.CertificationRule;
import com.codeszone.entity.PracticeCertificate;
import com.codeszone.entity.Submission;
import com.codeszone.entity.SubmissionStatus;
import com.codeszone.entity.User;
import com.codeszone.repository.CertificationRuleRepository;
import com.codeszone.repository.PracticeCertificateRepository;
import com.codeszone.repository.SubmissionRepository;
import com.codeszone.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.*;

/** Milestone certificates for practice problems. Progress is always worked out on the server. */
@RestController
@RequestMapping("/api/certifications")
@RequiredArgsConstructor
public class CertificationController {

    private final UserRepository userRepository;
    private final SubmissionRepository submissionRepository;
    private final PracticeCertificateRepository certificateRepository;
    private final CertificationRuleRepository ruleRepository;

    /** The user's progress. Any milestone that has been reached gets its certificate here. */
    @GetMapping
    public ResponseEntity<?> mine(Authentication auth) {
        User user = userRepository.findByEmail(auth.getName()).orElse(null);
        if (user == null) return ResponseEntity.status(401).build();

        // Unique accepted problems, overall and per language
        Set<Long> solved = new HashSet<>();
        Map<String, Set<Long>> byLanguage = new HashMap<>();
        for (Submission s : submissionRepository.findAll()) {
            if (!s.getUser().getId().equals(user.getId()) || s.getStatus() != SubmissionStatus.ACCEPTED) continue;
            Long problemId = s.getProblem().getId();
            solved.add(problemId);
            String language = CertificationRule.canonicalLanguage(s.getLanguage());
            if (language != null) byLanguage.computeIfAbsent(language, k -> new HashSet<>()).add(problemId);
        }

        Set<String> issued = new HashSet<>();
        certificateRepository.findByUserIdOrderByIssuedAtDesc(user.getId())
                .forEach(c -> issued.add(CertificationRule.normalizeCode(c.getCode())));

        // Milestones first, then languages; each group from the easiest upwards
        List<CertificationRule> rules = ruleRepository.findAll().stream()
                .sorted(Comparator.comparing((CertificationRule r) -> r.getLanguage() == null ? "" : r.getLanguage())
                        .thenComparingInt(CertificationRule::getRequired))
                .toList();

        List<Map<String, Object>> milestones = new ArrayList<>();
        for (CertificationRule rule : rules) {
            if (!rule.isActive()) continue;
            int done = rule.getLanguage() == null ? solved.size()
                    : byLanguage.getOrDefault(rule.getLanguage(), Set.of()).size();
            boolean has = issued.contains(rule.getCode());
            // language certificates appear only once the user has used that language
            if (rule.getLanguage() != null && done == 0 && !has) continue;
            if (done >= rule.getRequired() && !has) {
                try {
                    certificateRepository.saveAndFlush(new PracticeCertificate(UUID.randomUUID().toString(),
                            user.getId(), rule.getCode(), rule.getTitle(), done, LocalDateTime.now(), false));
                } catch (DataIntegrityViolationException alreadyIssued) {
                    // two requests arrived together and the other one created it
                }
            }
            milestones.add(Map.of(
                    "code", rule.getCode(), "title", rule.getTitle(), "level", rule.getLevel(),
                    "required", rule.getRequired(), "done", done,
                    "language", rule.getLanguage() == null ? "" : rule.getLanguage()));
        }

        List<Map<String, Object>> certificates = certificateRepository.findByUserIdOrderByIssuedAtDesc(user.getId())
                .stream()
                .filter(c -> !Boolean.TRUE.equals(c.getRevoked()))
                .map(c -> {
                    CertificationRule rule = ruleFor(rules, c);
                    return Map.<String, Object>of(
                            "id", c.getId(),
                            "code", CertificationRule.normalizeCode(c.getCode()),
                            "title", c.getTitle(),
                            "problems", c.getProblemsAtIssue(),
                            "issuedAt", c.getIssuedAt().toString(),
                            "level", rule == null ? "BRONZE" : rule.getLevel(),
                            "language", rule == null || rule.getLanguage() == null ? "" : rule.getLanguage());
                })
                .toList();

        return ResponseEntity.ok(Map.of(
                "name", user.getName(),
                "solved", solved.size(),
                "milestones", milestones,
                "certificates", certificates));
    }

    /** Checks a certificate id. Returns only what is printed on the certificate. */
    @GetMapping("/verify/{id}")
    public ResponseEntity<?> verify(@PathVariable String id) {
        PracticeCertificate c = certificateRepository.findById(id.trim().toLowerCase()).orElse(null);
        User owner = c == null ? null : userRepository.findById(c.getUserId()).orElse(null);
        if (owner == null) return ResponseEntity.status(404).body(Map.of("message", "No certificate has this ID"));
        if (Boolean.TRUE.equals(c.getRevoked())) {
            return ResponseEntity.status(404).body(Map.of("message", "This certificate has been revoked"));
        }
        CertificationRule rule = ruleFor(ruleRepository.findAll(), c);
        return ResponseEntity.ok(Map.of(
                "name", owner.getName(), "title", c.getTitle(),
                "problems", c.getProblemsAtIssue(), "issuedAt", c.getIssuedAt().toString(),
                "level", rule == null ? "BRONZE" : rule.getLevel(),
                "language", rule == null || rule.getLanguage() == null ? "" : rule.getLanguage()));
    }

    private static CertificationRule ruleFor(List<CertificationRule> rules, PracticeCertificate c) {
        String code = CertificationRule.normalizeCode(c.getCode());
        return rules.stream().filter(r -> r.getCode().equals(code)).findFirst().orElse(null);
    }
}
