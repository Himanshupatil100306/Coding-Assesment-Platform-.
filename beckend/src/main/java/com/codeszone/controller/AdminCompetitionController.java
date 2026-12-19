package com.codeszone.controller;

import com.codeszone.entity.Problem;
import com.codeszone.repository.ProblemRepository;
import com.codeszone.repository.SubmissionRepository;
import com.codeszone.service.CompetitionService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Competition management. Everything under /api/admin/** already requires the ADMIN role
 * (see SecurityConfig), so normal users can never reach these endpoints.
 */
@RestController
@RequestMapping("/api/admin/competitions")
@RequiredArgsConstructor
public class AdminCompetitionController {

    private final CompetitionService competitionService;
    private final ProblemRepository problemRepository;
    private final SubmissionRepository submissionRepository;

    /** Every problem with its acceptance rate (accepted / all practice submissions), for the contest form. */
    @GetMapping("/problem-bank")
    public ResponseEntity<?> problemBank() {
        Map<Long, double[]> stats = new HashMap<>();
        for (Object[] row : submissionRepository.acceptanceStats()) {
            stats.put(((Number) row[0]).longValue(),
                    new double[] { ((Number) row[1]).doubleValue(), ((Number) row[2]).doubleValue() });
        }
        List<Map<String, Object>> out = new ArrayList<>();
        for (Problem p : problemRepository.findAll()) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", p.getId());
            m.put("title", p.getTitle());
            m.put("difficulty", p.getDifficulty().name());
            m.put("topicTags", new ArrayList<>(p.getTopicTags()));
            double[] st = stats.get(p.getId());
            Double acceptance = (st == null || st[0] == 0) ? null : Math.round(st[1] * 1000.0 / st[0]) / 10.0;
            m.put("acceptance", acceptance);
            out.add(m);
        }
        return ResponseEntity.ok(out);
    }

    @GetMapping
    public ResponseEntity<?> list() {
        return ResponseEntity.ok(competitionService.adminList());
    }

    @PostMapping
    public ResponseEntity<?> create(@RequestBody Map<String, Object> body) {
        return ResponseEntity.ok(competitionService.create(body));
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return ResponseEntity.ok(competitionService.update(id, body));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        competitionService.delete(id);
        return ResponseEntity.ok(Map.of("message", "Contest deleted"));
    }

    @PostMapping("/{id}/start")
    public ResponseEntity<?> start(@PathVariable Long id) {
        return ResponseEntity.ok(competitionService.startNow(id));
    }

    @GetMapping("/{id}/participants")
    public ResponseEntity<?> participants(@PathVariable Long id) {
        return ResponseEntity.ok(competitionService.adminParticipants(id));
    }

    @GetMapping("/{id}/submissions")
    public ResponseEntity<?> submissions(@PathVariable Long id) {
        return ResponseEntity.ok(competitionService.adminSubmissions(id));
    }

    @GetMapping("/{id}/results")
    public ResponseEntity<?> results(@PathVariable Long id) {
        return ResponseEntity.ok(competitionService.adminResults(id));
    }
}
