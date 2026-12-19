package com.codeszone.controller;

import com.codeszone.entity.*;
import com.codeszone.repository.*;
import com.codeszone.service.JudgeService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/dashboard")
@RequiredArgsConstructor
@CrossOrigin(origins = "*")
public class DashboardController {

    private final UserRepository userRepository;
    private final ProblemRepository problemRepository;
    private final SubmissionRepository submissionRepository;
    private final PasswordEncoder passwordEncoder;
    private final JudgeService judgeService;

    public static class RowData extends HashMap<String, Object> {}

    // Each different problem solved (ACCEPTED on Submit) is worth this many points, counted once.
    private static final int POINTS_PER_SOLVED_PROBLEM = 2;

    private User getCurrentUser(Authentication auth) {
        if (auth == null || auth.getName() == null) return null;
        return userRepository.findByEmail(auth.getName()).orElse(null);
    }

    @GetMapping("/overview")
    public ResponseEntity<?> getOverview(Authentication auth) {
        User user = getCurrentUser(auth);
        if (user == null) {
            return ResponseEntity.status(401).body(Map.of("message", "Unauthorized"));
        }

        List<Submission> userSubs = submissionRepository.findByUserIdOrderBySubmittedAtDesc(user.getId());
        Set<Long> solvedProblemIds = userSubs.stream()
                .filter(s -> s.getStatus() == SubmissionStatus.ACCEPTED)
                .map(s -> s.getProblem().getId())
                .collect(Collectors.toSet());

        int totalPoints = solvedProblemIds.size() * POINTS_PER_SOLVED_PROBLEM;

        List<RowData> leaderboard = buildLeaderboard();
        int rank = 0;
        for (int i = 0; i < leaderboard.size(); i++) {
            if (Objects.equals(leaderboard.get(i).get("userId"), user.getId()) && totalPoints > 0) {
                rank = i + 1;
                break;
            }
        }

        List<String> languages = List.of("Python", "Java", "C++", "JavaScript", "C#", "Rust");
        Map<String, Long> runtimeCounts = new LinkedHashMap<>();
        for (String lang : languages) {
            long count = userSubs.stream()
                    .filter(s -> lang.equalsIgnoreCase(s.getLanguage()))
                    .count();
            runtimeCounts.put(lang, count);
        }

        List<RowData> subList = new ArrayList<>();
        for (Submission s : userSubs) {
            RowData map = new RowData();
            map.put("id", s.getId());
            map.put("problemId", s.getProblem().getId());
            map.put("problemTitle", s.getProblem().getTitle());
            map.put("difficulty", s.getProblem().getDifficulty().name());
            map.put("language", s.getLanguage());
            map.put("status", s.getStatus().name());
            map.put("executionTimeMs", s.getExecutionTimeMs());
            map.put("submittedAt", s.getSubmittedAt().toString());
            subList.add(map);
        }

        List<RowData> usersList = new ArrayList<>();
        for (User u : userRepository.findAll()) {
            RowData map = new RowData();
            map.put("id", u.getId());
            map.put("name", u.getName());
            map.put("email", u.getEmail());
            map.put("role", u.getRole().name());
            usersList.add(map);
        }

        Map<String, Object> response = new HashMap<>();
        response.put("solvedCount", solvedProblemIds.size());
        response.put("solvedProblemIds", solvedProblemIds);
        response.put("totalSubmissions", userSubs.size());
        response.put("totalPoints", totalPoints);
        response.put("rank", rank > 0 ? "#" + rank : "#-");
        response.put("runtimeCounts", runtimeCounts);
        response.put("submissions", subList);
        response.put("leaderboard", leaderboard);
        response.put("users", usersList);

        return ResponseEntity.ok(response);
    }

