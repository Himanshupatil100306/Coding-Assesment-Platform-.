package com.codeszone.service;

import com.codeszone.entity.*;
import com.codeszone.judge.CodeRunner;
import com.codeszone.judge.SandboxProtocol;
import com.codeszone.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;

/**
 * The candidate side of an assessment. Every call checks the logged-in account, and questions leave the server
 * only through QuestionRules.candidateView, which never includes answers or hidden tests.
 */
@Service
@RequiredArgsConstructor
public class ExamService {

    private static final int MAX_ANSWER = 50_000;

    private final AssessmentRepository assessments;
    private final AssessmentInvitationRepository invitations;
    private final InvitationTokenRepository tokens;
    private final AssessmentQuestionLinkRepository links;
    private final ExamAttemptRepository attempts;
    private final ExamAnswerRepository answers;
    private final ExamEventRepository events;
    private final OrganizerService organizers;
    private final JudgeService judge;
    private final JsonMapper json;
    private final Map<Long, Instant> lastRun = new ConcurrentHashMap<>();

    /** The frozen question saved when the assessment was published. */
    record Snapshot(String questionId, String type, String title, String difficulty, int marks, BigDecimal negativeMarks,
                    Integer timeLimitSeconds, QuestionRules.Content content) {
    }

    // ----- before the exam -----

    @Transactional
    public Map<String, Object> session(String email, String token) {
        User user = organizers.requireUser(email);
        AssessmentInvitation i = invitation(user, token);
        Assessment a = assessment(i);
        Instant now = Instant.now();
        List<ExamAttempt> mine = attempts.findByInvitationIdOrderByAttemptNo(i.getId());
        mine.forEach(x -> closeIfOver(x, now));
        ExamAttempt active = mine.stream().filter(x -> "IN_PROGRESS".equals(x.getStatus())).findFirst().orElse(null);

        Map<String, Object> m = new LinkedHashMap<>();
        m.put("title", a.getTitle());
        m.put("organization", a.getOrganization());
        m.put("candidateName", user.getName());
        m.put("startsAt", a.getStartsAt());
        m.put("endsAt", a.getEndsAt());
        m.put("timeZone", a.getTimeZone());
        m.put("serverNow", now);
        m.put("durationMinutes", a.getDurationMinutes());
        m.put("examStatus", AssessmentRules.status(a.getLifecycle(), a.getStartsAt(), a.getEndsAt(), now));
        m.put("instructions", a.getInstructions());
        m.put("totalMarks", a.getTotalMarks());
        m.put("passingMarks", a.getPassingMarks());
        m.put("negativeMarking", a.isNegativeMarking());
        m.put("allowNavigation", a.isAllowNavigation());
        m.put("autoSubmit", a.isAutoSubmit());
        m.put("requireCamera", a.isRequireCamera());
        m.put("requireFullScreen", a.isRequireFullScreen());
        m.put("entryClosesAt", cutoff(a));
        m.put("attemptsUsed", mine.size());
        m.put("maxAttempts", a.getMaxAttempts());
        m.put("activeAttemptId", active == null ? null : active.getId());
        m.put("accepted", i.getAcceptedAt() != null);
        m.put("startProblem", startProblem(a, mine, active != null, now));
        m.put("lastSubmittedAt", mine.stream().map(ExamAttempt::getSubmittedAt).filter(Objects::nonNull).reduce((x, y) -> y).orElse(null));
        return m;
    }

