package com.codeszone.service;

import com.codeszone.entity.Competition;
import com.codeszone.entity.CompetitionCertificate;
import com.codeszone.entity.CompetitionParticipant;
import com.codeszone.entity.CompetitionProblem;
import com.codeszone.entity.CompetitionSubmission;
import com.codeszone.entity.Problem;
import com.codeszone.entity.Role;
import com.codeszone.entity.SubmissionStatus;
import com.codeszone.entity.TestCase;
import com.codeszone.entity.User;
import com.codeszone.repository.CompetitionCertificateRepository;
import com.codeszone.repository.CompetitionParticipantRepository;
import com.codeszone.repository.CompetitionRepository;
import com.codeszone.repository.CompetitionSubmissionRepository;
import com.codeszone.repository.ProblemRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ThreadLocalRandom;
import java.util.function.Supplier;
import java.util.regex.Pattern;

/**
 * Everything about coding competitions. The BACKEND owns the clock, the problem choice, the scores and the exam rules:
 *
 *  - Before joining, a participant fills in a registration form (name, college, degree, gmail, username).
 *  - A competition starts at its scheduled time (or when an admin presses Start). The moment it starts,
 *    ONE problem is picked at random from the admin's pool and stored, so every participant gets the same one.
 *  - The timer counts from the stored start time, so refreshing the page never restarts it.
 *  - Submissions are only accepted while the competition is LIVE (checked against the server clock).
 *  - Score = share of test cases passed (0-100). A participant's score is their best submission; ties are
 *    broken by who reached that score first.
 *  - Exam rules: every tab switch / window switch / leaving full screen reported by the browser is counted.
 *    After MAX_VIOLATIONS the participant is disqualified (no more submissions, removed from the ranking).
 *  - A participant who finishes with at least the pass score (and was not disqualified) can get a certificate.
 *    Every certificate is stored with a unique code that the QR code on it points to, so it can be verified.
 */
@Service
public class CompetitionService {

    /** An error that the controllers turn into an HTTP response: { "error": code, "message": message }. */
    public static class ApiException extends RuntimeException {
        private final int status;
        private final String code;

        public ApiException(int status, String code, String message) {
            super(message);
            this.status = status;
            this.code = code;
        }

        public int status() { return status; }

        public String code() { return code; }
    }

    private static final int DEFAULT_DURATION_MINUTES = 30;
    private static final int MAX_DURATION_MINUTES = 240;
    private static final int DEFAULT_PASS_SCORE = 60;
    private static final int FULL_SCORE = 100;
    private static final int MAX_CODE_LENGTH = 100_000;

    /** One problem picked at random from a pool when the contest starts. */
    private static final String MODE_RANDOM = "RANDOM";
    /** A fixed set of three problems (Low / Medium / High) that share the 100 points by weight. */
    private static final String MODE_TIERED = "TIERED";
    private static final List<String> TIERS = List.of("LOW", "MEDIUM", "HIGH");
    private static final int TIER_COUNT = 3;

    /** After this many tab switches (or similar) the participant is disqualified. */
    public static final int MAX_VIOLATIONS = 3;
    private static final Set<String> VIOLATION_TYPES = Set.of("TAB_SWITCH", "WINDOW_BLUR", "FULLSCREEN_EXIT");

    private static final String UPCOMING = "UPCOMING";
    private static final String LIVE = "LIVE";
    private static final String COMPLETED = "COMPLETED";

    private static final Pattern GMAIL = Pattern.compile("^[A-Za-z0-9._%+-]+@gmail\\.com$", Pattern.CASE_INSENSITIVE);
    private static final Pattern USERNAME = Pattern.compile("^[A-Za-z0-9_.-]{3,20}$");

    // no 0/O/1/I so a certificate code can be read out loud or typed without mistakes
    private static final String CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
    private final SecureRandom random = new SecureRandom();

    private final CompetitionRepository competitions;
    private final CompetitionParticipantRepository participants;
    private final CompetitionSubmissionRepository submissions;
    private final CompetitionCertificateRepository certificates;
    private final ProblemRepository problems;
    private final JudgeService judgeService;
    private final TransactionTemplate tx;

    public CompetitionService(CompetitionRepository competitions,
                              CompetitionParticipantRepository participants,
                              CompetitionSubmissionRepository submissions,
                              CompetitionCertificateRepository certificates,
                              ProblemRepository problems,
                              JudgeService judgeService,
                              PlatformTransactionManager txManager) {
        this.competitions = competitions;
        this.participants = participants;
        this.submissions = submissions;
        this.certificates = certificates;
        this.problems = problems;
        this.judgeService = judgeService;
        this.tx = new TransactionTemplate(txManager);
    }

    private <T> T inTx(Supplier<T> work) {
        return tx.execute(status -> work.get());
    }

    // =============================================================== USER SIDE

    public Map<String, Object> listForUser(User user) {
        return inTx(() -> {
            Instant now = Instant.now();
            startDueCompetitions(now);
            Map<Long, Long> counts = participantCounts();
            Map<Long, CompetitionParticipant> mine = new HashMap<>();
            for (CompetitionParticipant p : participants.findByUserId(user.getId())) {
                mine.put(p.getCompetition().getId(), p);
            }

            List<Map<String, Object>> items = new ArrayList<>();
            for (Competition c : competitions.findAllByOrderByScheduledStartDesc()) {
                Map<String, Object> m = summary(c, now, counts.getOrDefault(c.getId(), 0L));
                CompetitionParticipant p = mine.get(c.getId());
                m.put("joined", p != null);
                if (p != null) {
                    m.put("myScore", p.getScore());
                    m.put("disqualified", p.isDisqualified());
                    m.put("finished", p.isFinished());
                    m.put("deadlineMs", ms(deadlineOf(c, p)));
                    m.put("timeUp", isTimeUp(c, p, now));
                    if (p.isFinished() || isTimeUp(c, p, now)) m.put("passed", hasPassed(c, p));
                }
                if (COMPLETED.equals(m.get("status"))) {
                    m.put("winner", winnerOf(c));
                    m.put("passed", p != null && hasPassed(c, p));
                }
                items.add(m);
            }
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("serverNowMs", now.toEpochMilli());
            body.put("competitions", items);
            return body;
        });
    }

