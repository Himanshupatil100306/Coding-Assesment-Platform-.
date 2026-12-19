package com.codeszone.controller;

import com.codeszone.entity.CertificationRule;
import com.codeszone.entity.PracticeCertificate;
import com.codeszone.entity.User;
import com.codeszone.repository.CertificationRuleRepository;
import com.codeszone.repository.PracticeCertificateRepository;
import com.codeszone.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/** Under /api/admin, so SecurityConfig already requires the ADMIN role. */
@RestController
@RequestMapping("/api/admin/certifications")
@RequiredArgsConstructor
public class AdminCertificationController {

    public record RuleRequest(String title, String level, Integer required, String language, Boolean active) {
    }

    private final CertificationRuleRepository ruleRepository;
    private final PracticeCertificateRepository certificateRepository;
    private final UserRepository userRepository;

    /** All rules (with how many certificates each has issued) and all issued certificates. */
    @GetMapping
    public Map<String, Object> overview() {
        List<PracticeCertificate> certificates = certificateRepository.findAll();
        Map<String, Long> counts = certificates.stream().collect(Collectors.groupingBy(
                c -> CertificationRule.normalizeCode(c.getCode()), Collectors.counting()));

        List<Map<String, Object>> rules = ruleRepository.findAll().stream()
                .sorted(Comparator.comparing((CertificationRule r) -> r.getLanguage() == null ? "" : r.getLanguage())
                        .thenComparingInt(CertificationRule::getRequired))
                .map(r -> Map.<String, Object>of(
                        "id", r.getId(), "title", r.getTitle(), "level", r.getLevel(),
                        "required", r.getRequired(), "language", r.getLanguage() == null ? "" : r.getLanguage(),
                        "active", r.isActive(), "issued", counts.getOrDefault(r.getCode(), 0L)))
                .toList();

        Map<Long, User> users = userRepository
                .findAllById(certificates.stream().map(PracticeCertificate::getUserId).distinct().toList())
                .stream().collect(Collectors.toMap(User::getId, Function.identity()));

        List<Map<String, Object>> issued = certificates.stream()
                .sorted(Comparator.comparing(PracticeCertificate::getIssuedAt).reversed())
                .map(c -> {
                    User user = users.get(c.getUserId());
                    return Map.<String, Object>of(
                            "id", c.getId(), "title", c.getTitle(),
                            "name", user == null ? "-" : user.getName(),
                            "email", user == null ? "-" : user.getEmail(),
                            "issuedAt", c.getIssuedAt().toString(),
                            "revoked", Boolean.TRUE.equals(c.getRevoked()));
                })
                .toList();

        return Map.of("rules", rules, "certificates", issued,
                "levels", CertificationRule.LEVELS, "languages", CertificationRule.LANGUAGES);
    }

    @PostMapping("/rules")
    public ResponseEntity<?> create(@RequestBody RuleRequest request) {
        String problem = check(request);
        if (problem != null) return error(400, problem);
        if (!CertificationRule.LEVELS.contains(request.level())) return error(400, "Choose a level");
        String language = request.language() == null || request.language().isBlank() ? null : request.language();
        if (language != null && !CertificationRule.LANGUAGES.contains(language)) return error(400, "Unknown language");

        String code = CertificationRule.codeFor(request.level(), language);
        if (ruleRepository.existsByCode(code)) {
            return error(409, "A certification for this level already exists. Edit it instead.");
        }
        ruleRepository.save(new CertificationRule(null, code, request.title().trim(), request.level(),
                request.required(), language, !Boolean.FALSE.equals(request.active())));
        return ResponseEntity.ok(Map.of("message", "Certification added"));
    }

    /** Level and language stay as they are; certificates already issued are not changed. */
    @PutMapping("/rules/{id}")
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody RuleRequest request) {
        CertificationRule rule = ruleRepository.findById(id).orElse(null);
        if (rule == null) return error(404, "Certification not found");
        String problem = check(request);
        if (problem != null) return error(400, problem);
        rule.setTitle(request.title().trim());
        rule.setRequired(request.required());
        if (request.active() != null) rule.setActive(request.active());
        ruleRepository.save(rule);
        return ResponseEntity.ok(Map.of("message", "Certification saved"));
    }

    @DeleteMapping("/rules/{id}")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        CertificationRule rule = ruleRepository.findById(id).orElse(null);
        if (rule == null) return error(404, "Certification not found");
        boolean used = certificateRepository.findAll().stream()
                .anyMatch(c -> CertificationRule.normalizeCode(c.getCode()).equals(rule.getCode()));
        if (used) return error(409, "Certificates were already issued for this. Disable it instead.");
        ruleRepository.delete(rule);
        return ResponseEntity.ok(Map.of("message", "Certification deleted"));
    }

    @PutMapping("/issued/{id}/revoked")
    public ResponseEntity<?> setRevoked(@PathVariable String id, @RequestParam boolean value) {
        PracticeCertificate certificate = certificateRepository.findById(id).orElse(null);
        if (certificate == null) return error(404, "Certificate not found");
        certificate.setRevoked(value);
        certificateRepository.save(certificate);
        return ResponseEntity.ok(Map.of("message", value ? "Certificate revoked" : "Certificate restored"));
    }

    private static String check(RuleRequest request) {
        if (request.title() == null || request.title().isBlank()) return "Enter a title";
        if (request.title().trim().length() > 80) return "The title can be at most 80 characters";
        if (request.required() == null || request.required() < 1 || request.required() > 10000) {
            return "Problems required must be between 1 and 10000";
        }
        return null;
    }

    private static ResponseEntity<?> error(int status, String message) {
        return ResponseEntity.status(status).body(Map.of("message", message));
    }
}
