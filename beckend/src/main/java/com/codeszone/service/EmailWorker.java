package com.codeszone.service;

import com.codeszone.entity.*;
import com.codeszone.repository.*;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.mail.MailParseException;
import org.springframework.mail.MailPreparationException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/** Background sender for the email_jobs queue. Scheduling is enabled by OrganizerRetentionJob. */
@Slf4j
@Component
public class EmailWorker {

    private final EmailJobRepository jobs;
    private final AssessmentRepository assessments;
    private final AssessmentInvitationRepository invitations;
    private final AssessmentParticipantRepository participants;
    private final InvitationTokenRepository tokens;
    private final UserRepository users;
    private final JavaMailSender mailSender;
    private final String mailFrom;
    private final String frontendUrl;

    public EmailWorker(EmailJobRepository jobs, AssessmentRepository assessments,
                       AssessmentInvitationRepository invitations, AssessmentParticipantRepository participants,
                       InvitationTokenRepository tokens, UserRepository users, JavaMailSender mailSender,
                       @Value("${spring.mail.username}") String mailFrom,
                       @Value("${app.frontend-url}") String frontendUrl) {
        this.jobs = jobs;
        this.assessments = assessments;
        this.invitations = invitations;
        this.participants = participants;
        this.tokens = tokens;
        this.users = users;
        this.mailSender = mailSender;
        this.mailFrom = mailFrom;
        this.frontendUrl = frontendUrl;
        if (mailSender instanceof JavaMailSenderImpl impl) { // a hanging mail server must not stall the queue
            for (String key : new String[]{"mail.smtp.connectiontimeout", "mail.smtp.timeout", "mail.smtp.writetimeout"}) {
                impl.getJavaMailProperties().putIfAbsent(key, "15000");
            }
        }
    }

    @Scheduled(initialDelayString = "PT20S", fixedDelayString = "PT15S")
    public void run() {
        if (mailFrom == null || mailFrom.isBlank()) return; // jobs stay pending until mail is configured
        Instant now = Instant.now();
        // The server stopped mid-send: it is unknown whether the mail left, so do not risk a duplicate.
        for (EmailJob job : jobs.findByStatusAndClaimedAtBefore(EmailJobStatus.SENDING, now.minus(Duration.ofMinutes(10)))) {
            finish(job, EmailJobStatus.FAILED, "Interrupted while sending. Resend it if it did not arrive.");
        }
        for (EmailJob due : jobs.findTop20ByStatusAndNextAttemptAtLessThanEqualOrderByNextAttemptAt(EmailJobStatus.PENDING, now)) {
            if (jobs.claim(due.getId(), Instant.now()) == 1) {
                jobs.findById(due.getId()).ifPresent(this::process);
            }
        }
    }

    private void process(EmailJob job) {
        try {
            Assessment a = assessments.findById(job.getAssessmentId()).orElse(null);
            AssessmentInvitation i = invitations.findById(job.getInvitationId()).orElse(null);
            String skip = reasonToSkip(job, a, i, Instant.now());
            if (skip != null) {
                finish(job, EmailJobStatus.CANCELLED, skip);
                return;
            }
            String link = "";
            if (EmailTemplates.needsLink(job.getType())) {
                String token = InvitationRules.newToken();
                tokens.save(new InvitationToken(i.getId(), InvitationRules.hash(token)));
                link = frontendUrl + "/join#token=" + token; // after "#" so it stays out of web server logs
            }
            send(job.getRecipient(), EmailTemplates.render(job.getType(), data(a, job.getRecipient(), link)));
            job.setSentAt(Instant.now());
            job.setDeliveryStatus("ACCEPTED_BY_MAIL_SERVER");
            job.setAttempts(job.getAttempts() + 1);
            finish(job, EmailJobStatus.SENT, null);
            if (job.getType() == EmailTemplates.Type.INVITATION) {
                participants.markInvited(a.getId(), job.getRecipient(), job.getSentAt());
            }
        } catch (Exception e) {
            log.error("Email job {} failed", job.getId(), e);
            if (job.getStatus() == EmailJobStatus.SENT) return; // already sent; never send it twice
            job.setAttempts(job.getAttempts() + 1);
            boolean permanent = e instanceof MailParseException || e instanceof MailPreparationException;
            Duration delay = permanent ? null : InvitationRules.retryDelay(job.getAttempts());
            if (delay != null) job.setNextAttemptAt(Instant.now().plus(delay));
            finish(job, delay == null ? EmailJobStatus.FAILED : EmailJobStatus.PENDING,
                    "Could not send (" + e.getClass().getSimpleName() + ")" + (delay == null ? "" : ". Will retry."));
        }
    }