    public Map<String, Object> detail(User user, Long id) {
        return inTx(() -> {
            Competition c = loadAndStartIfDue(id);
            Instant now = Instant.now();
            String status = statusOf(c, now);
            CompetitionParticipant me = participants.findByCompetitionIdAndUserId(id, user.getId()).orElse(null);
            boolean joined = me != null;
            boolean disqualified = joined && me.isDisqualified();

            Map<String, Object> m = summary(c, now, participants.countByCompetitionId(id));
            m.put("serverNowMs", now.toEpochMilli());
            m.put("joined", joined);
            m.put("myUserId", user.getId());
            m.put("maxViolations", MAX_VIOLATIONS);

            // The problem is only revealed to joined participants while the competition is live (and to everyone afterwards).
            boolean showProblem = hasProblems(c)
                    && ((LIVE.equals(status) && joined && !disqualified && !me.isFinished()
                            && me.getExamStartedAt() != null && !isTimeUp(c, me, now)) // only while their own timer runs
                        || COMPLETED.equals(status));
            if (isTiered(c)) {
                List<Map<String, Object>> views = new ArrayList<>();
                if (showProblem) {
                    for (CompetitionProblem t : c.getTiers()) {
                        Map<String, Object> view = problemView(t.getProblem());
                        view.put("tier", t.getTier());
                        view.put("weight", t.getWeight());
                        views.add(view);
                    }
                }
                m.put("problems", views);
                m.put("problem", views.isEmpty() ? null : views.get(0)); // the first problem, for screens that show one
            } else {
                m.put("problem", showProblem ? problemView(c.getSelectedProblem()) : null);
            }

            if (joined) {
                m.put("myScore", me.getScore());
                m.put("mySubmissionCount", me.getSubmissionCount());
                m.put("violationCount", me.violations());
                m.put("disqualified", disqualified);
                m.put("finished", me.isFinished());
                m.put("examStartedAtMs", ms(me.getExamStartedAt()));
                m.put("deadlineMs", ms(deadlineOf(c, me)));
                m.put("timeUp", isTimeUp(c, me, now));
                if (me.isFinished() || isTimeUp(c, me, now)) m.put("passed", hasPassed(c, me));
                Map<String, Object> reg = new LinkedHashMap<>();
                reg.put("fullName", me.getFullName());
                reg.put("collegeName", me.getCollegeName());
                reg.put("degree", me.getDegree());
                reg.put("email", me.getContactEmail());
                reg.put("username", me.getUsername());
                m.put("registration", reg);
            }
            if (COMPLETED.equals(status)) {
                m.put("winner", winnerOf(c));
                m.put("passed", joined && hasPassed(c, me));
            }
            return m;
        });
    }

    /**
     * Joins a competition. The registration form must be complete and valid:
     * name, college, degree, gmail, a username that nobody else uses in this competition, and the exam rules accepted.
     */
    public Map<String, Object> join(User user, Long id, Map<String, Object> form) {
        return inTx(() -> {
            if (user.getRole() == Role.ADMIN) {
                throw new ApiException(403, "ADMIN_CANNOT_JOIN", "Admins manage contests and cannot take part in them.");
            }
            if (!user.isActive()) {
                throw new ApiException(403, "ACCOUNT_BLOCKED", "Your account is blocked.");
            }

            String fullName = formText(form, "fullName", 2, 100, "INVALID_NAME", "Please enter your full name.");
            String college = formText(form, "collegeName", 2, 150, "INVALID_COLLEGE", "Please enter your college name.");
            String degree = formText(form, "degree", 2, 100, "INVALID_DEGREE", "Please enter the degree you are pursuing.");
            String email = formText(form, "email", 5, 120, "INVALID_EMAIL", "Please enter your Gmail address.").toLowerCase(Locale.ROOT);
            if (!GMAIL.matcher(email).matches()) {
                throw new ApiException(400, "INVALID_EMAIL", "Please enter a valid Gmail address (name@gmail.com).");
            }
            String username = formText(form, "username", 3, 20, "INVALID_USERNAME", "Please choose a username.");
            if (!USERNAME.matcher(username).matches()) {
                throw new ApiException(400, "INVALID_USERNAME",
                        "The username must be 3-20 characters: letters, numbers, dot, dash or underscore.");
            }
            if (!Boolean.TRUE.equals(form.get("acceptRules"))) {
                throw new ApiException(400, "RULES_NOT_ACCEPTED", "You must accept the exam rules to take part.");
            }

            // The row lock makes "check, then insert" safe: two clicks can never create two registrations.
            Competition c = lockCompetition(id);
            Instant now = Instant.now();
            startIfDue(c, now);
            if (COMPLETED.equals(statusOf(c, now))) {
                throw new ApiException(409, "COMPETITION_ENDED", "This contest has already ended.");
            }
            if (participants.existsByCompetitionIdAndUserId(id, user.getId())) {
                throw new ApiException(409, "ALREADY_JOINED", "You have already joined this contest.");
            }
            if (participants.existsByCompetitionIdAndUsernameIgnoreCase(id, username)) {
                throw new ApiException(409, "USERNAME_TAKEN", "This username is already used in this contest. Please choose another one.");
            }

            CompetitionParticipant p = new CompetitionParticipant();
            p.setCompetition(c);
            p.setUser(user);
            p.setFullName(fullName);
            p.setCollegeName(college);
            p.setDegree(degree);
            p.setContactEmail(email);
            p.setUsername(username);
            p.setViolationCount(0);
            p.setDisqualified(false);
            participants.save(p);

            Map<String, Object> body = new LinkedHashMap<>();
            body.put("joined", true);
            body.put("participantCount", participants.countByCompetitionId(id));
            return body;
        });
    }

    /**
     * The participant presses Start: their personal time limit begins now. Calling it again (for example after
     * a refresh) never restarts the timer.
     */
    public Map<String, Object> begin(User user, Long id) {
        return inTx(() -> {
            Competition c = lockCompetition(id);
            Instant now = Instant.now();
            startIfDue(c, now);
            String status = statusOf(c, now);
            if (UPCOMING.equals(status)) {
                throw new ApiException(409, "COMPETITION_NOT_STARTED", "This contest has not started yet.");
            }
            if (COMPLETED.equals(status)) {
                throw new ApiException(409, "COMPETITION_ENDED", "This contest has ended.");
            }
            CompetitionParticipant p = participants.findByCompetitionIdAndUserId(id, user.getId())
                    .orElseThrow(() -> new ApiException(403, "NOT_JOINED", "You have not joined this contest."));
            if (p.isDisqualified()) {
                throw new ApiException(403, "DISQUALIFIED", "You have been disqualified from this contest.");
            }
            if (p.isFinished()) {
                throw new ApiException(409, "ALREADY_FINISHED", "You have already completed this contest.");
            }
            if (p.getExamStartedAt() == null) {
                p.setExamStartedAt(now);
                participants.save(p);
            }
            if (isTimeUp(c, p, now)) {
                throw new ApiException(409, "TIME_UP", "Your time for this contest is over.");
            }
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("serverNowMs", now.toEpochMilli());
            body.put("examStartedAtMs", ms(p.getExamStartedAt()));
            body.put("deadlineMs", ms(deadlineOf(c, p)));
            return body;
        });
    }

    /**
     * The participant ends their own exam early. The score they have stays as it is and they cannot submit again.
     * It is over for them only: everyone else keeps competing. Calling it twice changes nothing.
     */
    public Map<String, Object> finish(User user, Long id) {
        return inTx(() -> {
            Competition c = lockCompetition(id);
            Instant now = Instant.now();
            startIfDue(c, now);
            CompetitionParticipant p = participants.findByCompetitionIdAndUserId(id, user.getId())
                    .orElseThrow(() -> new ApiException(403, "NOT_JOINED", "You have not joined this contest."));
            if (p.isDisqualified()) {
                throw new ApiException(403, "DISQUALIFIED", "You have been disqualified from this contest.");
            }
            if (p.getExamStartedAt() == null) {
                throw new ApiException(409, "EXAM_NOT_STARTED", "Press Start exam first.");
            }
            // already over (solved, time up or contest closed): nothing to change
            if (!p.isFinished() && LIVE.equals(statusOf(c, now)) && !isTimeUp(c, p, now)) {
                p.setFinishedAt(now);
                participants.save(p);
            }
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("finished", true);
            body.put("score", p.getScore());
            return body;
        });
    }

