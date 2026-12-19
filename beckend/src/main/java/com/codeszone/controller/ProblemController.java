package com.codeszone.controller;

import com.codeszone.entity.Problem;
import com.codeszone.entity.TestCase;
import com.codeszone.repository.ProblemRepository;
import com.codeszone.repository.SubmissionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/problems")
@RequiredArgsConstructor
public class ProblemController {

    private final ProblemRepository problemRepository;
    private final SubmissionRepository submissionRepository;

    /** Acceptance rate (percent) per problem id. Problems with no submissions are left out. */
    @GetMapping("/stats")
    public Map<Long, Double> getAcceptanceRates() {
        Map<Long, Double> rates = new HashMap<>();
        for (Object[] row : submissionRepository.acceptanceStats()) {
            long total = ((Number) row[1]).longValue();
            long accepted = ((Number) row[2]).longValue();
            if (total > 0) rates.put((Long) row[0], accepted * 100.0 / total);
        }
        return rates;
    }

    @GetMapping
    public List<Problem> getAllProblems(Authentication auth) {
        List<Problem> problems = problemRepository.findAll();
        if (isAdmin(auth)) return problems;
        return problems.stream().map(this::withoutHiddenTestCases).toList();
    }

    @GetMapping("/{id}")
    public ResponseEntity<Problem> getProblemById(@PathVariable Long id, Authentication auth) {
        return problemRepository.findById(id)
                .map(p -> ResponseEntity.ok(isAdmin(auth) ? p : withoutHiddenTestCases(p)))
                .orElse(ResponseEntity.notFound().build());
    }

    private boolean isAdmin(Authentication auth) {
        return auth != null && auth.getAuthorities().stream()
                .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
    }

    /**
     * Hidden test cases are only used by the judge on the server. Their input and expected output must
     * never be sent to a normal user's browser, otherwise anyone could read the answers from the network tab.
     * This builds a throw-away copy (it is never saved) that only contains the sample test cases.
     */
    private Problem withoutHiddenTestCases(Problem p) {
        List<TestCase> visible = new ArrayList<>();
        for (TestCase tc : p.getTestCases()) {
            if (tc.isVisible()) visible.add(tc);
        }
        return Problem.builder()
                .id(p.getId())
                .title(p.getTitle())
                .description(p.getDescription())
                .difficulty(p.getDifficulty())
                .topicTags(new ArrayList<>(p.getTopicTags()))
                .javaStarterCode(p.getJavaStarterCode())
                .pythonStarterCode(p.getPythonStarterCode())
                .cppStarterCode(p.getCppStarterCode())
                .javascriptStarterCode(p.getJavascriptStarterCode())
                .testCases(visible)
                .createdAt(p.getCreatedAt())
                .build();
    }
}
