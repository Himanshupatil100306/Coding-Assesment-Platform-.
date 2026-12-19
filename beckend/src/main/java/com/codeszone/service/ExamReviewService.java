package com.codeszone.service;

import com.codeszone.entity.*;
import com.codeszone.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

/** What the organizer who owns an assessment can see about attempts: events, coding marks and their review. */
@Service
@RequiredArgsConstructor
public class ExamReviewService {

    private static final List<String> DECISIONS = List.of("NO_CONCERN", "FOLLOW_UP", "CONCERN_CONFIRMED");

    private final AssessmentRepository assessments;
    private final AssessmentInvitationRepository invitations;
    private final AssessmentQuestionLinkRepository links;
    private final ExamAttemptRepository attempts;
    private final ExamAnswerRepository answers;
    private final ExamEventRepository events;
    private final OrganizerService organizers;
    private final JsonMapper json;

    @Transactional(readOnly = true)
    public Map<String, Object> overview(String email, String publicId) {
        Assessment a = own(email, publicId);
        int threshold = threshold(a);
        List<Map<String, Object>> rows = new ArrayList<>();
        for (AssessmentInvitation i : invitations.findByAssessmentIdOrderById(a.getId())) {
            for (ExamAttempt x : attempts.findByInvitationIdOrderByAttemptNo(i.getId())) {
                rows.add(row(x, i, threshold, events.findByAttemptIdOrderById(x.getId())));
            }
        }
        return Map.of("showEventWarnings", !Boolean.FALSE.equals(a.getShowEventWarnings()),
                "reviewThreshold", threshold, "attempts", rows);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> detail(String email, String publicId, Long attemptId) {
        Assessment a = own(email, publicId);
        ExamAttempt x = attempt(a, attemptId);
        List<ExamEvent> found = events.findByAttemptIdOrderById(x.getId());
        Map<String, Object> m = row(x, invitations.findById(x.getInvitationId()).orElseThrow(), threshold(a), found);
        m.put("events", found.stream().map(e -> {
            Map<String, Object> v = new LinkedHashMap<>();
            v.put("type", e.getType());
            v.put("at", e.getOccurredAt());
            v.put("durationSeconds", e.getDurationSeconds());
            return v;
        }).toList());
        List<Map<String, Object>> coding = new ArrayList<>();
        for (ExamAnswer s : answers.findByAttemptId(x.getId())) {
            if (s.getLanguage() == null) continue;
            ExamService.Snapshot q = links.findById(s.getLinkId())
                    .map(l -> json.readValue(l.getSnapshotJson(), ExamService.Snapshot.class)).orElse(null);
            boolean current = s.getGradedRevision() != null && s.getGradedRevision() == s.getRevision();
            Map<String, Object> v = new LinkedHashMap<>();
            v.put("title", q == null ? "" : q.title());
            v.put("marks", q == null ? null : q.marks());
            v.put("language", s.getLanguage());
            v.put("code", s.getTextAnswer());
            v.put("evaluated", current);
            v.put("verdict", current ? s.getVerdict() : null);
            v.put("passed", current ? s.getTestsPassed() : null);
            v.put("total", current ? s.getTestsTotal() : null);
            v.put("score", current ? s.getScore() : null);
            coding.add(v);
        }
        m.put("coding", coding);
        return m;
    }

    @Transactional
    public void review(String email, String publicId, Long attemptId, String decision, String note) {
        Assessment a = own(email, publicId);
        if (!DECISIONS.contains(decision)) throw new OrganizerException(400, "BAD_DECISION", "Choose a review result.");
        ExamAttempt x = attempt(a, attemptId);
        if ("IN_PROGRESS".equals(x.getStatus())) {
            throw new OrganizerException(409, "IN_PROGRESS", "Review the attempt after it has been submitted.");
        }
        x.setReviewDecision(decision);
        x.setReviewNote(note == null || note.isBlank() ? null : note.trim());
        x.setReviewedBy(organizers.requireUser(email).getId());
        x.setReviewedAt(Instant.now());
    }

    @Transactional
    public void settings(String email, String publicId, boolean showWarnings, int threshold) {
        Assessment a = own(email, publicId);
        a.setShowEventWarnings(showWarnings);
        a.setReviewThreshold(threshold);
    }

    private Map<String, Object> row(ExamAttempt x, AssessmentInvitation i, int threshold, List<ExamEvent> found) {
        Map<String, Long> counts = found.stream().collect(Collectors.groupingBy(ExamEvent::getType, TreeMap::new, Collectors.counting()));
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", x.getId());
        m.put("email", i.getEmail());
        m.put("attemptNo", x.getAttemptNo());
        m.put("status", x.getStatus());
        m.put("submitType", x.getSubmitType());
        m.put("startedAt", x.getStartedAt());
        m.put("submittedAt", x.getSubmittedAt());
        m.put("eventCounts", counts);
        m.put("needsReview", ExamScoring.needsReview(counts, threshold));
        m.put("reviewDecision", x.getReviewDecision());
        m.put("reviewNote", x.getReviewNote());
        return m;
    }

    private static int threshold(Assessment a) {
        return a.getReviewThreshold() == null ? ExamScoring.DEFAULT_FLAG_THRESHOLD : a.getReviewThreshold();
    }

    private Assessment own(String email, String publicId) {
        return assessments.findByPublicIdAndOwnerId(publicId, organizers.requireUser(email).getId())
                .orElseThrow(() -> new OrganizerException(404, "NOT_FOUND", "Assessment not found."));
    }

    private ExamAttempt attempt(Assessment a, Long id) {
        return attempts.findById(id).filter(x -> x.getAssessmentId().equals(a.getId()))
                .orElseThrow(() -> new OrganizerException(404, "NOT_FOUND", "Attempt not found."));
    }
}