    @Transactional
    public Map<String, Object> start(String email, String token, boolean rulesAccepted, boolean cameraReady, boolean fullScreenReady) {
        User user = organizers.requireUser(email);
        AssessmentInvitation i = invitation(user, token);
        Assessment a = assessment(i);
        Instant now = Instant.now();
        List<ExamAttempt> mine = attempts.findByInvitationIdOrderByAttemptNo(i.getId());
        mine.forEach(x -> closeIfOver(x, now));
        Optional<ExamAttempt> active = mine.stream().filter(x -> "IN_PROGRESS".equals(x.getStatus())).findFirst();
        if (active.isPresent()) return Map.of("attemptId", active.get().getId()); // starting again resumes

        if (!rulesAccepted) throw new OrganizerException(400, "RULES_NOT_ACCEPTED", "Accept the examination rules first.");
        // The server cannot see the device; these flags come from the system check in the browser.
        if ((a.isRequireCamera() && !cameraReady) || (a.isRequireFullScreen() && !fullScreenReady)) {
            throw new OrganizerException(400, "CHECKS_INCOMPLETE", "Complete the system check first.");
        }
        String problem = startProblem(a, mine, false, now);
        if (problem != null) throw new OrganizerException(409, problem, reason(problem));

        if (i.getAcceptedAt() == null) {
            i.setAcceptedAt(now);
            i.setAcceptedUserId(user.getId());
        }
        List<Long> order = new ArrayList<>(links.findByAssessmentIdOrderByPosition(a.getId()).stream().map(AssessmentQuestionLink::getId).toList());
        if (a.isRandomizeQuestions()) Collections.shuffle(order, new java.security.SecureRandom());
        ExamAttempt x = new ExamAttempt();
        x.setAssessmentId(a.getId());
        x.setInvitationId(i.getId());
        x.setUserId(user.getId());
        x.setAttemptNo(mine.size() + 1);
        x.setStatus("IN_PROGRESS");
        x.setStartedAt(now);
        x.setDeadline(ExamRules.deadline(now, a.getDurationMinutes(), a.getEndsAt()));
        x.setRulesAcceptedAt(now);
        x.setAutoSubmit(a.isAutoSubmit());
        x.setQuestionOrder(order.stream().map(String::valueOf).collect(Collectors.joining(",")));
        return Map.of("attemptId", attempts.saveAndFlush(x).getId());
    }

    // ----- during the exam -----

    @Transactional
    public Map<String, Object> state(String email, Long attemptId) {
        ExamAttempt x = locked(organizers.requireUser(email), attemptId);
        Instant now = Instant.now();
        closeIfOver(x, now);
        Assessment a = assessments.findById(x.getAssessmentId()).orElseThrow(ExamService::notFound);
        Map<Long, ExamAnswer> saved = answers.findByAttemptId(x.getId()).stream()
                .collect(Collectors.toMap(ExamAnswer::getLinkId, s -> s));
        List<Long> order = order(x);

        Map<String, Object> m = new LinkedHashMap<>();
        m.put("attemptId", x.getId());
        m.put("title", a.getTitle());
        m.put("status", x.getStatus());
        m.put("serverNow", now);
        m.put("deadline", x.getDeadline());
        m.put("allowNavigation", a.isAllowNavigation());
        m.put("requireCamera", a.isRequireCamera());
        m.put("requireFullScreen", a.isRequireFullScreen());
        m.put("total", order.size());
        m.put("currentIndex", x.getCurrentIndex());
        m.put("showEventWarnings", !Boolean.FALSE.equals(a.getShowEventWarnings()));
        m.put("answered", saved.values().stream().filter(ExamService::hasContent).count());
        if (!"IN_PROGRESS".equals(x.getStatus())) {
            m.put("submittedAt", x.getSubmittedAt());
            m.put("submitType", x.getSubmitType());
            return m; // no questions after submission
        }
        requireOpen(x);
        List<Map<String, Object>> questions = new ArrayList<>();
        for (int n = 0; n < order.size(); n++) {
            if (!a.isAllowNavigation() && n != x.getCurrentIndex()) continue; // other questions are not even sent
            Long linkId = order.get(n);
            Snapshot q = snapshot(a, linkId);
            Map<String, Object> view = QuestionRules.candidateView(q.type(), q.title(), q.difficulty(), q.marks(),
                    a.isNegativeMarking() ? q.negativeMarks() : null, q.timeLimitSeconds(), q.content());
            view.put("id", linkId);
            view.put("number", n + 1);
            ExamAnswer s = saved.get(linkId);
            if (s != null) {
                Map<String, Object> answer = new LinkedHashMap<>();
                answer.put("selected", parse(s.getSelected()));
                answer.put("text", s.getTextAnswer() == null ? "" : s.getTextAnswer());
                answer.put("language", s.getLanguage());
                answer.put("submitted", s.getSubmittedAt() != null);
                answer.put("revision", s.getRevision());
                view.put("answer", answer);
            }
            questions.add(view);
        }
        m.put("questions", questions);
        return m;
    }