    /**
     * Ranking for today, this week (from Monday) or this month. A problem scores only in the period where the
     * user solved it for the FIRST time, so submitting an old solution again earns nothing.
     */
    @GetMapping("/leaderboard")
    public ResponseEntity<?> periodLeaderboard(@RequestParam String period, Authentication auth) {
        if (getCurrentUser(auth) == null) return ResponseEntity.status(401).build();

        java.time.LocalDate today = java.time.LocalDate.now();
        java.time.LocalDate from = switch (period) {
            case "daily" -> today;
            case "weekly" -> today.with(java.time.DayOfWeek.MONDAY);
            case "monthly" -> today.withDayOfMonth(1);
            default -> null;
        };
        if (from == null) return ResponseEntity.badRequest().body(Map.of("message", "Unknown period"));
        LocalDateTime since = from.atStartOfDay();

        Map<Long, List<Submission>> byUser = submissionRepository.findAll().stream()
                .collect(Collectors.groupingBy(s -> s.getUser().getId()));

        List<RowData> board = new ArrayList<>();
        for (User u : userRepository.findAll()) {
            List<Submission> all = byUser.getOrDefault(u.getId(), List.of());
            long submissions = all.stream().filter(s -> !s.getSubmittedAt().isBefore(since)).count();
            if (submissions == 0) continue;

            Map<Long, LocalDateTime> firstSolved = new HashMap<>();
            for (Submission s : all) {
                if (s.getStatus() == SubmissionStatus.ACCEPTED) {
                    firstSolved.merge(s.getProblem().getId(), s.getSubmittedAt(), (a, b) -> a.isBefore(b) ? a : b);
                }
            }
            int solved = (int) firstSolved.values().stream().filter(time -> !time.isBefore(since)).count();

            RowData row = new RowData();
            row.put("userId", u.getId());
            row.put("name", u.getName());
            row.put("solved", solved);
            row.put("submissions", submissions);
            row.put("points", solved * POINTS_PER_SOLVED_PROBLEM);
            board.add(row);
        }

        // Most points first; on a tie, the one who needed fewer submissions
        board.sort((a, b) -> {
            int byPoints = Integer.compare((int) b.get("points"), (int) a.get("points"));
            return byPoints != 0 ? byPoints : Long.compare((long) a.get("submissions"), (long) b.get("submissions"));
        });
        return ResponseEntity.ok(board);
    }

    private List<RowData> buildLeaderboard() {
        List<User> allUsers = userRepository.findAll();
        List<Submission> allSubs = submissionRepository.findAll();

        List<RowData> board = new ArrayList<>();
        for (User u : allUsers) {
            List<Submission> uSubs = allSubs.stream()
                    .filter(s -> s.getUser().getId().equals(u.getId()))
                    .toList();
            Set<Long> solvedIds = uSubs.stream()
                    .filter(s -> s.getStatus() == SubmissionStatus.ACCEPTED)
                    .map(s -> s.getProblem().getId())
                    .collect(Collectors.toSet());

            int pts = solvedIds.size() * POINTS_PER_SOLVED_PROBLEM;

            RowData row = new RowData();
            row.put("userId", u.getId());
            row.put("name", u.getName());
            row.put("email", u.getEmail());
            row.put("solved", solvedIds.size());
            row.put("submissions", uSubs.size());
            row.put("points", pts);
            board.add(row);
        }

        board.sort((a, b) -> Integer.compare((int) b.get("points"), (int) a.get("points")));
        return board;
    }

    // "Run": compiles and runs the code against the SAMPLE test cases only. Nothing is saved.
    @PostMapping("/run")
    public ResponseEntity<?> runCode(@RequestBody Map<String, Object> payload, Authentication auth) {
        return judge(payload, auth, false);
    }

    // "Submit": compiles and runs the code against ALL test cases (including hidden ones) and saves the result.
    @PostMapping("/submit")
    public ResponseEntity<?> submitCode(@RequestBody Map<String, Object> payload, Authentication auth) {
        return judge(payload, auth, true);
    }