    private static String reasonToSkip(EmailJob job, Assessment a, AssessmentInvitation i, Instant now) {
        if (a == null || i == null) return "The assessment or invitation no longer exists";
        if (job.getType() == EmailTemplates.Type.CANCELLED) {
            return "CANCELLED".equals(a.getLifecycle()) ? null : "The assessment is not cancelled";
        }
        if (!"PUBLISHED".equals(a.getLifecycle())) return "The assessment is no longer published";
        if (i.getRevokedAt() != null) return "Invitation revoked";
        return switch (job.getType()) {
            case INVITATION, RESCHEDULED -> now.isBefore(a.getEndsAt()) ? null : "The exam window has closed";
            case REMINDER -> InvitationRules.reminderStillUseful(job.getDedupeKey().split(":")[0], a.getStartsAt(), now)
                    ? null : "Too late for this reminder";
            default -> null;
        };
    }

    public EmailTemplates.Data data(Assessment a, String recipient, String link) {
        String name = users.findByEmail(recipient).map(User::getName).orElse("Candidate");
        DateTimeFormatter date = DateTimeFormatter.ofPattern("EEEE, d MMMM yyyy", Locale.ENGLISH);
        DateTimeFormatter time = DateTimeFormatter.ofPattern("HH:mm");
        return new EmailTemplates.Data(name, a.getTitle(), a.getOrganization(), a.getExamDate().format(date),
                a.getStartTime().format(time), a.getEndTime().format(time), a.getTimeZone(), a.getDurationMinutes(),
                instructions(a), link, "");
    }

    private static String instructions(Assessment a) {
        StringBuilder b = new StringBuilder();
        if (a.getInstructions() != null) b.append(a.getInstructions()).append('\n');
        b.append("- Maximum attempts: ").append(a.getMaxAttempts()).append('\n');
        b.append(a.isAllowLateEntry() ? "- Late entry is allowed for " + a.getLateEntryMinutes() + " minutes after the start.\n"
                : "- Late entry is not allowed: press Start within " + ExamRules.DEFAULT_GRACE_MINUTES + " minutes of the start time.\n");
        if (a.isNegativeMarking()) b.append("- Wrong answers carry negative marks.\n");
        if (a.isRequireCamera()) b.append("- A working camera and camera permission are required.\n");
        if (a.isRequireFullScreen()) b.append("- The exam must be taken in full screen.\n");
        return b.toString().stripTrailing();
    }

    public void send(String to, EmailTemplates.Mail mail) {
        if (mail.html() != null) {
            sendHtml(to, mail);
            return;
        }
        SimpleMailMessage message = new SimpleMailMessage(); // one recipient per message: addresses stay private
        message.setFrom(mailFrom);
        message.setTo(to);
        message.setSubject(mail.subject());
        message.setText(mail.body());
        mailSender.send(message);
    }

    /** HTML email with a plain-text copy, and the banner picture attached inside the message itself. */
    private void sendHtml(String to, EmailTemplates.Mail mail) {
        byte[] banner = EmailImages.banner(mail.type());
        String html = banner != null ? mail.html()
                : mail.html().replaceAll("(?s)<!--banner-->.*?<!--/banner-->", ""); // no picture available
        try {
            var message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setFrom(mailFrom, "CodeZone");
            helper.setTo(to);
            helper.setSubject(mail.subject());
            helper.setText(mail.body(), html); // plain text first, HTML second: mail apps pick the best they can show
            if (banner != null) helper.addInline("banner", new ByteArrayResource(banner), "image/png");
            mailSender.send(message);
        } catch (jakarta.mail.MessagingException | java.io.UnsupportedEncodingException e) {
            throw new MailPreparationException("Could not build the email", e);
        }
    }

    private void finish(EmailJob job, EmailJobStatus status, String reason) {
        job.setStatus(status);
        job.setFailureReason(reason);
        jobs.save(job);
    }
}