    /** "Run": judges the code against the SAMPLE test cases only. Nothing is stored and no score is given. */
    public Map<String, Object> run(User user, Long id, Long problemId, String language, String code) {
        validateCode(code);
        Ctx ctx = requireLiveParticipant(user, id, problemId, false);
        JudgeService.Outcome outcome = judgeService.judge(ctx.problemId(), language, code, false, false);
        failIfNotJudged(outcome);
        return judgedBody(outcome, "run", language);
    }

    /** "Submit": judges ALL test cases (hidden ones too), stores the submission and updates the leaderboard. */
    public Map<String, Object> submit(User user, Long id, Long problemId, String language, String code) {
        validateCode(code);
        Ctx ctx = requireLiveParticipant(user, id, problemId, true);   // rejects the request when the competition is not live
        JudgeService.Outcome outcome = judgeService.judge(ctx.problemId(), language, code, true, false);
        failIfNotJudged(outcome);

        int passed = outcome.passed();
        int total = outcome.total();
        int score = outcome.status() == SubmissionStatus.ACCEPTED
                ? FULL_SCORE
                : (total <= 0 ? 0 : Math.round(100f * passed / total));
        String lang = normalizeLanguage(language);

        return inTx(() -> {
            lockCompetition(id); // serialises score updates of one competition

            CompetitionParticipant p = participants.findByCompetitionIdAndUserId(id, user.getId())
                    .orElseThrow(() -> new ApiException(403, "NOT_JOINED", "You have not joined this contest."));
            if (p.isDisqualified()) {
                // disqualified while this submission was being judged
                throw new ApiException(403, "DISQUALIFIED", "You have been disqualified from this contest.");
            }
            if (p.isFinished()) {
                // another submission of this user was accepted while this one was being judged
                throw new ApiException(409, "ALREADY_FINISHED", "You have already completed this contest.");
            }
            if (hasAccepted(id, user.getId(), ctx.problemId())) {
                // a double click or a second tab: the answer for this problem is already locked
                throw new ApiException(409, "PROBLEM_LOCKED", "Your final answer for this problem is already submitted.");
            }

            CompetitionSubmission s = new CompetitionSubmission();
            s.setCompetition(competitions.getReferenceById(id));
            s.setUser(user);
            s.setProblem(problems.getReferenceById(ctx.problemId()));
            s.setLanguage(lang);
            s.setCode(code);
            s.setStatus(outcome.status());
            s.setPassedCount(passed);
            s.setTotalCount(total);
            s.setScore(score);
            s.setExecutionTimeMs(outcome.timeMs());
            s.setSubmittedAt(ctx.receivedAt()); // the moment the request arrived, not the end of judging
            submissions.save(s);

            p.setSubmissionCount(p.getSubmissionCount() + 1);
            Competition c = competitions.getReferenceById(id);
            Map<String, Object> tierInfo = null;
            if (isTiered(c)) {
                tierInfo = applyTieredScore(c, p, user, ctx);
            } else {
                if (score > p.getScore()) {            // only a better score changes the ranking
                    p.setScore(score);
                    p.setScoreAchievedAt(ctx.receivedAt());
                }
                if (outcome.status() == SubmissionStatus.ACCEPTED) {
                    p.setProblemsSolved(1); // the answer is locked; the exam only ends when the user presses "Finish exam" (or time is up)
                }
            }
            participants.save(p);

            List<Map<String, Object>> rows = leaderboardRows(c, false);
            int rank = 0;
            for (Map<String, Object> row : rows) {
                if (user.getId().equals(row.get("userId")) && row.get("rank") instanceof Integer r) rank = r;
            }

            Map<String, Object> body = judgedBody(outcome, "submit", language);
            body.put("score", score);
            body.put("bestScore", p.getScore());
            body.put("finished", p.isFinished());
            if (tierInfo != null) body.putAll(tierInfo);
            body.put("rank", rank);
            body.put("participantCount", rows.size());
            return body;
        });
    }

    /**
     * The browser reports that the participant left the exam (switched tab / window, or left full screen).
     * The server counts it; at MAX_VIOLATIONS the participant is disqualified.
     */
    public Map<String, Object> reportViolation(User user, Long id, String type) {
        if (type == null || !VIOLATION_TYPES.contains(type)) {
            throw new ApiException(400, "BAD_REQUEST", "Unknown violation type.");
        }
        return inTx(() -> {
            Competition c = lockCompetition(id);
            Instant now = Instant.now();
            startIfDue(c, now);
            CompetitionParticipant p = participants.findByCompetitionIdAndUserId(id, user.getId())
                    .orElseThrow(() -> new ApiException(403, "NOT_JOINED", "You have not joined this contest."));

            // Only a live competition counts; a stray event after the end (or before the start) is ignored.
            if (LIVE.equals(statusOf(c, now)) && !p.isDisqualified() && !p.isFinished()
                    && p.getExamStartedAt() != null && !isTimeUp(c, p, now)) {
                p.setViolationCount(p.violations() + 1);
                p.setLastViolationType(type);
                p.setLastViolationAt(now);
                if (p.violations() >= MAX_VIOLATIONS) {
                    p.setDisqualified(true);
                    p.setDisqualifiedAt(now);
                }
                participants.save(p);
            }

            Map<String, Object> body = new LinkedHashMap<>();
            body.put("violationCount", p.violations());
            body.put("maxViolations", MAX_VIOLATIONS);
            body.put("remaining", Math.max(0, MAX_VIOLATIONS - p.violations()));
            body.put("disqualified", p.isDisqualified());
            return body;
        });
    }

    public Map<String, Object> leaderboard(Long id) {
        return inTx(() -> {
            Competition c = loadAndStartIfDue(id);
            Instant now = Instant.now();
            List<Map<String, Object>> rows = leaderboardRows(c, false);
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("serverNowMs", now.toEpochMilli());
            body.put("status", statusOf(c, now));
            body.put("participantCount", rows.size());
            body.put("rows", rows);
            return body;
        });
    }

    /**
     * Global ranking over all contests: each user's score is the SUM of their scores in every contest they took part in
     * (a disqualified contest counts as attended but adds 0 points). "Attended" = contests whose exam they started.
     * Higher total first; equal totals -> fewer contests attended ranks higher, then by name.
     */
    public Map<String, Object> globalLeaderboard() {
        return inTx(() -> {
            Map<Long, long[]> totals = new LinkedHashMap<>(); // userId -> [score, attended]
            Map<Long, String> names = new HashMap<>();
            for (CompetitionParticipant p : participants.findEveryParticipationWithUser()) {
                if (p.getExamStartedAt() == null) continue; // registered but never started the exam
                Long uid = p.getUser().getId();
                long[] t = totals.computeIfAbsent(uid, k -> new long[2]);
                t[1]++;
                if (!p.isDisqualified()) t[0] += p.getScore();
                names.putIfAbsent(uid, p.getUser().getName());
            }

            List<Map.Entry<Long, long[]>> sorted = new ArrayList<>(totals.entrySet());
            sorted.sort((a, b) -> {
                int byScore = Long.compare(b.getValue()[0], a.getValue()[0]);
                if (byScore != 0) return byScore;
                int byAttended = Long.compare(a.getValue()[1], b.getValue()[1]);
                if (byAttended != 0) return byAttended;
                return String.valueOf(names.get(a.getKey())).compareToIgnoreCase(String.valueOf(names.get(b.getKey())));
            });

            List<Map<String, Object>> rows = new ArrayList<>();
            int rank = 1;
            for (Map.Entry<Long, long[]> e : sorted) {
                Map<String, Object> row = new LinkedHashMap<>();
                row.put("rank", rank++);
                row.put("userId", e.getKey());
                row.put("name", names.get(e.getKey()));
                row.put("attended", e.getValue()[1]);
                row.put("score", e.getValue()[0]);
                rows.add(row);
            }
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("totalParticipants", rows.size());
            body.put("rows", rows);
            return body;
        });
    }