    /** Autosave, and "Submit answer" when markSubmitted is true. */
    @Transactional
    public Map<String, Object> save(String email, Long attemptId, Long linkId, List<Integer> selected, String text,
                                    String language, long revision, boolean markSubmitted) {
        ExamAttempt x = locked(organizers.requireUser(email), attemptId);
        requireWritable(x);
        Assessment a = assessments.findById(x.getAssessmentId()).orElseThrow(ExamService::notFound);
        int index = requireQuestion(x, a, linkId);
        Snapshot q = snapshot(a, linkId);
        if (text != null && text.length() > MAX_ANSWER) {
            throw new OrganizerException(400, "ANSWER_TOO_LONG", "The answer is too long.");
        }
        ExamAnswer s = answers.findByAttemptIdAndLinkId(x.getId(), linkId).orElseGet(() -> {
            ExamAnswer fresh = new ExamAnswer();
            fresh.setAttemptId(x.getId());
            fresh.setLinkId(linkId);
            return fresh;
        });
        if (revision >= s.getRevision()) {
            String chosen = null;
            String written = text;
            String lang = null;
            if ("MCQ".equals(q.type())) {
                try {
                    chosen = ExamRules.cleanSelection(selected, q.content().options().size()).stream()
                            .map(String::valueOf).collect(Collectors.joining(","));
                } catch (IllegalArgumentException e) {
                    throw new OrganizerException(400, "BAD_ANSWER", "That option does not exist.");
                }
                written = null;
            } else if ("CODING".equals(q.type())) {
                lang = requireLanguage(q, language);
            }
            boolean changed = !Objects.equals(chosen, s.getSelected()) || !Objects.equals(written, s.getTextAnswer())
                    || !Objects.equals(lang, s.getLanguage());
            s.setSelected(chosen);
            s.setTextAnswer(written);
            s.setLanguage(lang);
            s.setRevision(revision);
            s.setSavedAt(Instant.now());
            if (changed) s.setSubmittedAt(null);
        }
        if (markSubmitted) {
            s.setSubmittedAt(Instant.now());
            if (!a.isAllowNavigation() && index < order(x).size() - 1) x.setCurrentIndex(index + 1);
        }
        answers.save(s);
        return Map.of("savedAt", s.getSavedAt() == null ? Instant.now() : s.getSavedAt(), "currentIndex", x.getCurrentIndex(),
                "coding", "CODING".equals(q.type()));
    }

    /** Question progress: remembers where the candidate is, when moving between questions is allowed. */
    @Transactional
    public void position(String email, Long attemptId, Long linkId) {
        ExamAttempt x = locked(organizers.requireUser(email), attemptId);
        requireWritable(x);
        Assessment a = assessments.findById(x.getAssessmentId()).orElseThrow(ExamService::notFound);
        if (a.isAllowNavigation()) x.setCurrentIndex(requireQuestion(x, a, linkId));
    }

    /** Runs code against the sample cases only. Deliberately not transactional: running code takes seconds. */
    public Map<String, Object> run(String email, Long attemptId, Long linkId, String language, String code, String customInput) {
        User user = organizers.requireUser(email);
        ExamAttempt x = attempts.findByIdAndUserId(attemptId, user.getId()).orElseThrow(ExamService::notFound);
        requireWritable(x);
        Assessment a = assessments.findById(x.getAssessmentId()).orElseThrow(ExamService::notFound);
        requireQuestion(x, a, linkId);
        Snapshot q = snapshot(a, linkId);
        if (!"CODING".equals(q.type())) throw new OrganizerException(400, "NOT_CODING", "Only coding questions can be run.");
        String lang = requireLanguage(q, language);
        if (code == null || code.isBlank() || code.length() > MAX_ANSWER) {
            throw new OrganizerException(400, "BAD_CODE", "Enter your code first.");
        }
        Instant now = Instant.now();
        Instant before = lastRun.get(x.getId());
        if (before != null && now.isBefore(before.plusSeconds(5))) {
            throw new OrganizerException(429, "TOO_SOON", "Wait a few seconds before running again.");
        }
        lastRun.put(x.getId(), now);
        int time = q.content().executionTimeLimitMs() == null ? 6000 : q.content().executionTimeLimitMs();
        int memory = q.content().memoryLimitMb() == null ? 256 : q.content().memoryLimitMb();
        Map<String, Object> m = new LinkedHashMap<>();
        if (customInput != null) {
            SandboxProtocol.Response r = judge.runCustom(lang, code, customInput, time, memory);
            if (r.setupError() != null) throw unavailable(r.setupError());
            m.put("custom", true);
            if (r.compileError() != null || r.notRunnable() != null) {
                m.put("status", "COMPILATION_ERROR");
                m.put("compileError", r.compileError() != null ? r.compileError() : r.notRunnable());
            } else {
                CodeRunner.ExecResult e = r.results().get(0);
                m.put("status", e.timedOut() ? "TIME_LIMIT_EXCEEDED" : e.exitCode() != 0 ? "RUNTIME_ERROR" : "FINISHED");
                m.put("output", e.stdout());
                m.put("error", e.stderr());
                m.put("timeMs", e.timeMs());
            }
            return m;
        }
        JudgeService.Outcome o = judge.runIsolated(lang, code, q.content().sampleCases().stream()
                .map(c -> new String[]{c.input(), c.output()}).toList(), true, time, memory);
        if (o.kind() != JudgeService.Kind.JUDGED) {
            throw unavailable(o.detail() == null ? "There are no sample cases to run." : o.detail());
        }
        m.put("status", o.status());
        m.put("compileError", o.compileError());
        m.put("passed", o.passed());
        m.put("total", o.total());
        m.put("testResults", o.testResults());
        return m;
    }

