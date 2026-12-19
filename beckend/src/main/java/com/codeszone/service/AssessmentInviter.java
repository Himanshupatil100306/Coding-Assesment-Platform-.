package com.codeszone.service;

import com.codeszone.entity.*;
import com.codeszone.repository.AssessmentInvitationRepository;
import com.codeszone.repository.AssessmentParticipantRepository;
import com.codeszone.repository.EmailJobRepository;
import com.codeszone.repository.InvitationTokenRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;

/**
 * Creates invitations and puts emails on the database queue. It never talks to the mail server, so publishing
 * is fast, and it joins the caller's transaction, so emails are queued only if the change is committed.
 */
@Component
@RequiredArgsConstructor
@Transactional(propagation = Propagation.REQUIRED)
public class AssessmentInviter {

    private final AssessmentParticipantRepository participants;
    private final AssessmentInvitationRepository invitations;
    private final InvitationTokenRepository tokens;
    private final EmailJobRepository jobs;

    @Value("${spring.mail.username}")
    private String mailFrom;

    public boolean mailConfigured() {
        return mailFrom != null && !mailFrom.isBlank();
    }

    public void published(Assessment a) {
        Instant now = Instant.now();
        for (AssessmentParticipant p : participants.findByAssessmentIdOrderById(a.getId())) {
            AssessmentInvitation i = new AssessmentInvitation();
            i.setAssessmentId(a.getId());
            i.setEmail(p.getEmail());
            i.setExpiresAt(a.getEndsAt());
            i.setCreatedAt(now);
            i = invitations.save(i);
            queue(EmailTemplates.Type.INVITATION, "INV", i, now, "0");
            schedule(i, a, revision(a));
        }
    }

    public void rescheduled(Assessment a) {
        for (EmailJob job : jobs.findByAssessmentIdOrderById(a.getId())) {
            // a pending first invitation is kept: it is written at send time, so it carries the new schedule
            if (job.getType() != EmailTemplates.Type.INVITATION) cancel(job, "Replaced by a new schedule");
        }
        for (AssessmentInvitation i : invitations.findByAssessmentIdOrderById(a.getId())) {
            if (i.getRevokedAt() != null) continue;
            i.setExpiresAt(a.getEndsAt());
            queue(EmailTemplates.Type.RESCHEDULED, "RES", i, Instant.now(), revision(a));
            schedule(i, a, revision(a));
        }
    }

    public void cancelled(Assessment a) {
        for (EmailJob job : jobs.findByAssessmentIdOrderById(a.getId())) cancel(job, "Assessment cancelled");
        Instant now = Instant.now();
        for (AssessmentInvitation i : invitations.findByAssessmentIdOrderById(a.getId())) {
            if (i.getRevokedAt() != null) continue;
            boolean wasTold = jobs.findByInvitationIdOrderById(i.getId()).stream()
                    .anyMatch(j -> j.getStatus() == EmailJobStatus.SENT || j.getStatus() == EmailJobStatus.SENDING);
            if (wasTold) queue(EmailTemplates.Type.CANCELLED, "CAN", i, now, "0");
            i.setRevokedAt(now);
            tokens.deleteAllFor(i.getId());
        }
    }

    public void revoke(AssessmentInvitation i) {
        i.setRevokedAt(Instant.now());
        invitations.save(i);
        tokens.deleteAllFor(i.getId());
        jobs.findByInvitationIdOrderById(i.getId()).forEach(j -> cancel(j, "Invitation revoked"));
    }

    /** Sends the invitation again. Old links stop working. A revoked invitation becomes active again. */
    public void resend(Assessment a, AssessmentInvitation i) {
        boolean waiting = jobs.findByInvitationIdOrderById(i.getId()).stream().anyMatch(j ->
                j.getType() == EmailTemplates.Type.INVITATION
                        && (j.getStatus() == EmailJobStatus.PENDING || j.getStatus() == EmailJobStatus.SENDING));
        if (waiting) throw new OrganizerException(409, "ALREADY_QUEUED", "This invitation is already waiting to be sent.");
        boolean wasRevoked = i.getRevokedAt() != null;
        i.setRevokedAt(null);
        i.setExpiresAt(a.getEndsAt());
        invitations.save(i);
        tokens.deleteAllFor(i.getId());
        String key = "r" + System.currentTimeMillis();
        queue(EmailTemplates.Type.INVITATION, "INV", i, Instant.now(), key);
        if (wasRevoked) schedule(i, a, key);
    }

    private void schedule(AssessmentInvitation i, Assessment a, String version) {
        InvitationRules.reminders(a.getStartsAt(), Instant.now())
                .forEach((name, at) -> queue(EmailTemplates.Type.REMINDER, name, i, at, version));
        queue(EmailTemplates.Type.COMPLETED, "DONE", i, a.getEndsAt(), version);
    }

    private void queue(EmailTemplates.Type type, String prefix, AssessmentInvitation i, Instant at, String version) {
        String key = prefix + ":" + i.getId() + ":" + version;
        if (jobs.existsByDedupeKey(key)) return;
        EmailJob job = new EmailJob();
        job.setType(type);
        job.setAssessmentId(i.getAssessmentId());
        job.setInvitationId(i.getId());
        job.setRecipient(i.getEmail());
        job.setDedupeKey(key);
        job.setStatus(EmailJobStatus.PENDING);
        job.setNextAttemptAt(at);
        job.setCreatedAt(Instant.now());
        jobs.save(job);
    }

    private void cancel(EmailJob job, String reason) {
        if (job.getStatus() == EmailJobStatus.PENDING) {
            job.setStatus(EmailJobStatus.CANCELLED);
            job.setFailureReason(reason);
            jobs.save(job);
        }
    }

    private static String revision(Assessment a) {
        return String.valueOf(a.getScheduleRevision() == null ? 0 : a.getScheduleRevision());
    }

    /** All invitations of an assessment, for the tracking screen. */
    @Transactional(readOnly = true)
    public List<AssessmentInvitation> invitationsOf(Long assessmentId) {
        return invitations.findByAssessmentIdOrderById(assessmentId);
    }
}