    public List<Map<String, Object>> mySubmissions(User user, Long id) {
        return inTx(() -> {
            loadAndStartIfDue(id);
            List<Map<String, Object>> out = new ArrayList<>();
            for (CompetitionSubmission s : submissions.findByCompetitionIdAndUserIdOrderBySubmittedAtDesc(id, user.getId())) {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("id", s.getId());
                m.put("problemId", s.getProblem().getId());
                m.put("problemTitle", s.getProblem().getTitle());
                m.put("language", s.getLanguage());
                m.put("status", s.getStatus().name());
                m.put("passed", s.getPassedCount());
                m.put("total", s.getTotalCount());
                m.put("score", s.getScore());
                m.put("executionTimeMs", s.getExecutionTimeMs());
                m.put("submittedAtMs", s.getSubmittedAt().toEpochMilli());
                out.add(m);
            }
            return out;
        });
    }

    // =============================================================== certificates

    /**
     * The participant's pass certificate. It is issued the first time it is asked for, after the competition
     * has ended, if the participant reached the pass score and was not disqualified. Asking again returns the
     * same certificate (same code), so the QR code on it never changes.
     */
    public Map<String, Object> certificateFor(User user, Long id) {
        return inTx(() -> {
            Competition c = lockCompetition(id);
            Instant now = Instant.now();
            startIfDue(c, now);
            CompetitionParticipant p = participants.findByCompetitionIdAndUserId(id, user.getId())
                    .orElseThrow(() -> new ApiException(403, "NOT_JOINED", "You did not take part in this contest."));
            if (!COMPLETED.equals(statusOf(c, now)) && !p.isFinished() && !isTimeUp(c, p, now)) {
                throw new ApiException(409, "COMPETITION_NOT_FINISHED", "The certificate is available after you complete the contest or after it ends.");
            }
            if (p.isDisqualified()) {
                throw new ApiException(403, "DISQUALIFIED", "You were disqualified, so no certificate is issued.");
            }
            if (p.getScore() < passScoreOf(c)) {
                throw new ApiException(403, "NOT_PASSED", "You did not reach the pass score of " + passScoreOf(c) + ", so no certificate is issued.");
            }

            CompetitionCertificate existing = certificates.findByCompetitionIdAndUserId(id, user.getId()).orElse(null);
            if (existing != null) return certificateBody(existing);

            List<Map<String, Object>> rows = leaderboardRows(c, false);
            int rank = 0;
            for (Map<String, Object> row : rows) {
                if (user.getId().equals(row.get("userId")) && row.get("rank") instanceof Integer r) rank = r;
            }

            CompetitionCertificate cert = new CompetitionCertificate();
            cert.setCode(newCertificateCode());
            cert.setCompetition(c);
            cert.setUser(user);
            cert.setHolderName(p.getFullName() != null && !p.getFullName().isBlank() ? p.getFullName() : user.getName());
            cert.setCollegeName(p.getCollegeName());
            cert.setDegree(p.getDegree());
            cert.setUsername(p.getUsername());
            cert.setCompetitionName(c.getName());
            cert.setScore(p.getScore());
            cert.setPassScore(passScoreOf(c));
            cert.setFinalRank(rank);
            cert.setParticipantCount(rows.size());
            cert.setCompetitionDate(c.getStartedAt());
            cert.setDurationMinutes(c.getDurationMinutes());
            cert.setIssuedAt(now);
            certificates.save(cert);
            return certificateBody(cert);
        });
    }

    /** Public check used by the QR code: is there a real certificate with this code? */
    public Map<String, Object> verifyCertificate(String rawCode) {
        String code = rawCode == null ? "" : rawCode.trim().toUpperCase(Locale.ROOT);
        if (code.isEmpty() || code.length() > 40) {
            throw new ApiException(404, "CERTIFICATE_NOT_FOUND", "No certificate with this code exists.");
        }
        return inTx(() -> certificates.findByCode(code)
                .map(this::certificateBody)
                .orElseThrow(() -> new ApiException(404, "CERTIFICATE_NOT_FOUND", "No certificate with this code exists.")));
    }