    private static OrganizerException unavailable(String message) {
        return new OrganizerException(503, "JUDGE_UNAVAILABLE", message);
    }

    /** Repeating a submission returns the same confirmation and changes nothing. */
    @Transactional
    public Map<String, Object> submit(String email, Long attemptId) {
        ExamAttempt x = locked(organizers.requireUser(email), attemptId);
        Instant now = Instant.now();
        closeIfOver(x, now);
        if ("IN_PROGRESS".equals(x.getStatus())) {
            requireOpen(x);
            x.setStatus("SUBMITTED");
            x.setSubmitType(now.isBefore(x.getDeadline()) ? "MANUAL" : x.isAutoSubmit() ? "AUTO" : "TIME_EXPIRED");
            x.setSubmittedAt(now.isBefore(x.getDeadline()) ? now : x.getDeadline());
        }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("attemptId", x.getId());
        m.put("submittedAt", x.getSubmittedAt());
        m.put("submitType", x.getSubmitType());
        m.put("answered", answers.findByAttemptId(x.getId()).stream().filter(ExamService::hasContent).count());
        m.put("total", order(x).size());
        return m;
    }

    /** Records a disclosed exam event for a human to review. Nobody is disqualified or penalised automatically. */
    @Transactional
    public Map<String, Object> event(String email, Long attemptId, String type, Integer durationSeconds) {
        ExamAttempt x = locked(organizers.requireUser(email), attemptId);
        if (!ExamScoring.EVENT_TYPES.contains(type)) {
            throw new OrganizerException(400, "BAD_EVENT", "Unknown event.");
        }
        Instant now = Instant.now();
        List<ExamEvent> recorded = events.findByAttemptIdOrderById(x.getId());
        boolean repeat = recorded.stream().anyMatch(e -> e.getType().equals(type) && e.getOccurredAt().isAfter(now.minusSeconds(2)));
        if ("IN_PROGRESS".equals(x.getStatus()) && recorded.size() < 500 && !repeat) {
            Integer duration = durationSeconds == null ? null : Math.max(0, Math.min(durationSeconds, 86_400));
            events.save(new ExamEvent(x.getId(), type, now, duration));
            if (!"CONNECTION_LOST".equals(type)) x.setViolations(x.getViolations() + 1);
        }
        Assessment a = assessments.findById(x.getAssessmentId()).orElseThrow(ExamService::notFound);
        return Map.of("warn", !Boolean.FALSE.equals(a.getShowEventWarnings()), "count", x.getViolations());
    }

    /** Closes attempts whose browser never came back. Saved answers are kept. */
    @Scheduled(initialDelayString = "PT30S", fixedDelayString = "PT30S")
    public void closeOverdueAttempts() {
        Instant cutoff = Instant.now().minus(ExamRules.SAVE_GRACE);
        attempts.closeOverdue(true, "AUTO", cutoff);
        attempts.closeOverdue(false, "TIME_EXPIRED", cutoff);
    }

    // ----- checks -----

    private AssessmentInvitation invitation(User user, String token) {
        OrganizerException bad = new OrganizerException(404, "INVALID_LINK", "This invitation link is not valid.");
        if (!InvitationRules.looksLikeToken(token)) throw bad;
        AssessmentInvitation i = tokens.findByTokenHash(InvitationRules.hash(token))
                .flatMap(t -> invitations.findById(t.getInvitationId()))
                .orElseThrow(() -> bad);
        switch (InvitationRules.access(i.getRevokedAt(), i.getExpiresAt(), Instant.now(), i.getEmail(),
                user.getEmail(), i.getAcceptedUserId(), user.getId())) {
            case WRONG_ACCOUNT -> throw new OrganizerException(403, "WRONG_ACCOUNT", "Log in with the email address that received this invitation.");
            case REVOKED -> throw new OrganizerException(410, "REVOKED", "This invitation has been withdrawn.");
            case EXPIRED -> throw new OrganizerException(410, "EXPIRED", "This invitation has expired.");
            case USED_BY_OTHER -> throw new OrganizerException(409, "ALREADY_USED", "This invitation was already used by another account.");
            case OK -> { }
        }
        return i;
    }

