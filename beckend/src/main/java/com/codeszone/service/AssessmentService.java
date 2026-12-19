package com.codeszone.service;

import com.codeszone.dto.AssessmentRequest;
import com.codeszone.entity.Assessment;
import com.codeszone.entity.AssessmentParticipant;
import com.codeszone.entity.User;
import com.codeszone.repository.AssessmentParticipantRepository;
import com.codeszone.repository.AssessmentRepository;
import com.codeszone.repository.OrganizerApplicationRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.*;

/** Every lookup is by assessment ID AND owner, so nobody can read or change another organizer's assessment. */
@Service
@RequiredArgsConstructor
public class AssessmentService {

    private static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    private final AssessmentRepository assessments;
    private final AssessmentParticipantRepository participants;
    private final OrganizerApplicationRepository applications;
    private final OrganizerService organizers;
    private final AssessmentQuestions questions;
    private final AssessmentInviter inviter;
    private final AssessmentResults results;
    private final SecureRandom random = new SecureRandom();

    @Transactional(readOnly = true)
    public Map<String, Object> overview(String email) {
        User user = organizers.requireUser(email);
        List<Map<String, Object>> cards = new ArrayList<>();
        List<Map<String, Object>> activity = new ArrayList<>();
        List<Assessment> owned = assessments.findByOwnerIdOrderByCreatedAtDesc(user.getId());
        for (Assessment a : owned) {
            Map<String, Object> card = new HashMap<>();
            card.put("id", a.getPublicId());
            card.put("title", a.getTitle());
            card.put("organization", a.getOrganization());
            card.put("examDate", a.getStartsAt());
            card.put("durationMinutes", a.getDurationMinutes());
            card.put("totalQuestions", questions.count(a.getId()));
            card.put("participants", participants.countByAssessmentId(a.getId()));
            card.put("status", status(a));
            cards.add(card);
            addActivity(activity, a, "created", a.getCreatedAt());
            addActivity(activity, a, "published", a.getPublishedAt());
            addActivity(activity, a, "cancelled", a.getCancelledAt());
        }
        activity.sort(Comparator.comparing((Map<String, Object> m) -> (Instant) m.get("date")).reversed());
        return Map.of("assessments", cards, "results", results.summaries(owned),
                "activity", activity.stream().limit(10).toList());
    }

    /** Used to show the organization on the empty form. */
    @Transactional(readOnly = true)
    public Map<String, Object> formContext(String email) {
        User user = organizers.requireUser(email);
        return Map.of("organization", organizationOf(user));
    }

    @Transactional(readOnly = true)
    public Map<String, Object> get(String email, String publicId) {
        return view(own(organizers.requireUser(email), publicId));
    }

    @Transactional
    public Map<String, Object> create(String email, AssessmentRequest request) {
        User user = approved(email);
        Assessment a = new Assessment();
        a.setOwnerId(user.getId());
        a.setPublicId(newPublicId());
        a.setLifecycle("DRAFT");
        a.setCreatedAt(Instant.now());
        return save(a, user, request);
    }

    @Transactional
    public Map<String, Object> update(String email, String publicId, AssessmentRequest request) {
        User user = approved(email);
        Assessment a = own(user, publicId);
        requireDraft(a);
        return save(a, user, request);
    }

    @Transactional
    public Assessment publish(String email, String publicId) {
        User user = approved(email);
        Assessment a = own(user, publicId);
        requireDraft(a);
        Map<String, String> errors = AssessmentRules.publishErrors(new AssessmentRules.Spec(
                a.getTitle(), a.getDescription(), a.getCategory(),
                a.getType() == null ? null : a.getType().name(),
                a.getDifficulty() == null ? null : a.getDifficulty().name(),
                a.getExamDate(), a.getStartTime(), a.getEndTime(), a.getTimeZone(),
                a.getDurationMinutes(), a.isAllowLateEntry(), a.getLateEntryMinutes(), a.getMaxAttempts(),
                a.getTotalMarks(), a.getPassingMarks(), a.isNegativeMarking(), a.getNegativeMarks(),
                (int) participants.countByAssessmentId(a.getId())), Instant.now());
        if (!errors.isEmpty()) throw new AssessmentValidationException(errors);
        questions.freeze(a);
        a.setOrganization(organizationOf(user));
        a.setLifecycle("PUBLISHED");
        a.setPublishedAt(Instant.now());
        Assessment published = assessments.saveAndFlush(a);
        inviter.published(published); // same transaction: queued only if publishing commits
        return published;
    }