    private ResponseEntity<?> judge(Map<String, Object> payload, Authentication auth, boolean submit) {
        User user = getCurrentUser(auth);
        if (user == null) {
            return ResponseEntity.status(401).body(Map.of("error", "UNAUTHORIZED", "message", "Please log in first"));
        }

        Long problemId;
        try {
            problemId = Long.valueOf(String.valueOf(payload.get("problemId")));
        } catch (NumberFormatException e) {
            return ResponseEntity.badRequest().body(Map.of("error", "BAD_REQUEST", "message", "Invalid problem id"));
        }
        String language = String.valueOf(payload.getOrDefault("language", "java"));
        String code = String.valueOf(payload.getOrDefault("code", ""));
        if (code.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "EMPTY_CODE", "message", "Write some code first"));
        }
        if (code.length() > 100_000) {
            return ResponseEntity.status(413).body(Map.of("error", "CODE_TOO_LARGE", "message", "Code is too large"));
        }

        JudgeService.Outcome outcome = judgeService.judge(problemId, language, code, submit);
        switch (outcome.kind()) {
            case PROBLEM_NOT_FOUND:
                return ResponseEntity.status(404).body(Map.of("error", "PROBLEM_NOT_FOUND", "message", "Problem not found"));
            case NO_TEST_CASES:
                return ResponseEntity.ok(Map.of("kind", "NO_TEST_CASES", "mode", submit ? "submit" : "run"));
            case UNAVAILABLE:
                return ResponseEntity.status(503).body(Map.of("error", "JUDGE_UNAVAILABLE", "message", String.valueOf(outcome.detail())));
            default:
                break;
        }

        String normalizedLang = switch (language.toLowerCase()) {
            case "python" -> "Python";
            case "java" -> "Java";
            case "cpp", "c++" -> "C++";
            case "javascript", "js" -> "JavaScript";
            case "csharp", "c#" -> "C#";
            case "rust" -> "Rust";
            default -> language;
        };

        if (submit) {
            Problem problem = problemRepository.findById(problemId).orElseThrow();
            submissionRepository.save(Submission.builder()
                    .user(user)
                    .problem(problem)
                    .language(normalizedLang)
                    .code(code)
                    .status(outcome.status())
                    .executionTimeMs(outcome.timeMs())
                    .submittedAt(LocalDateTime.now())
                    .build());
        }

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("kind", "JUDGED");
        response.put("mode", submit ? "submit" : "run");
        response.put("status", outcome.status().name());
        response.put("language", normalizedLang);
        response.put("executionTimeMs", outcome.timeMs());
        response.put("passed", outcome.passed());
        response.put("total", outcome.total());
        response.put("failedAt", outcome.failedAt());
        response.put("compileError", outcome.compileError() == null ? "" : outcome.compileError());
        response.put("testResults", outcome.testResults());
        return ResponseEntity.ok(response);
    }

    // Light list for the live Submissions page: only the logged-in user's rows, without the code.
    @GetMapping("/my-submissions")
    public ResponseEntity<?> mySubmissions(Authentication auth) {
        User user = getCurrentUser(auth);
        if (user == null) return ResponseEntity.status(401).build();

        List<RowData> rows = new ArrayList<>();
        for (Submission s : submissionRepository.findByUserIdOrderBySubmittedAtDesc(user.getId())) {
            RowData map = new RowData();
            map.put("id", s.getId());
            map.put("problemId", s.getProblem().getId());
            map.put("problemTitle", s.getProblem().getTitle());
            map.put("difficulty", s.getProblem().getDifficulty().name());
            map.put("language", s.getLanguage());
            map.put("status", s.getStatus().name());
            map.put("executionTimeMs", s.getExecutionTimeMs());
            map.put("submittedAt", s.getSubmittedAt().toString());
            rows.add(map);
        }
        return ResponseEntity.ok(rows);
    }

    // The code of ONE submission. A user can only open their own; anything else is "not found".
    @GetMapping("/submissions/{submissionId}")
    public ResponseEntity<?> mySubmissionCode(@PathVariable Long submissionId, Authentication auth) {
        User user = getCurrentUser(auth);
        if (user == null) return ResponseEntity.status(401).build();

        Submission s = submissionRepository.findById(submissionId).orElse(null);
        if (s == null || !s.getUser().getId().equals(user.getId())) return ResponseEntity.notFound().build();
        return ResponseEntity.ok(Map.of("id", s.getId(), "code", s.getCode()));
    }

    @PutMapping("/profile")
    public ResponseEntity<?> updateProfile(@RequestBody Map<String, String> body, Authentication auth) {
        User user = getCurrentUser(auth);
        if (user == null) return ResponseEntity.status(401).build();

        if (body.get("name") != null && !body.get("name").isBlank()) {
            user.setName(body.get("name").trim());
        }
        if (body.get("password") != null && !body.get("password").isBlank()) {
            String current = body.get("currentPassword");
            if (current == null || !passwordEncoder.matches(current, user.getPassword())) {
                return ResponseEntity.badRequest().body(Map.of("message", "Current password is wrong"));
            }
            user.setPassword(passwordEncoder.encode(body.get("password")));
        }
        userRepository.save(user);

        return ResponseEntity.ok(Map.of(
                "id", user.getId(),
                "name", user.getName(),
                "email", user.getEmail(),
                "role", user.getRole().name()
        ));
    }
}