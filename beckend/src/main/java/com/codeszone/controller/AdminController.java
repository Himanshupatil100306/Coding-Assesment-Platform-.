package com.codeszone.controller;

import com.codeszone.dto.ProblemRequest;
import com.codeszone.entity.Problem;
import com.codeszone.entity.TestCase;
import com.codeszone.entity.User;
import com.codeszone.repository.CompetitionRepository;
import com.codeszone.repository.ProblemEditorialRepository;
import com.codeszone.repository.ProblemHintRepository;
import com.codeszone.repository.ProblemRepository;
import com.codeszone.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin")
@RequiredArgsConstructor
public class AdminController {

    private final ProblemRepository problemRepository;
    private final UserRepository userRepository;
    private final CompetitionRepository competitionRepository;
    private final ProblemHintRepository problemHintRepository;
    private final ProblemEditorialRepository problemEditorialRepository;

    @GetMapping("/stats")
    public Map<String, Object> getStats() {
        return Map.of(
                "totalUsers", userRepository.count(),
                "totalProblems", problemRepository.count()
        );
    }

    @PostMapping("/problems")
    public ResponseEntity<Problem> createProblem(@RequestBody ProblemRequest request) {
        Problem problem = Problem.builder()
                .title(request.getTitle())
                .description(request.getDescription())
                .difficulty(request.getDifficulty())
                .topicTags(request.getTopicTags() != null ? request.getTopicTags() : new ArrayList<>())
                .javaStarterCode(request.getJavaStarterCode())
                .pythonStarterCode(request.getPythonStarterCode())
                .cppStarterCode(request.getCppStarterCode())
                .javascriptStarterCode(request.getJavascriptStarterCode())
                .testCases(new ArrayList<>())
                .build();

        if (request.getTestCases() != null) {
            for (ProblemRequest.TestCaseDto tcDto : request.getTestCases()) {
                TestCase tc = TestCase.builder()
                        .input(tcDto.getInput())
                        .expectedOutput(tcDto.getExpectedOutput())
                        .visible(tcDto.isVisible())
                        .problem(problem)
                        .build();
                problem.getTestCases().add(tc);
            }
        }

        return ResponseEntity.ok(problemRepository.save(problem));
    }

    @PutMapping("/problems/{id}")
    public ResponseEntity<Problem> updateProblem(@PathVariable Long id, @RequestBody ProblemRequest request) {
        return problemRepository.findById(id).map(problem -> {
            problem.setTitle(request.getTitle());
            problem.setDescription(request.getDescription());
            problem.setDifficulty(request.getDifficulty());
            problem.setTopicTags(request.getTopicTags() != null ? request.getTopicTags() : new ArrayList<>());
            problem.setJavaStarterCode(request.getJavaStarterCode());
            problem.setPythonStarterCode(request.getPythonStarterCode());
            problem.setCppStarterCode(request.getCppStarterCode());
            problem.setJavascriptStarterCode(request.getJavascriptStarterCode());

            problem.getTestCases().clear();
            if (request.getTestCases() != null) {
                for (ProblemRequest.TestCaseDto tcDto : request.getTestCases()) {
                    TestCase tc = TestCase.builder()
                            .input(tcDto.getInput())
                            .expectedOutput(tcDto.getExpectedOutput())
                            .visible(tcDto.isVisible())
                            .problem(problem)
                            .build();
                    problem.getTestCases().add(tc);
                }
            }
            return ResponseEntity.ok(problemRepository.save(problem));
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/problems/{id}")
    public ResponseEntity<?> deleteProblem(@PathVariable Long id) {
        if (competitionRepository.existsByProblemPoolId(id) || competitionRepository.existsBySelectedProblemId(id)) {
            return ResponseEntity.status(409).body(Map.of(
                    "error", "PROBLEM_IN_COMPETITION",
                    "message", "This problem is used in a contest. Remove it from the contest (or delete the contest) first."));
        }
        problemRepository.deleteById(id);
        // reached only when the problem was deleted: remove its hints and editorial too
        problemHintRepository.deleteByProblemId(id);
        problemEditorialRepository.deleteByProblemId(id);
        return ResponseEntity.ok(Map.of("message", "Problem deleted successfully"));
    }

    @GetMapping("/users")
    public List<User> getAllUsers() {
        return userRepository.findAll();
    }

    @PutMapping("/users/{id}/toggle-status")
    public ResponseEntity<?> toggleUserStatus(@PathVariable Long id) {
        return userRepository.findById(id).map(user -> {
            user.setActive(!user.isActive());
            userRepository.save(user);
            return ResponseEntity.ok(user);
        }).orElse(ResponseEntity.notFound().build());
    }
}