    @Transactional
    public Map<String, Object> cancel(String email, String publicId) {
        Assessment a = own(approved(email), publicId);
        String status = status(a);
        if (!status.equals("SCHEDULED") && !status.equals("LIVE")) {
            throw new OrganizerException(409, "INVALID_TRANSITION", "Only scheduled or live assessments can be cancelled.");
        }
        a.setLifecycle("CANCELLED");
        a.setCancelledAt(Instant.now());
        Assessment cancelled = assessments.saveAndFlush(a);
        inviter.cancelled(cancelled);
        return view(cancelled);
    }

    /** Only the schedule of a not-yet-started assessment can change; participants are emailed again. */
    @Transactional
    public Map<String, Object> reschedule(String email, String publicId, java.time.LocalDate date,
                                          java.time.LocalTime start, java.time.LocalTime end, String zone) {
        Assessment a = own(approved(email), publicId);
        if (!status(a).equals("SCHEDULED")) {
            throw new OrganizerException(409, "INVALID_TRANSITION", "Only scheduled assessments can be rescheduled.");
        }
        if (date.equals(a.getExamDate()) && start.equals(a.getStartTime()) && end.equals(a.getEndTime()) && zone.equals(a.getTimeZone())) {
            throw new OrganizerException(400, "UNCHANGED", "The schedule is unchanged.");
        }
        Map<String, String> errors = AssessmentRules.publishErrors(new AssessmentRules.Spec(
                a.getTitle(), a.getDescription(), a.getCategory(), a.getType().name(), a.getDifficulty().name(),
                date, start, end, zone, a.getDurationMinutes(), a.isAllowLateEntry(), a.getLateEntryMinutes(),
                a.getMaxAttempts(), a.getTotalMarks(), a.getPassingMarks(), a.isNegativeMarking(), a.getNegativeMarks(),
                (int) participants.countByAssessmentId(a.getId())), Instant.now());
        if (!errors.isEmpty()) {
            throw new OrganizerException(400, "VALIDATION", String.join(". ", errors.values()) + ".");
        }
        AssessmentRules.Window window = AssessmentRules.window(date, start, end, zone);
        a.setExamDate(date);
        a.setStartTime(start);
        a.setEndTime(end);
        a.setTimeZone(zone);
        a.setStartsAt(window.start());
        a.setEndsAt(window.end());
        a.setScheduleRevision(a.getScheduleRevision() == null ? 1 : a.getScheduleRevision() + 1);
        a.setUpdatedAt(Instant.now());
        Assessment saved = assessments.saveAndFlush(a);
        inviter.rescheduled(saved);
        return view(saved);
    }

    @Transactional
    public void deleteDraft(String email, String publicId) {
        Assessment a = own(approved(email), publicId);
        requireDraft(a);
        participants.deleteAllFor(a.getId());
        questions.deleteFor(a.getId());
        assessments.delete(a);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> view(Assessment a) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", a.getPublicId());
        m.put("status", status(a));
        m.put("title", a.getTitle());
        m.put("description", a.getDescription());
        m.put("instructions", a.getInstructions());
        m.put("organization", a.getOrganization());
        m.put("category", a.getCategory());
        m.put("type", a.getType());
        m.put("difficulty", a.getDifficulty());
        m.put("examDate", a.getExamDate() == null ? null : a.getExamDate().toString());
        m.put("startTime", a.getStartTime() == null ? null : a.getStartTime().toString());
        m.put("endTime", a.getEndTime() == null ? null : a.getEndTime().toString());
        m.put("timeZone", a.getTimeZone());
        m.put("durationMinutes", a.getDurationMinutes());
        m.put("allowLateEntry", a.isAllowLateEntry());
        m.put("lateEntryMinutes", a.getLateEntryMinutes());
        m.put("maxAttempts", a.getMaxAttempts());
        m.put("totalMarks", a.getTotalMarks());
        m.put("passingMarks", a.getPassingMarks());
        m.put("negativeMarking", a.isNegativeMarking());
        m.put("negativeMarks", a.getNegativeMarks());
        m.put("randomizeQuestions", a.isRandomizeQuestions());
        m.put("allowNavigation", a.isAllowNavigation());
        m.put("autoSubmit", a.isAutoSubmit());
        m.put("requireCamera", a.isRequireCamera());
        m.put("requireFullScreen", a.isRequireFullScreen());
        m.put("participants", participants.findByAssessmentIdOrderById(a.getId()).stream().map(AssessmentParticipant::getEmail).toList());
        m.put("questionIds", questions.publicIds(a.getId()));
        return m;
    }

