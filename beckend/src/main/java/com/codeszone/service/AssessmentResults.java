package com.codeszone.service;

import com.codeszone.entity.*;
import com.codeszone.repository.*;
import com.codeszone.service.ExamService.Snapshot;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Marks and results of submitted attempts, for the organizer who owns the assessment.
 * MCQ and "predict the output" answers are marked here; coding answers use the marks the hidden-test grader stored.
 * Nothing in the response reveals correct answers, hidden test data or other organizers' assessments.
 */
@Service
@RequiredArgsConstructor
public class AssessmentResults {

    private final AssessmentRepository assessments;
    private final AssessmentInvitationRepository invitations;
    private final AssessmentQuestionLinkRepository links;
    private final ExamAttemptRepository attempts;
    private final ExamAnswerRepository answers;
    private final UserRepository users;
    private final OrganizerService organizers;
    private final JsonMapper json;

    /** Marks of one attempt. {@code pending} is true while a coding answer still waits for its hidden-test marks. */
    private record Score(BigDecimal marks, boolean pending, int correct, int wrong, int skipped, int manual) {
    }

    /** One row per assessment that has at least one submitted attempt, for the overview and results list. */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> summaries(List<Assessment> owned) {
        List<Map<String, Object>> rows = new ArrayList<>();
        for (Assessment a : owned) {
            if ("DRAFT".equals(a.getLifecycle())) continue;
            List<ExamAttempt> submitted = attempts.findByAssessmentIdAndStatus(a.getId(), "SUBMITTED");
            if (submitted.isEmpty()) continue;
            Map<Long, Snapshot> snaps = snapshots(a);
            BigDecimal total = total(a, snaps);
            Map<Long, BigDecimal> best = new HashMap<>();
            Instant latest = null;
            for (ExamAttempt x : submitted) {
                best.merge(x.getInvitationId(), score(a, x, snaps).marks(), BigDecimal::max);
                if (x.getSubmittedAt() != null && (latest == null || x.getSubmittedAt().isAfter(latest))) latest = x.getSubmittedAt();
            }
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", a.getPublicId());
            m.put("title", a.getTitle());
            m.put("participants", best.size());
            m.put("averageScore", average(best.values(), total));
            m.put("date", latest);
            rows.add(m);
        }
        rows.sort(Comparator.comparing((Map<String, Object> r) -> (Instant) r.get("date"),
                Comparator.nullsLast(Comparator.naturalOrder())).reversed());
        return rows;
    }

    /** Every submitted attempt of one assessment with its marks. */
    @Transactional(readOnly = true)
    public Map<String, Object> results(String email, String publicId) {
        Assessment a = assessments.findByPublicIdAndOwnerId(publicId, organizers.requireUser(email).getId())
                .orElseThrow(() -> new OrganizerException(404, "NOT_FOUND", "Assessment not found."));
        Map<Long, Snapshot> snaps = snapshots(a);
        BigDecimal total = total(a, snaps);
        List<AssessmentInvitation> invited = invitations.findByAssessmentIdOrderById(a.getId());
        Map<Long, String> emails = invited.stream().collect(Collectors.toMap(AssessmentInvitation::getId, AssessmentInvitation::getEmail));

        List<Map<String, Object>> rows = new ArrayList<>();
        Map<Long, BigDecimal> best = new HashMap<>();
        boolean anyPending = false;
        for (ExamAttempt x : attempts.findByAssessmentIdAndStatus(a.getId(), "SUBMITTED")) {
            Score s = score(a, x, snaps);
            anyPending |= s.pending();
            best.merge(x.getInvitationId(), s.marks(), BigDecimal::max);
            String mail = emails.getOrDefault(x.getInvitationId(), "");
            String name = users.findById(x.getUserId()).map(User::getName).filter(n -> n != null && !n.isBlank()).orElse(mail);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("attemptId", x.getId());
            m.put("name", name);
            m.put("email", mail);
            m.put("attemptNo", x.getAttemptNo());
            m.put("submittedAt", x.getSubmittedAt());
            m.put("submitType", x.getSubmitType());
            m.put("score", s.marks());
            m.put("totalMarks", total);
            m.put("percent", percent(s.marks(), total));
            m.put("passed", s.pending() || a.getPassingMarks() == null ? null : s.marks().compareTo(BigDecimal.valueOf(a.getPassingMarks())) >= 0);
            m.put("gradingPending", s.pending());
            m.put("correct", s.correct());
            m.put("wrong", s.wrong());
            m.put("skipped", s.skipped());
            m.put("manualQuestions", s.manual());
            rows.add(m);
        }
        rows.sort(Comparator.comparing((Map<String, Object> r) -> (BigDecimal) r.get("score")).reversed());

        long passed = best.values().stream()
                .filter(v -> a.getPassingMarks() != null && v.compareTo(BigDecimal.valueOf(a.getPassingMarks())) >= 0).count();
        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("invited", invited.size());
        summary.put("submitted", best.size());
        summary.put("average", average(best.values(), total));
        summary.put("highest", best.values().stream().max(Comparator.naturalOrder()).orElse(null));
        summary.put("passRate", best.isEmpty() || a.getPassingMarks() == null ? null
                : BigDecimal.valueOf(passed * 100.0 / best.size()).setScale(1, RoundingMode.HALF_UP));
        summary.put("gradingPending", anyPending);

        Map<String, Object> info = new LinkedHashMap<>();
        info.put("id", a.getPublicId());
        info.put("title", a.getTitle());
        info.put("totalMarks", total);
        info.put("passingMarks", a.getPassingMarks());
        return Map.of("assessment", info, "summary", summary, "candidates", rows);
    }

