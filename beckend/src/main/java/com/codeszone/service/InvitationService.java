package com.codeszone.service;

import com.codeszone.entity.*;
import com.codeszone.repository.*;
import com.codeszone.security.JwtService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/** Invitation tracking for organizers, and joining links for candidates. */
@Slf4j
@Service
@RequiredArgsConstructor
public class InvitationService {

    private final AssessmentRepository assessments;
    private final AssessmentInvitationRepository invitations;
    private final InvitationTokenRepository tokens;
    private final EmailJobRepository jobs;
    private final OrganizerService organizers;
    private final AssessmentInviter inviter;
    private final EmailWorker worker;
    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final JwtService jwt;
    private final Map<Long, Instant> lastTest = new ConcurrentHashMap<>();

    // ----- organizer -----

    @Transactional(readOnly = true)
    public Map<String, Object> tracking(String email, String publicId) {
        Assessment a = own(organizers.requireUser(email), publicId);
        Map<Long, List<EmailJob>> byInvitation = new HashMap<>();
        jobs.findByAssessmentIdOrderById(a.getId())
                .forEach(j -> byInvitation.computeIfAbsent(j.getInvitationId(), k -> new ArrayList<>()).add(j));
        List<Map<String, Object>> rows = new ArrayList<>();
        for (AssessmentInvitation i : invitations.findByAssessmentIdOrderById(a.getId())) {
            List<EmailJob> own = byInvitation.getOrDefault(i.getId(), List.of());
            EmailJob invite = own.stream().filter(j -> j.getType() == EmailTemplates.Type.INVITATION)
                    .reduce((first, second) -> second).orElse(null);
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", i.getId());
            row.put("email", i.getEmail());
            row.put("assessmentId", a.getPublicId());
            row.put("status", i.getRevokedAt() != null ? "REVOKED" : i.getAcceptedAt() != null ? "ACCEPTED"
                    : invite == null ? "PENDING" : invite.getStatus().name());
            row.put("sentAt", invite == null ? null : invite.getSentAt());
            row.put("expiresAt", i.getExpiresAt());
            row.put("emails", own.stream().map(InvitationService::jobView).toList());
            rows.add(row);
        }
        return Map.of("invitations", rows, "mailConfigured", inviter.mailConfigured());
    }

    @Transactional
    public void resend(String email, String publicId, Long invitationId) {
        Assessment a = own(approved(email), publicId);
        if (!"PUBLISHED".equals(a.getLifecycle()) || !Instant.now().isBefore(a.getEndsAt())) {
            throw new OrganizerException(409, "NOT_ACTIVE", "Invitations can only be sent for scheduled or live assessments.");
        }
        inviter.resend(a, find(a, invitationId));
    }

    @Transactional
    public void revoke(String email, String publicId, Long invitationId) {
        inviter.revoke(find(own(approved(email), publicId), invitationId));
    }

    /** Sends a sample invitation to the organizer's own address right away, to check the mail settings. */
    public Map<String, Object> sendTest(String email) {
        User user = approved(email);
        if (!inviter.mailConfigured()) {
            throw new OrganizerException(409, "MAIL_NOT_CONFIGURED", "Email is not configured on the server.");
        }
        Instant now = Instant.now();
        Instant before = lastTest.put(user.getId(), now);
        if (before != null && Duration.between(before, now).toSeconds() < 60) {
            throw new OrganizerException(429, "TOO_SOON", "Wait a minute before sending another test.");
        }
        EmailTemplates.Data sample = new EmailTemplates.Data(user.getName(), "TEST: Sample assessment", "CodeZone test",
                LocalDate.now().plusDays(1).toString(), LocalTime.of(10, 0).toString(), LocalTime.of(11, 0).toString(),
                "Asia/Kolkata", 60, "This is only a test of the email settings.", "(test email: no real link)", "");
        try {
            worker.send(user.getEmail(), EmailTemplates.render(EmailTemplates.Type.INVITATION, sample));
        } catch (Exception e) {
            log.error("Test email failed", e);
            throw new OrganizerException(502, "SEND_FAILED",
                    "The mail server did not accept the message (" + e.getClass().getSimpleName() + "). Check the server log.");
        }
        return Map.of("sentTo", user.getEmail());
    }

    // ----- candidate -----

    @Transactional(readOnly = true)
    public Map<String, Object> lookup(String email, String token) {
        User user = organizers.requireUser(email);
        AssessmentInvitation i = byToken(token);
        check(i, user);
        return candidateView(i);
    }

    /** Binds the invitation to this account. Repeating it is harmless; no other account can use it afterwards. */
    @Transactional
    public Map<String, Object> accept(String email, String token) {
        User user = organizers.requireUser(email);
        AssessmentInvitation i = byToken(token);
        check(i, user);
        if (i.getAcceptedAt() == null) {
            i.setAcceptedAt(Instant.now());
            i.setAcceptedUserId(user.getId());
            invitations.saveAndFlush(i); // @Version rejects a simultaneous second acceptance
        }
        return candidateView(i);
    }