    private Map<String, Object> save(Assessment a, User user, AssessmentRequest r) {
        List<String> emails;
        try {
            emails = AssessmentRules.cleanEmails(r.getParticipants());
        } catch (IllegalArgumentException e) {
            throw new AssessmentValidationException(Map.of("participants", e.getMessage()));
        }
        AssessmentRules.Window window = AssessmentRules.window(r.getExamDate(), r.getStartTime(), r.getEndTime(), r.getTimeZone());
        a.setTitle(r.getTitle().trim());
        a.setDescription(trim(r.getDescription()));
        a.setInstructions(trim(r.getInstructions()));
        a.setOrganization(organizationOf(user));
        a.setCategory(trim(r.getCategory()));
        a.setType(r.getType());
        a.setDifficulty(r.getDifficulty());
        a.setExamDate(r.getExamDate());
        a.setStartTime(r.getStartTime());
        a.setEndTime(r.getEndTime());
        a.setTimeZone(trim(r.getTimeZone()));
        a.setStartsAt(window == null ? null : window.start());
        a.setEndsAt(window == null ? null : window.end());
        a.setDurationMinutes(r.getDurationMinutes());
        a.setAllowLateEntry(r.isAllowLateEntry());
        a.setLateEntryMinutes(r.isAllowLateEntry() ? r.getLateEntryMinutes() : null);
        a.setMaxAttempts(r.getMaxAttempts());
        a.setTotalMarks(r.getTotalMarks());
        a.setPassingMarks(r.getPassingMarks());
        a.setNegativeMarking(r.isNegativeMarking());
        a.setNegativeMarks(r.isNegativeMarking() ? r.getNegativeMarks() : null);
        a.setRandomizeQuestions(r.isRandomizeQuestions());
        a.setAllowNavigation(r.isAllowNavigation());
        a.setAutoSubmit(r.isAutoSubmit());
        a.setRequireCamera(r.isRequireCamera());
        a.setRequireFullScreen(r.isRequireFullScreen());
        a.setUpdatedAt(Instant.now()); // also bumps the version when only participants changed
        Assessment saved = assessments.saveAndFlush(a);
        participants.deleteAllFor(saved.getId()); // drafts have no invitations yet, so replacing is safe
        participants.saveAll(emails.stream().map(e -> new AssessmentParticipant(saved.getId(), e)).toList());
        if (r.getQuestionIds() != null) questions.replace(saved, r.getQuestionIds());
        return view(saved);
    }

    private User approved(String email) {
        organizers.requireApprovedOrganizer(email);
        return organizers.requireUser(email);
    }

    private String organizationOf(User user) {
        return applications.findByUserId(user.getId())
                .map(o -> o.getOrganizationName())
                .orElseThrow(() -> new OrganizerException(403, "ORGANIZER_NOT_APPROVED", "Only approved organizers can create assessments."));
    }

    private Assessment own(User user, String publicId) {
        return assessments.findByPublicIdAndOwnerId(publicId, user.getId())
                .orElseThrow(() -> new OrganizerException(404, "NOT_FOUND", "Assessment not found."));
    }

    private static void requireDraft(Assessment a) {
        if (!a.getLifecycle().equals("DRAFT")) {
            throw new OrganizerException(409, "NOT_A_DRAFT", "Only drafts can be changed. This assessment was already published or cancelled.");
        }
    }

    private static String status(Assessment a) {
        return AssessmentRules.status(a.getLifecycle(), a.getStartsAt(), a.getEndsAt(), Instant.now());
    }

    private static void addActivity(List<Map<String, Object>> list, Assessment a, String verb, Instant at) {
        if (at != null) {
            list.add(Map.of("id", a.getPublicId() + "-" + verb, "message", a.getTitle() + " " + verb, "date", at));
        }
    }

    private String newPublicId() {
        String id;
        do {
            StringBuilder sb = new StringBuilder("ASM-");
            for (int i = 0; i < 10; i++) sb.append(ALPHABET.charAt(random.nextInt(ALPHABET.length())));
            id = sb.toString();
        } while (assessments.existsByPublicId(id));
        return id;
    }

    private static String trim(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