    private Map<String, Object> certificateBody(CompetitionCertificate c) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("valid", true);
        m.put("code", c.getCode());
        m.put("holderName", c.getHolderName());
        m.put("collegeName", c.getCollegeName());
        m.put("degree", c.getDegree());
        m.put("username", c.getUsername());
        m.put("competitionName", c.getCompetitionName());
        m.put("score", c.getScore());
        m.put("passScore", c.getPassScore());
        m.put("rank", c.getFinalRank());
        m.put("participantCount", c.getParticipantCount());
        m.put("competitionDateMs", ms(c.getCompetitionDate()));
        m.put("durationMinutes", c.getDurationMinutes());
        m.put("issuedAtMs", ms(c.getIssuedAt()));
        return m;
    }

    private String newCertificateCode() {
        String code;
        do {
            StringBuilder sb = new StringBuilder("CZ-");
            for (int i = 0; i < 15; i++) {
                if (i > 0 && i % 5 == 0) sb.append('-');
                sb.append(CODE_ALPHABET.charAt(random.nextInt(CODE_ALPHABET.length())));
            }
            code = sb.toString();
        } while (certificates.existsByCode(code));
        return code;
    }

    // =============================================================== ADMIN SIDE

    public Map<String, Object> adminList() {
        return inTx(() -> {
            Instant now = Instant.now();
            startDueCompetitions(now);
            Map<Long, Long> counts = participantCounts();
            List<Map<String, Object>> items = new ArrayList<>();
            for (Competition c : competitions.findAllByOrderByScheduledStartDesc()) {
                items.add(adminSummary(c, now, counts.getOrDefault(c.getId(), 0L)));
            }
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("serverNowMs", now.toEpochMilli());
            body.put("competitions", items);
            return body;
        });
    }

    public Map<String, Object> create(Map<String, Object> body) {
        return inTx(() -> {
            Competition c = new Competition();
            c.setName(requireText(body.get("name"), "Name", 120));
            c.setDescription(optionalText(body.get("description"), 2000));
            c.setScheduledStart(parseStart(body.get("startTimeMs")));
            c.setDurationMinutes(parseDuration(body.get("durationMinutes")));
            c.setScheduledEnd(parseEnd(body.get("endTimeMs")));
            checkWindow(c);
            c.setPassScore(parsePassScore(body.get("passScore")));
            applyProblems(c, body);
            competitions.save(c);
            return adminSummary(c, Instant.now(), 0);
        });
    }

    public Map<String, Object> update(Long id, Map<String, Object> body) {
        return inTx(() -> {
            Competition c = lockCompetition(id);
            Instant now = Instant.now();
            startIfDue(c, now);

            if (body.containsKey("name")) c.setName(requireText(body.get("name"), "Name", 120));
            if (body.containsKey("description")) c.setDescription(optionalText(body.get("description"), 2000));

            boolean touchesSchedule = body.containsKey("startTimeMs")
                    || body.containsKey("durationMinutes") || body.containsKey("endTimeMs") || body.containsKey("problemIds")
                    || body.containsKey("tiers") || body.containsKey("problemMode");
            if (touchesSchedule) {
                if (c.getStartedAt() != null) {
                    throw new ApiException(409, "ALREADY_STARTED",
                            "This contest has already started, so only its name, description and pass score can be changed.");
                }
                if (body.containsKey("startTimeMs")) c.setScheduledStart(parseStart(body.get("startTimeMs")));
                if (body.containsKey("durationMinutes")) c.setDurationMinutes(parseDuration(body.get("durationMinutes")));
                if (body.containsKey("endTimeMs")) c.setScheduledEnd(parseEnd(body.get("endTimeMs")));
                checkWindow(c);
                if (body.containsKey("problemIds") || body.containsKey("tiers")) {
                    applyProblems(c, body);
                }
            }
            // The pass score may still be adjusted after the start (certificates are issued after the end).
            if (body.containsKey("passScore")) c.setPassScore(parsePassScore(body.get("passScore")));

            competitions.save(c);
            return adminSummary(c, now, participants.countByCompetitionId(id));
        });
    }

    public void delete(Long id) {
        inTx(() -> {
            lockCompetition(id);
            certificates.deleteAllByCompetition(id);
            submissions.deleteAllByCompetition(id);
            participants.deleteAllByCompetition(id);
            competitions.deleteById(id);
            return Boolean.TRUE;
        });
    }

    /** Starts the competition right now: picks the random problem and starts the 30-minute clock. */
    public Map<String, Object> startNow(Long id) {
        return inTx(() -> {
            Competition c = lockCompetition(id);
            Instant now = Instant.now();
            if (c.getStartedAt() != null) {
                throw new ApiException(409, "ALREADY_STARTED", "This contest has already started.");
            }
            if (!start(c, now)) {
                throw new ApiException(409, "NO_PROBLEMS", "This contest has no problems to choose from.");
            }
            if (c.getScheduledStart().isAfter(now)) c.setScheduledStart(now);
            competitions.save(c);
            return adminSummary(c, now, participants.countByCompetitionId(id));
        });
    }

    public List<Map<String, Object>> adminParticipants(Long id) {
        return inTx(() -> leaderboardRows(loadAndStartIfDue(id), true));
    }

    public List<Map<String, Object>> adminSubmissions(Long id) {
        return inTx(() -> {
            loadAndStartIfDue(id);
            List<Map<String, Object>> out = new ArrayList<>();
            for (CompetitionSubmission s : submissions.findAllWithUser(id)) {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("id", s.getId());
                m.put("userId", s.getUser().getId());
                m.put("problemTitle", s.getProblem().getTitle());
                m.put("username", s.getUser().getName());
                m.put("email", s.getUser().getEmail());
                m.put("language", s.getLanguage());
                m.put("status", s.getStatus().name());
                m.put("passed", s.getPassedCount());
                m.put("total", s.getTotalCount());
                m.put("score", s.getScore());
                m.put("executionTimeMs", s.getExecutionTimeMs());
                m.put("submittedAtMs", s.getSubmittedAt().toEpochMilli());
                m.put("code", s.getCode());
                out.add(m);
            }
            return out;
        });
    }

    public Map<String, Object> adminResults(Long id) {
        return inTx(() -> {
            Competition c = loadAndStartIfDue(id);
            Instant now = Instant.now();
            List<Map<String, Object>> rows = leaderboardRows(c, true);
            Map<String, Object> body = adminSummary(c, now, rows.size());
            body.put("rows", rows);
            body.put("winner", winnerOf(c));
            return body;
        });
    }

    // =============================================================== starting a competition

    /** Context of a validated, live request: who may judge which problem, and when the request arrived. */
    private record Ctx(Long competitionId, Long problemId, Instant receivedAt) {}

    /** Has this user already submitted a fully correct (locked) answer for this problem? */
    private boolean hasAccepted(Long competitionId, Long userId, Long problemId) {
        for (CompetitionSubmission s : submissions.findByCompetitionIdAndUserIdOrderBySubmittedAtDesc(competitionId, userId)) {
            if (s.getStatus() == SubmissionStatus.ACCEPTED && s.getProblem().getId().equals(problemId)) return true;
        }
        return false;
    }

    private Ctx requireLiveParticipant(User user, Long id, Long requestedProblemId, boolean forSubmit) {
        return inTx(() -> {
            Competition c = loadAndStartIfDue(id);
            Instant now = Instant.now();
            String status = statusOf(c, now);
            if (UPCOMING.equals(status)) {
                throw new ApiException(409, "COMPETITION_NOT_STARTED", "This contest has not started yet.");
            }
            if (COMPLETED.equals(status)) {
                throw new ApiException(409, "COMPETITION_ENDED", "This contest has ended. Submissions are closed.");
            }
            CompetitionParticipant p = participants.findByCompetitionIdAndUserId(id, user.getId())
                    .orElseThrow(() -> new ApiException(403, "NOT_JOINED", "You have not joined this contest."));
            if (p.isDisqualified()) {
                throw new ApiException(403, "DISQUALIFIED", "You have been disqualified from this contest.");
            }
            if (p.isFinished()) {
                throw new ApiException(409, "ALREADY_FINISHED", "You have already completed this contest.");
            }
            if (p.getExamStartedAt() == null) {
                throw new ApiException(409, "EXAM_NOT_STARTED", "Press Start exam first.");
            }
            if (isTimeUp(c, p, now)) {
                throw new ApiException(409, "TIME_UP", "Your time for this contest is over.");
            }
            Long problemId = null;
            if (isTiered(c)) {
                // a 3-problem contest: the code is for the problem the participant chose, which must belong to this contest
                for (CompetitionProblem t : c.getTiers()) {
                    if (t.getProblem().getId().equals(requestedProblemId)) problemId = t.getProblem().getId();
                }
                if (problemId == null) {
                    throw new ApiException(400, "BAD_REQUEST", "Choose one of the problems of this contest.");
                }
            } else {
                if (c.getSelectedProblem() == null) {
                    throw new ApiException(409, "NO_PROBLEMS", "This contest has no problem.");
                }
                problemId = c.getSelectedProblem().getId();
            }
            if (forSubmit && hasAccepted(id, user.getId(), problemId)) {
                throw new ApiException(409, "PROBLEM_LOCKED", "Your final answer for this problem is already submitted.");
            }
            return new Ctx(c.getId(), problemId, now);
        });
    }

    private Competition lockCompetition(Long id) {
        return competitions.findByIdForUpdate(id)
                .orElseThrow(() -> new ApiException(404, "COMPETITION_NOT_FOUND", "Contest not found."));
    }

    /** Loads a competition and, if its start time has passed, starts it (once, under a row lock). */
    private Competition loadAndStartIfDue(Long id) {
        Competition c = competitions.findById(id)
                .orElseThrow(() -> new ApiException(404, "COMPETITION_NOT_FOUND", "Contest not found."));
        Instant now = Instant.now();
        if (c.getStartedAt() == null && !now.isBefore(c.getScheduledStart())) {
            c = lockCompetition(id);
            startIfDue(c, now);
        }
        return c;
    }

    private void startDueCompetitions(Instant now) {
        for (Competition due : competitions.findByStartedAtIsNullAndScheduledStartLessThanEqual(now)) {
            startIfDue(lockCompetition(due.getId()), now);
        }
    }

    private void startIfDue(Competition c, Instant now) {
        if (c.getStartedAt() == null && !now.isBefore(c.getScheduledStart())) {
            // The clock counts from the scheduled time, so it does not matter when the first visitor arrives.
            start(c, c.getScheduledStart());
        }
    }

    /** Picks the random problem (once) and records the start time. Returns false when there is nothing to pick. */
    private boolean start(Competition c, Instant startedAt) {
        if (c.getStartedAt() != null) return false;
        if (isTiered(c)) {
            // a 3-problem set has no random pick: all three problems are used
            if (c.getTiers().size() != TIER_COUNT) return false;
            c.setStartedAt(startedAt);
            competitions.save(c);
            return true;
        }
        Problem chosen = c.getSelectedProblem();
        if (chosen == null) {
            List<Problem> pool = new ArrayList<>(c.getProblemPool());
            if (pool.isEmpty()) return false;
            chosen = pool.get(ThreadLocalRandom.current().nextInt(pool.size()));
            c.setSelectedProblem(chosen);
        }
        c.setStartedAt(startedAt);
        competitions.save(c);
        return true;
    }

    // =============================================================== leaderboard

    /**
     * Ranking: higher score first; equal scores -> whoever took less time (from their own start) ranks higher.
     * Participants without a score come next (in the order they joined). Disqualified participants are
     * listed last, without a rank.
     */
    private List<Map<String, Object>> leaderboardRows(Competition c, boolean forAdmin) {
        List<CompetitionParticipant> list = new ArrayList<>(participants.findAllWithUser(c.getId()));
        list.sort((a, b) -> {
            if (a.isDisqualified() != b.isDisqualified()) return a.isDisqualified() ? 1 : -1;
            int byScore = Integer.compare(b.getScore(), a.getScore());
            if (byScore != 0) return byScore;
            // equal scores: whoever needed less of their own time ranks higher; participants without a score go last
            boolean aScored = a.getScoreAchievedAt() != null;
            boolean bScored = b.getScoreAchievedAt() != null;
            if (aScored != bScored) return aScored ? -1 : 1;
            if (aScored) {
                int byTime = timeTakenOf(c, a).compareTo(timeTakenOf(c, b));
                if (byTime != 0) return byTime;
            }
            return compareNullsLast(a.getJoinedAt(), b.getJoinedAt());
        });

        List<Map<String, Object>> rows = new ArrayList<>();
        int rank = 1;
        for (CompetitionParticipant p : list) {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("rank", p.isDisqualified() ? null : rank++);
            row.put("userId", p.getUser().getId());
            row.put("username", p.getUsername() != null && !p.getUsername().isBlank() ? p.getUsername() : p.getUser().getName());
            row.put("score", p.getScore());
            row.put("problemsSolved", p.getProblemsSolved());
            row.put("submissionCount", p.getSubmissionCount());
            row.put("disqualified", p.isDisqualified());
            row.put("submittedAtMs", p.getScoreAchievedAt() == null ? null : p.getScoreAchievedAt().toEpochMilli());
            Long taken = null;
            if (p.getScoreAchievedAt() != null && c.getStartedAt() != null) {
                taken = timeTakenOf(c, p).getSeconds();
            }
            row.put("timeTakenSeconds", taken);
            if (forAdmin) {
                row.put("fullName", p.getFullName() != null ? p.getFullName() : p.getUser().getName());
                row.put("collegeName", p.getCollegeName());
                row.put("degree", p.getDegree());
                row.put("email", p.getContactEmail() != null ? p.getContactEmail() : p.getUser().getEmail());
                row.put("accountEmail", p.getUser().getEmail());
                row.put("violationCount", p.violations());
                row.put("lastViolationType", p.getLastViolationType());
                row.put("passed", hasPassed(c, p));
                row.put("joinedAtMs", p.getJoinedAt() == null ? null : p.getJoinedAt().toEpochMilli());
            }
            rows.add(row);
        }
        return rows;
    }

    private Map<String, Object> winnerOf(Competition c) {
        List<Map<String, Object>> rows = leaderboardRows(c, false);
        if (rows.isEmpty()) return null;
        Map<String, Object> top = rows.get(0);
        if (top.get("rank") == null || (int) top.get("score") <= 0) return null; // nobody qualified / nobody scored
        Map<String, Object> winner = new LinkedHashMap<>();
        winner.put("userId", top.get("userId"));
        winner.put("username", top.get("username"));
        winner.put("score", top.get("score"));
        winner.put("timeTakenSeconds", top.get("timeTakenSeconds"));
        return winner;
    }

    private static int compareNullsLast(Instant a, Instant b) {
        if (a == null && b == null) return 0;
        if (a == null) return 1;
        if (b == null) return -1;
        return a.compareTo(b);
    }

    private static int passScoreOf(Competition c) {
        return c.getPassScore() == null ? DEFAULT_PASS_SCORE : c.getPassScore();
    }

    private static boolean hasPassed(Competition c, CompetitionParticipant p) {
        return !p.isDisqualified() && p.getScore() >= passScoreOf(c);
    }

    // =============================================================== response building

    private static Instant endsAt(Competition c) {
        if (c.getStartedAt() == null) return null;
        return c.getScheduledEnd() != null ? c.getScheduledEnd() : c.getStartedAt().plusSeconds(60L * c.getDurationMinutes());
    }

    /** This participant's own deadline: their start + the time limit, but never after the contest closes. */
    private static Instant deadlineOf(Competition c, CompetitionParticipant p) {
        if (p.getExamStartedAt() == null || c.getStartedAt() == null) return null;
        Instant own = p.getExamStartedAt().plusSeconds(60L * c.getDurationMinutes());
        Instant close = endsAt(c);
        return own.isBefore(close) ? own : close;
    }

    private static boolean isTimeUp(Competition c, CompetitionParticipant p, Instant now) {
        Instant deadline = deadlineOf(c, p);
        return deadline != null && !now.isBefore(deadline);
    }

    /** Time from the participant's own start (older rows: the contest start) to their best score. */
    private static Duration timeTakenOf(Competition c, CompetitionParticipant p) {
        Instant from = p.getExamStartedAt() != null ? p.getExamStartedAt() : c.getStartedAt();
        if (from == null || p.getScoreAchievedAt() == null) return Duration.ZERO;
        Duration taken = Duration.between(from, p.getScoreAchievedAt());
        return taken.isNegative() ? Duration.ZERO : taken;
    }

    private static String statusOf(Competition c, Instant now) {
        if (c.getStartedAt() == null) return UPCOMING;
        return now.isBefore(endsAt(c)) ? LIVE : COMPLETED;
    }

    private static Long ms(Instant i) {
        return i == null ? null : i.toEpochMilli();
    }

    private Map<Long, Long> participantCounts() {
        Map<Long, Long> counts = new HashMap<>();
        for (Object[] row : participants.countPerCompetition()) {
            counts.put(((Number) row[0]).longValue(), ((Number) row[1]).longValue());
        }
        return counts;
    }

    private Map<String, Object> summary(Competition c, Instant now, long participantCount) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", c.getId());
        m.put("name", c.getName());
        m.put("problemMode", modeOf(c));
        m.put("description", c.getDescription() == null ? "" : c.getDescription());
        m.put("status", statusOf(c, now));
        m.put("durationMinutes", c.getDurationMinutes());
        m.put("passScore", passScoreOf(c));
        m.put("scheduledStartMs", ms(c.getScheduledStart()));
        m.put("scheduledEndMs", ms(c.getScheduledEnd() != null
                ? c.getScheduledEnd()
                : c.getScheduledStart().plusSeconds(60L * c.getDurationMinutes())));
        m.put("startedAtMs", ms(c.getStartedAt()));
        m.put("endsAtMs", ms(endsAt(c)));
        m.put("participantCount", participantCount);
        return m;
    }

    private Map<String, Object> adminSummary(Competition c, Instant now, long participantCount) {
        Map<String, Object> m = summary(c, now, participantCount);
        List<Map<String, Object>> pool = new ArrayList<>();
        List<Long> poolIds = new ArrayList<>();
        for (Problem p : c.getProblemPool()) {
            Map<String, Object> pm = new LinkedHashMap<>();
            pm.put("id", p.getId());
            pm.put("title", p.getTitle());
            pm.put("difficulty", p.getDifficulty().name());
            pool.add(pm);
            poolIds.add(p.getId());
        }
        m.put("problemIds", poolIds);
        m.put("problemPool", pool);
        List<Map<String, Object>> tierList = new ArrayList<>();
        for (CompetitionProblem t : c.getTiers()) {
            Map<String, Object> tm = new LinkedHashMap<>();
            tm.put("tier", t.getTier());
            tm.put("problemId", t.getProblem().getId());
            tm.put("title", t.getProblem().getTitle());
            tm.put("difficulty", t.getProblem().getDifficulty().name());
            tm.put("weight", t.getWeight());
            tierList.add(tm);
        }
        m.put("tiers", tierList);
        Problem selected = c.getSelectedProblem();
        if (selected != null) {
            Map<String, Object> sm = new LinkedHashMap<>();
            sm.put("id", selected.getId());
            sm.put("title", selected.getTitle());
            m.put("selectedProblem", sm);
        } else {
            m.put("selectedProblem", null);
        }
        m.put("submissionCount", c.getId() == null ? 0 : submissions.countByCompetitionId(c.getId()));
        if (COMPLETED.equals(m.get("status"))) m.put("winner", winnerOf(c));
        return m;
    }

    /** The problem as a participant sees it: description, starter code and the SAMPLE test cases only. */
    private Map<String, Object> problemView(Problem p) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", p.getId());
        m.put("title", p.getTitle());
        m.put("description", p.getDescription());
        m.put("difficulty", p.getDifficulty().name());
        m.put("topicTags", new ArrayList<>(p.getTopicTags()));
        m.put("javaStarterCode", p.getJavaStarterCode());
        m.put("pythonStarterCode", p.getPythonStarterCode());
        m.put("cppStarterCode", p.getCppStarterCode());
        m.put("javascriptStarterCode", p.getJavascriptStarterCode());
        List<Map<String, String>> samples = new ArrayList<>();
        for (TestCase tc : p.getTestCases()) {
            if (tc.isVisible()) { // hidden test cases are never sent to the browser
                Map<String, String> sample = new LinkedHashMap<>();
                sample.put("input", tc.getInput());
                sample.put("expectedOutput", tc.getExpectedOutput());
                samples.add(sample);
            }
        }
        m.put("testCases", samples);
        return m;
    }

    private Map<String, Object> judgedBody(JudgeService.Outcome outcome, String mode, String language) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("kind", "JUDGED");
        body.put("mode", mode);
        body.put("status", outcome.status().name());
        body.put("language", normalizeLanguage(language));
        body.put("executionTimeMs", outcome.timeMs());
        body.put("passed", outcome.passed());
        body.put("total", outcome.total());
        body.put("failedAt", outcome.failedAt());
        body.put("compileError", outcome.compileError() == null ? "" : outcome.compileError());
        body.put("testResults", outcome.testResults());
        return body;
    }

    private void failIfNotJudged(JudgeService.Outcome outcome) {
        switch (outcome.kind()) {
            case PROBLEM_NOT_FOUND:
                throw new ApiException(404, "PROBLEM_NOT_FOUND", "The problem of this contest no longer exists.");
            case NO_TEST_CASES:
                throw new ApiException(409, "NO_TEST_CASES", "This problem has no test cases.");
            case UNAVAILABLE:
                throw new ApiException(503, "JUDGE_UNAVAILABLE", String.valueOf(outcome.detail()));
            default:
                break;
        }
    }

    private static String normalizeLanguage(String language) {
        return switch (String.valueOf(language).toLowerCase()) {
            case "python" -> "Python";
            case "java" -> "Java";
            case "cpp", "c++" -> "C++";
            case "javascript", "js" -> "JavaScript";
            case "csharp", "c#" -> "C#";
            case "rust" -> "Rust";
            default -> String.valueOf(language);
        };
    }

    // =============================================================== input checks

    private static void validateCode(String code) {
        if (code == null || code.isBlank()) throw new ApiException(400, "EMPTY_CODE", "Write some code first.");
        if (code.length() > MAX_CODE_LENGTH) throw new ApiException(413, "CODE_TOO_LARGE", "Code is too large.");
    }

    private static ApiException bad(String message) {
        return new ApiException(400, "BAD_REQUEST", message);
    }

    /** One text field of the registration form: trimmed, length-checked, with its own error code. */
    private static String formText(Map<String, Object> form, String field, int min, int max, String code, String message) {
        Object value = form == null ? null : form.get(field);
        String s = value == null ? "" : value.toString().trim().replaceAll("\\s+", " ");
        if (s.length() < min || s.length() > max) throw new ApiException(400, code, message);
        return s;
    }

    private static String requireText(Object value, String field, int max) {
        String s = value == null ? "" : value.toString().trim();
        if (s.isEmpty()) throw bad(field + " is required.");
        if (s.length() > max) throw bad(field + " must be at most " + max + " characters.");
        return s;
    }

    private static String optionalText(Object value, int max) {
        String s = value == null ? "" : value.toString().trim();
        if (s.length() > max) throw bad("Description must be at most " + max + " characters.");
        return s;
    }

    private static long requireLong(Object value, String field) {
        if (value instanceof Number n) return n.longValue();
        try {
            return Long.parseLong(String.valueOf(value));
        } catch (NumberFormatException e) {
            throw bad(field + " is invalid.");
        }
    }

    private static Instant parseStart(Object value) {
        Instant start = Instant.ofEpochMilli(requireLong(value, "Start time"));
        if (start.isBefore(Instant.now().minusSeconds(60))) {
            throw new ApiException(400, "START_IN_PAST", "The start time must not be in the past.");
        }
        return start;
    }

    private static Instant parseEnd(Object value) {
        Instant end = Instant.ofEpochMilli(requireLong(value, "End time"));
        if (!end.isAfter(Instant.now())) {
            throw new ApiException(400, "INVALID_END", "The end time must be in the future.");
        }
        return end;
    }

    /** The contest must stay open at least as long as one participant's time limit. */
    private static void checkWindow(Competition c) {
        if (c.getScheduledEnd() != null
                && c.getScheduledEnd().isBefore(c.getScheduledStart().plusSeconds(60L * c.getDurationMinutes()))) {
            throw new ApiException(400, "INVALID_END",
                    "The end time must be at least the time limit after the start time.");
        }
    }

    private static int parseDuration(Object value) {
        if (value == null || value.toString().isBlank()) return DEFAULT_DURATION_MINUTES;
        long minutes = requireLong(value, "Duration");
        if (minutes < 1 || minutes > MAX_DURATION_MINUTES) {
            throw bad("Duration must be between 1 and " + MAX_DURATION_MINUTES + " minutes.");
        }
        return (int) minutes;
    }

    private static int parsePassScore(Object value) {
        if (value == null || value.toString().isBlank()) return DEFAULT_PASS_SCORE;
        long score = requireLong(value, "Pass score");
        if (score < 1 || score > 100) throw bad("The pass score must be between 1 and 100.");
        return (int) score;
    }

    // =============================================================== 3-problem contests

    private static boolean isTiered(Competition c) {
        return MODE_TIERED.equals(c.getProblemMode());
    }

    private static String modeOf(Competition c) {
        return isTiered(c) ? MODE_TIERED : MODE_RANDOM;
    }

    /** Are the problem(s) of this contest decided? (A one-problem contest decides at the start, a set decides when created.) */
    private static boolean hasProblems(Competition c) {
        return isTiered(c) ? c.getStartedAt() != null && !c.getTiers().isEmpty() : c.getSelectedProblem() != null;
    }

    /**
     * Score of a 3-problem contest: for each problem, the best share of test cases the participant passed,
     * times the weight of that problem; the three parts are added up (0-100).
     */
    private Map<String, Object> applyTieredScore(Competition c, CompetitionParticipant p, User user, Ctx ctx) {
        Map<Long, Integer> best = new HashMap<>();
        Set<Long> solved = new HashSet<>();
        for (CompetitionSubmission s : submissions.findByCompetitionIdAndUserIdOrderBySubmittedAtDesc(c.getId(), user.getId())) {
            Long problemId = s.getProblem().getId();
            best.merge(problemId, s.getScore(), Math::max);
            if (s.getStatus() == SubmissionStatus.ACCEPTED) solved.add(problemId);
        }

        int total = 0;
        int weight = 0;
        int problemPoints = 0;
        for (CompetitionProblem t : c.getTiers()) {
            int points = Math.round(best.getOrDefault(t.getProblem().getId(), 0) * t.getWeight() / 100f);
            total += points;
            if (t.getProblem().getId().equals(ctx.problemId())) {
                weight = t.getWeight();
                problemPoints = points;
            }
        }
        total = Math.min(FULL_SCORE, total);

        if (total > p.getScore()) {            // only a better total changes the ranking
            p.setScore(total);
            p.setScoreAchievedAt(ctx.receivedAt());
        }
        p.setProblemsSolved(solved.size());
        // even when all three problems are solved the exam stays open until the user presses "Finish exam"

        Map<String, Object> info = new LinkedHashMap<>();
        info.put("tiered", true);
        info.put("weight", weight);
        info.put("problemPoints", problemPoints);
        info.put("problemBest", best.getOrDefault(ctx.problemId(), 0));
        info.put("solvedCount", solved.size());
        info.put("problemCount", c.getTiers().size());
        return info;
    }

    /** Sets the problems of a contest that has not started: a fixed 3-problem set, or a pool to pick one problem from. */
    private void applyProblems(Competition c, Map<String, Object> body) {
        String mode = body.get("problemMode") == null
                ? MODE_RANDOM
                : body.get("problemMode").toString().trim().toUpperCase(Locale.ROOT);
        if (!MODE_RANDOM.equals(mode) && !MODE_TIERED.equals(mode)) throw bad("Unknown problem mode.");

        if (MODE_TIERED.equals(mode)) {
            List<CompetitionProblem> set = loadTiers(c, body.get("tiers"));
            c.setProblemMode(MODE_TIERED);
            c.setSelectedProblem(null);
            c.getTiers().clear();
            c.getTiers().addAll(set);
            // the pool holds the same three problems, so a problem that is in use can never be deleted by mistake
            c.getProblemPool().clear();
            for (CompetitionProblem t : set) c.getProblemPool().add(t.getProblem());
        } else {
            Set<Problem> pool = loadProblems(body.get("problemIds"));
            c.setProblemMode(MODE_RANDOM);
            c.getTiers().clear();
            c.getProblemPool().clear();
            c.getProblemPool().addAll(pool);
        }
    }

    /** Checks and builds the 3 problems of a set: one per tier, no repeats, weights add up to exactly 100. */
    private List<CompetitionProblem> loadTiers(Competition c, Object value) {
        if (!(value instanceof List<?> list) || list.size() != TIER_COUNT) {
            throw bad("A 3-problem set needs exactly one Low, one Medium and one High problem.");
        }
        Map<String, CompetitionProblem> byTier = new LinkedHashMap<>();
        Set<Long> used = new HashSet<>();
        int total = 0;
        for (Object item : list) {
            if (!(item instanceof Map<?, ?> row)) throw bad("The problem set is not valid.");
            String tier = String.valueOf(row.get("tier")).trim().toUpperCase(Locale.ROOT);
            if (!TIERS.contains(tier) || byTier.containsKey(tier)) {
                throw bad("Each of Low, Medium and High must be used exactly once.");
            }
            long problemId = requireLong(row.get("problemId"), "Problem");
            if (!used.add(problemId)) throw bad("The same problem cannot be used twice in one set.");
            long weight = requireLong(row.get("weight"), "Score weight");
            if (weight < 1 || weight > 98) throw bad("Each score weight must be between 1 and 98 points.");
            Problem problem = problems.findById(problemId)
                    .orElseThrow(() -> bad("Some of the selected problems no longer exist."));

            CompetitionProblem cp = new CompetitionProblem();
            cp.setCompetition(c);
            cp.setProblem(problem);
            cp.setTier(tier);
            cp.setTierOrder(TIERS.indexOf(tier) + 1);
            cp.setWeight((int) weight);
            byTier.put(tier, cp);
            total += (int) weight;
        }
        if (total != FULL_SCORE) throw bad("The score weights must add up to exactly 100 (now " + total + ").");

        List<CompetitionProblem> ordered = new ArrayList<>();
        for (String tier : TIERS) ordered.add(byTier.get(tier));
        return ordered;
    }

    private Set<Problem> loadProblems(Object value) {
        if (!(value instanceof List<?> list) || list.isEmpty()) {
            throw bad("Select at least one problem.");
        }
        Set<Long> ids = new LinkedHashSet<>();
        for (Object o : list) ids.add(requireLong(o, "Problem id"));
        List<Problem> found = problems.findAllById(ids);
        if (found.size() != ids.size()) {
            throw bad("Some of the selected problems no longer exist.");
        }
        return new LinkedHashSet<>(found);
    }
}