    /**
     * Joining straight from the emailed link, with no login. The link is secret and was sent only to the invited
     * address, so holding it proves the candidate owns that address. A quiet candidate account is created on first
     * use (nobody sees or needs it), and the returned token works for the exam endpoints only.
     */
    public Map<String, Object> join(String token) {
        AssessmentInvitation i = byToken(token);
        if (i.getRevokedAt() != null) throw new OrganizerException(410, "REVOKED", "This invitation has been withdrawn.");
        if (!Instant.now().isBefore(i.getExpiresAt())) throw new OrganizerException(410, "EXPIRED", "This invitation has expired.");

        User user = users.findByEmail(i.getEmail()).orElse(null);
        if (user == null) {
            int at = i.getEmail().indexOf('@');
            String name = i.getEmail().substring(0, at > 0 ? Math.min(at, 100) : Math.min(i.getEmail().length(), 100));
            try {
                user = users.saveAndFlush(User.builder()
                        .name(name)
                        .email(i.getEmail())
                        // 64 random characters (BCrypt allows 72 bytes): nobody can log in with it
                        .password(encoder.encode(UUID.randomUUID().toString().replace("-", "")
                                + UUID.randomUUID().toString().replace("-", "")))
                        .role(Role.USER)
                        .active(true)
                        .build());
            } catch (DataIntegrityViolationException e) { // two first visits at the same moment
                user = users.findByEmail(i.getEmail()).orElseThrow(InvitationService::badLink);
            }
        }
        if (!user.isActive()) throw new OrganizerException(403, "ACCOUNT_BLOCKED", "This account is blocked.");
        if (user.getRole() == Role.ADMIN) {
            throw new OrganizerException(403, "ADMIN_ACCOUNT", "Admin accounts must log in to take an exam.");
        }
        check(i, user);
        if (i.getAcceptedAt() == null) {
            i.setAcceptedAt(Instant.now());
            i.setAcceptedUserId(user.getId());
            invitations.saveAndFlush(i);
        }
        Assessment a = assessments.findById(i.getAssessmentId()).orElseThrow(InvitationService::badLink);
        // lives until three hours after the exam window closes, never more than two days
        long millis = Math.min(Duration.ofHours(48).toMillis(),
                Math.max(Duration.ofHours(3).toMillis(), Duration.between(Instant.now(), a.getEndsAt()).toMillis() + Duration.ofHours(3).toMillis()));
        return Map.of("examToken", jwt.generateExamToken(user.getEmail(), millis), "email", user.getEmail(), "name", user.getName());
    }

    private AssessmentInvitation byToken(String token) {
        if (!InvitationRules.looksLikeToken(token)) throw badLink();
        return tokens.findByTokenHash(InvitationRules.hash(token))
                .flatMap(t -> invitations.findById(t.getInvitationId()))
                .orElseThrow(InvitationService::badLink);
    }

    private static void check(AssessmentInvitation i, User user) {
        switch (InvitationRules.access(i.getRevokedAt(), i.getExpiresAt(), Instant.now(), i.getEmail(),
                user.getEmail(), i.getAcceptedUserId(), user.getId())) {
            case WRONG_ACCOUNT -> throw new OrganizerException(403, "WRONG_ACCOUNT", "Log in with the email address that received this invitation.");
            case REVOKED -> throw new OrganizerException(410, "REVOKED", "This invitation has been withdrawn.");
            case EXPIRED -> throw new OrganizerException(410, "EXPIRED", "This invitation has expired.");
            case USED_BY_OTHER -> throw new OrganizerException(409, "ALREADY_USED", "This invitation was already used by another account.");
            case OK -> { }
        }
    }

    /** Only schedule details: never questions, answers or other participants. */
    private Map<String, Object> candidateView(AssessmentInvitation i) {
        Assessment a = assessments.findById(i.getAssessmentId()).orElseThrow(InvitationService::badLink);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("title", a.getTitle());
        m.put("organization", a.getOrganization());
        m.put("startsAt", a.getStartsAt());
        m.put("endsAt", a.getEndsAt());
        m.put("timeZone", a.getTimeZone());
        m.put("durationMinutes", a.getDurationMinutes());
        m.put("instructions", a.getInstructions());
        m.put("accepted", i.getAcceptedAt() != null);
        return m;
    }

    private static Map<String, Object> jobView(EmailJob j) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", j.getId());
        m.put("type", j.getType());
        m.put("status", j.getStatus());
        m.put("scheduledFor", j.getNextAttemptAt());
        m.put("sentAt", j.getSentAt());
        m.put("deliveryStatus", j.getDeliveryStatus());
        m.put("failureReason", j.getFailureReason());
        m.put("attempts", j.getAttempts());
        return m;
    }

    private User approved(String email) {
        organizers.requireApprovedOrganizer(email);
        return organizers.requireUser(email);
    }

    private Assessment own(User user, String publicId) {
        return assessments.findByPublicIdAndOwnerId(publicId, user.getId())
                .orElseThrow(() -> new OrganizerException(404, "NOT_FOUND", "Assessment not found."));
    }

    private AssessmentInvitation find(Assessment a, Long id) {
        return invitations.findByIdAndAssessmentId(id, a.getId())
                .orElseThrow(() -> new OrganizerException(404, "NOT_FOUND", "Invitation not found."));
    }

    private static OrganizerException badLink() {
        return new OrganizerException(404, "INVALID_LINK", "This invitation link is not valid.");
    }
}