    private Assessment assessment(AssessmentInvitation i) {
        return assessments.findById(i.getAssessmentId()).orElseThrow(ExamService::notFound);
    }

    private ExamAttempt locked(User user, Long attemptId) {
        return attempts.lock(attemptId, user.getId()).orElseThrow(ExamService::notFound);
    }

    /** The assessment must still be published and the invitation not withdrawn. */
    private void requireOpen(ExamAttempt x) {
        Assessment a = assessments.findById(x.getAssessmentId()).orElseThrow(ExamService::notFound);
        AssessmentInvitation i = invitations.findById(x.getInvitationId()).orElseThrow(ExamService::notFound);
        if (!"PUBLISHED".equals(a.getLifecycle()) || i.getRevokedAt() != null) {
            throw new OrganizerException(410, "EXAM_CLOSED", "This exam was cancelled or your invitation was withdrawn.");
        }
    }

    private void requireWritable(ExamAttempt x) {
        if (!"IN_PROGRESS".equals(x.getStatus())) {
            throw new OrganizerException(409, "ALREADY_SUBMITTED", "This exam has already been submitted.");
        }
        if (!ExamRules.acceptsAnswers(Instant.now(), x.getDeadline())) {
            throw new OrganizerException(409, "TIME_UP", "Time is up.");
        }
        requireOpen(x);
    }

    private int requireQuestion(ExamAttempt x, Assessment a, Long linkId) {
        int index = order(x).indexOf(linkId);
        if (index < 0) throw notFound();
        if (!a.isAllowNavigation() && index != x.getCurrentIndex()) {
            throw new OrganizerException(409, "NAVIGATION_LOCKED", "You can only answer the current question.");
        }
        return index;
    }

    private static void closeIfOver(ExamAttempt x, Instant now) {
        if ("IN_PROGRESS".equals(x.getStatus()) && !ExamRules.acceptsAnswers(now, x.getDeadline())) {
            x.setStatus("SUBMITTED");
            x.setSubmitType(x.isAutoSubmit() ? "AUTO" : "TIME_EXPIRED");
            x.setSubmittedAt(x.getDeadline());
        }
    }

    private String startProblem(Assessment a, List<ExamAttempt> mine, boolean active, Instant now) {
        return ExamRules.startProblem(a.getLifecycle(), now, a.getStartsAt(), a.getEndsAt(), cutoff(a),
                mine.size(), a.getMaxAttempts(), active, (int) links.countByAssessmentId(a.getId()));
    }

    private static Instant cutoff(Assessment a) {
        return ExamRules.entryCutoff(a.getStartsAt(), a.getEndsAt(), a.isAllowLateEntry(), a.getLateEntryMinutes());
    }

    private static String reason(String code) {
        return switch (code) {
            case "NOT_STARTED" -> "The exam has not started yet.";
            case "ENDED" -> "The exam window has closed.";
            case "NO_ATTEMPTS_LEFT" -> "You have no attempts left.";
            case "TOO_LATE" -> "The time to join this exam has passed.";
            case "NO_QUESTIONS" -> "This exam has no questions. Contact the organizer.";
            default -> "This exam is not available.";
        };
    }

    private Snapshot snapshot(Assessment a, Long linkId) {
        AssessmentQuestionLink link = links.findById(linkId)
                .filter(l -> l.getAssessmentId().equals(a.getId()) && l.getSnapshotJson() != null)
                .orElseThrow(ExamService::notFound);
        return json.readValue(link.getSnapshotJson(), Snapshot.class);
    }

    private static String requireLanguage(Snapshot q, String language) {
        if (language == null || !q.content().languages().contains(language)) {
            throw new OrganizerException(400, "BAD_LANGUAGE", "That language is not allowed for this question.");
        }
        return language;
    }

    private static List<Long> order(ExamAttempt x) {
        return Arrays.stream(x.getQuestionOrder().split(",")).filter(s -> !s.isEmpty()).map(Long::valueOf).toList();
    }

    private static List<Integer> parse(String selected) {
        return selected == null || selected.isEmpty() ? List.of() : Arrays.stream(selected.split(",")).map(Integer::valueOf).toList();
    }

    private static boolean hasContent(ExamAnswer s) {
        return (s.getSelected() != null && !s.getSelected().isEmpty()) || (s.getTextAnswer() != null && !s.getTextAnswer().isBlank());
    }

    private static OrganizerException notFound() {
        return new OrganizerException(404, "NOT_FOUND", "Not found.");
    }
}
