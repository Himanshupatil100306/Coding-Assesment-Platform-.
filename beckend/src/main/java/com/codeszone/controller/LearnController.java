package com.codeszone.controller;

import com.codeszone.entity.Competition;
import com.codeszone.entity.CompetitionParticipant;
import com.codeszone.entity.ProblemEditorial;
import com.codeszone.entity.ProblemHint;
import com.codeszone.entity.SubmissionStatus;
import com.codeszone.entity.User;
import com.codeszone.repository.CompetitionParticipantRepository;
import com.codeszone.repository.CompetitionRepository;
import com.codeszone.repository.ProblemEditorialRepository;
import com.codeszone.repository.ProblemHintRepository;
import com.codeszone.repository.ProblemRepository;
import com.codeszone.repository.SubmissionRepository;
import com.codeszone.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Hints and editorials.
 *  - /api/learn/**        any logged-in user can read (deliberately NOT under /api/problems, which is public)
 *  - /api/admin/learn/**  admin only (protected by SecurityConfig)
 */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class LearnController {

    private static final int MAX_TEXT = 10_000;
    private static final int MAX_CODE = 100_000;

    /** Incorrect submissions a user needs on a problem before its hints and editorial open. */
    private static final int ATTEMPTS_TO_UNLOCK = 3;
    private static final List<SubmissionStatus> INCORRECT = List.of(
            SubmissionStatus.WRONG_ANSWER, SubmissionStatus.TIME_LIMIT_EXCEEDED, SubmissionStatus.MEMORY_LIMIT_EXCEEDED,
            SubmissionStatus.COMPILATION_ERROR, SubmissionStatus.RUNTIME_ERROR);

    private final ProblemRepository problems;
    private final ProblemHintRepository hints;
    private final ProblemEditorialRepository editorials;
    private final CompetitionRepository competitions;
    private final CompetitionParticipantRepository participants;
    private final UserRepository users;
    private final SubmissionRepository submissions;

    /**
     * When each user's current visit to a problem page began (key: userId:problemId).
     * Kept in memory only: after a server restart everything is simply locked again.
     */
    private final Map<String, LocalDateTime> visitStarts = new ConcurrentHashMap<>();

    // ================================================== user

    /** Called every time the problem page is opened: the failed-attempt count starts again from 0 (locked). */
    @PostMapping("/learn/problems/{problemId}/visit")
    public ResponseEntity<?> startVisit(@PathVariable Long problemId, Authentication auth) {
        if (!problems.existsById(problemId)) return ResponseEntity.notFound().build();
        User user = auth == null ? null : users.findByEmail(auth.getName()).orElse(null);
        if (user == null) return ResponseEntity.status(401).build();
        visitStarts.put(user.getId() + ":" + problemId, LocalDateTime.now());
        return ResponseEntity.ok(Map.of("started", true));
    }

    @GetMapping("/learn/problems/{problemId}")
    public ResponseEntity<?> read(@PathVariable Long problemId, Authentication auth) {
        if (!problems.existsById(problemId)) return ResponseEntity.notFound().build();

        // These rules apply to everyone on the problem page, admins too.
        // The admin panel is not affected: it reads through /api/admin/learn/**.

        // 1) locked while the user's attempt in a live contest with this problem is not over
        if (isLockedForContestant(problemId, auth)) return locked("CONTEST", 0);

        // 2) otherwise it opens after enough incorrect practice submissions (counted by the server)
        long wrong = incorrectAttempts(problemId, auth);
        if (wrong < ATTEMPTS_TO_UNLOCK) return locked("ATTEMPTS", wrong);

        Map<String, Object> open = content(problemId);
        open.put("attempts", wrong); // shows why it opened (also proves the server is running this version)
        open.put("attemptsNeeded", ATTEMPTS_TO_UNLOCK);
        return ResponseEntity.ok(open);
    }

    // ================================================== admin

    /** Which problems already have content: hint count per problem id, and the ids that have an editorial. */
    @GetMapping("/admin/learn/summary")
    public ResponseEntity<?> summary() {
        Map<Long, Integer> hintCounts = new LinkedHashMap<>();
        hints.findAll().forEach(h -> hintCounts.merge(h.getProblemId(), 1, Integer::sum));
        List<Long> withEditorial = editorials.findAll().stream().map(ProblemEditorial::getProblemId).toList();
        return ResponseEntity.ok(Map.of("hints", hintCounts, "editorials", withEditorial));
    }

    @GetMapping("/admin/learn/{problemId}")
    public ResponseEntity<?> adminRead(@PathVariable Long problemId) {
        if (!problems.existsById(problemId)) return ResponseEntity.notFound().build();
        return ResponseEntity.ok(content(problemId));
    }

    @PostMapping("/admin/learn/{problemId}/hints")
    public ResponseEntity<?> addHint(@PathVariable Long problemId, @RequestBody Map<String, String> body) {
        if (!problems.existsById(problemId)) return ResponseEntity.notFound().build();
        String text = clean(body.get("content"));
        if (text.isEmpty() || text.length() > MAX_TEXT) return invalid("Write the hint (up to 10,000 characters).");

        ProblemHint hint = new ProblemHint();
        hint.setProblemId(problemId);
        hint.setContent(text);
        return ResponseEntity.ok(hints.save(hint));
    }

    @PutMapping("/admin/learn/hints/{hintId}")
    public ResponseEntity<?> updateHint(@PathVariable Long hintId, @RequestBody Map<String, String> body) {
        String text = clean(body.get("content"));
        if (text.isEmpty() || text.length() > MAX_TEXT) return invalid("Write the hint (up to 10,000 characters).");

        ProblemHint hint = hints.findById(hintId).orElse(null);
        if (hint == null) return ResponseEntity.notFound().build();
        hint.setContent(text);
        return ResponseEntity.ok(hints.save(hint));
    }

    @DeleteMapping("/admin/learn/hints/{hintId}")
    public ResponseEntity<?> deleteHint(@PathVariable Long hintId) {
        if (!hints.existsById(hintId)) return ResponseEntity.notFound().build();
        hints.deleteById(hintId);
        return ResponseEntity.ok(Map.of("message", "Hint deleted"));
    }

    /** Creates the editorial, or replaces it if the problem already has one. */
    @PutMapping("/admin/learn/{problemId}/editorial")
    public ResponseEntity<?> saveEditorial(@PathVariable Long problemId, @RequestBody Map<String, String> body) {
        if (!problems.existsById(problemId)) return ResponseEntity.notFound().build();

        String approach = clean(body.get("approach"));
        String algorithm = clean(body.get("algorithm"));
        String time = clean(body.get("timeComplexity"));
        String space = clean(body.get("spaceComplexity"));
        // only trailing space is removed, so the indentation of the code is kept
        String code = body.get("solutionCode") == null ? "" : body.get("solutionCode").stripTrailing();

        if (approach.isEmpty() || algorithm.isEmpty()) return invalid("Approach and Algorithm are required.");
        if (approach.length() > MAX_TEXT || algorithm.length() > MAX_TEXT
                || time.length() > 200 || space.length() > 200 || code.length() > MAX_CODE) {
            return invalid("One of the fields is too long.");
        }

        ProblemEditorial editorial = editorials.findByProblemId(problemId).orElseGet(ProblemEditorial::new);
        editorial.setProblemId(problemId);
        editorial.setApproach(approach);
        editorial.setAlgorithm(algorithm);
        editorial.setTimeComplexity(time);
        editorial.setSpaceComplexity(space);
        editorial.setSolutionCode(code);
        return ResponseEntity.ok(editorials.save(editorial));
    }

    @DeleteMapping("/admin/learn/{problemId}/editorial")
    public ResponseEntity<?> deleteEditorial(@PathVariable Long problemId) {
        editorials.deleteByProblemId(problemId);
        return ResponseEntity.ok(Map.of("message", "Editorial deleted"));
    }

    // ================================================== helpers

    private Map<String, Object> content(Long problemId) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("locked", false);
        m.put("hints", hints.findByProblemIdOrderByIdAsc(problemId));
        m.put("editorial", editorials.findByProblemId(problemId).orElse(null));
        return m;
    }

    private long incorrectAttempts(Long problemId, Authentication auth) {
        User user = auth == null ? null : users.findByEmail(auth.getName()).orElse(null);
        if (user == null) return 0;
        LocalDateTime since = visitStarts.get(user.getId() + ":" + problemId);
        if (since == null) return 0; // no visit started: stays locked
        return submissions.countByUserIdAndProblemIdAndStatusInAndSubmittedAtGreaterThanEqual(
                user.getId(), problemId, INCORRECT, since);
    }

    private static ResponseEntity<?> locked(String reason, long attempts) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("locked", true);
        m.put("reason", reason);
        m.put("attempts", attempts);
        m.put("attemptsNeeded", ATTEMPTS_TO_UNLOCK);
        m.put("hints", List.of());
        m.put("editorial", null);
        return ResponseEntity.ok(m);
    }

    private boolean isLockedForContestant(Long problemId, Authentication auth) {
        Instant now = Instant.now();
        List<Competition> live = competitions.findStartedUsingProblem(problemId).stream()
                .filter(c -> now.isBefore(endOf(c)))
                .toList();
        if (live.isEmpty()) return false;

        // the login token stores the email; if the user cannot be identified, stay locked
        User user = auth == null ? null : users.findByEmail(auth.getName()).orElse(null);
        if (user == null) return true;

        return live.stream().anyMatch(c -> participants.findByCompetitionIdAndUserId(c.getId(), user.getId())
                .map(p -> !isAttemptOver(c, p, now))
                .orElse(false));
    }

    // over = solved, disqualified, or personal time used up (joined but not started yet is NOT over)
    private static boolean isAttemptOver(Competition c, CompetitionParticipant p, Instant now) {
        if (p.isFinished() || p.isDisqualified()) return true;
        return p.getExamStartedAt() != null
                && !now.isBefore(p.getExamStartedAt().plusSeconds(60L * c.getDurationMinutes()));
    }

    // same rule as CompetitionService.endsAt
    private static Instant endOf(Competition c) {
        return c.getScheduledEnd() != null
                ? c.getScheduledEnd()
                : c.getStartedAt().plusSeconds(60L * c.getDurationMinutes());
    }

    private static String clean(String value) {
        return value == null ? "" : value.trim();
    }

    private static ResponseEntity<?> invalid(String message) {
        return ResponseEntity.badRequest().body(Map.of("error", "BAD_REQUEST", "message", message));
    }
}