    // ----- marking -----

    private Score score(Assessment a, ExamAttempt x, Map<Long, Snapshot> snaps) {
        Map<Long, ExamAnswer> byLink = answers.findByAttemptId(x.getId()).stream()
                .collect(Collectors.toMap(ExamAnswer::getLinkId, s -> s, (p, q) -> p));
        BigDecimal sum = BigDecimal.ZERO;
        boolean pending = false;
        int correct = 0, wrong = 0, skipped = 0, manual = 0;
        for (Map.Entry<Long, Snapshot> e : snaps.entrySet()) {
            Snapshot q = e.getValue();
            ExamAnswer s = byLink.get(e.getKey());
            switch (q.type()) {
                case "MCQ" -> {
                    Set<Integer> picked = picked(s);
                    if (picked.isEmpty()) {
                        skipped++;
                        break;
                    }
                    if (picked.equals(rightOptions(q))) {
                        sum = sum.add(BigDecimal.valueOf(q.marks()));
                        correct++;
                    } else {
                        wrong++;
                        if (a.isNegativeMarking()) sum = sum.subtract(negative(a, q));
                    }
                }
                case "CODING" -> {
                    if (s == null || s.getLanguage() == null || s.getTextAnswer() == null || s.getTextAnswer().isBlank()) {
                        skipped++;
                    } else if (s.getGradedRevision() == null || s.getGradedRevision() != s.getRevision()) {
                        pending = true; // the grader runs every few seconds after submission
                    } else if (s.getScore() != null) {
                        sum = sum.add(s.getScore());
                        if (s.getTestsTotal() != null && s.getTestsPassed() != null && s.getTestsPassed() >= s.getTestsTotal()) correct++;
                        else wrong++;
                    }
                }
                case "OUTPUT" -> {
                    String given = normal(s == null ? null : s.getTextAnswer());
                    if (given.isEmpty()) skipped++;
                    else if (given.equals(normal(q.content().expectedOutput()))) {
                        sum = sum.add(BigDecimal.valueOf(q.marks()));
                        correct++;
                    } else {
                        wrong++;
                        if (a.isNegativeMarking()) sum = sum.subtract(negative(a, q));
                    }
                }
                default -> manual++; // SQL and subjective answers need a person; they add no marks here
            }
        }
        return new Score(sum.max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP), pending, correct, wrong, skipped, manual);
    }

    private static BigDecimal negative(Assessment a, Snapshot q) {
        if (q.negativeMarks() != null) return q.negativeMarks();
        return a.getNegativeMarks() == null ? BigDecimal.ZERO : a.getNegativeMarks();
    }

    private static Set<Integer> rightOptions(Snapshot q) {
        Set<Integer> right = new HashSet<>();
        List<QuestionRules.Option> options = q.content().options();
        for (int i = 0; i < options.size(); i++) if (options.get(i).correct()) right.add(i);
        return right;
    }

    private static Set<Integer> picked(ExamAnswer s) {
        if (s == null || s.getSelected() == null || s.getSelected().isEmpty()) return Set.of();
        return Arrays.stream(s.getSelected().split(",")).map(String::trim).filter(v -> !v.isEmpty())
                .map(Integer::valueOf).collect(Collectors.toSet());
    }

    private static String normal(String text) {
        return text == null ? "" : text.replace("\r\n", "\n").strip();
    }

    // ----- helpers -----

    /** The frozen questions of a published assessment, keyed by link ID in exam order. */
    private Map<Long, Snapshot> snapshots(Assessment a) {
        Map<Long, Snapshot> map = new LinkedHashMap<>();
        for (AssessmentQuestionLink l : links.findByAssessmentIdOrderByPosition(a.getId())) {
            if (l.getSnapshotJson() != null) map.put(l.getId(), json.readValue(l.getSnapshotJson(), Snapshot.class));
        }
        return map;
    }

    private static BigDecimal total(Assessment a, Map<Long, Snapshot> snaps) {
        if (a.getTotalMarks() != null && a.getTotalMarks() > 0) return BigDecimal.valueOf(a.getTotalMarks());
        return BigDecimal.valueOf(snaps.values().stream().mapToInt(Snapshot::marks).sum());
    }

    private static BigDecimal percent(BigDecimal marks, BigDecimal total) {
        if (total.signum() <= 0) return BigDecimal.ZERO.setScale(1);
        return marks.multiply(BigDecimal.valueOf(100)).divide(total, 1, RoundingMode.HALF_UP);
    }

    /** Average of each candidate's best marks, as a percentage of the total. */
    private static BigDecimal average(Collection<BigDecimal> bestMarks, BigDecimal total) {
        if (bestMarks.isEmpty() || total.signum() <= 0) return BigDecimal.ZERO.setScale(1);
        BigDecimal sum = bestMarks.stream().reduce(BigDecimal.ZERO, BigDecimal::add);
        return percent(sum.divide(BigDecimal.valueOf(bestMarks.size()), 4, RoundingMode.HALF_UP), total);
    }
}
