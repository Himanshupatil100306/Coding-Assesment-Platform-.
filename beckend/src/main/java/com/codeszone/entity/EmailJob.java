package com.codeszone.entity;

import com.codeszone.service.EmailTemplates;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

/** A queued email and its delivery record. The unique dedupe key stops the same email being queued twice. */
@Entity
@Table(name = "email_jobs", indexes = {
        @Index(name = "ix_email_job_due", columnList = "status, next_attempt_at"),
        @Index(name = "ix_email_job_assessment", columnList = "assessment_id")})
@Getter
@Setter
@NoArgsConstructor
public class EmailJob {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private EmailTemplates.Type type;

    @Column(name = "assessment_id", nullable = false)
    private Long assessmentId;

    @Column(nullable = false)
    private Long invitationId;

    @Column(nullable = false, length = 254)
    private String recipient;

    @Column(nullable = false, unique = true, length = 120)
    private String dedupeKey;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private EmailJobStatus status;

    private int attempts;

    @Column(name = "next_attempt_at", nullable = false)
    private Instant nextAttemptAt;
    private Instant claimedAt;
    private Instant sentAt;
    /** SMTP only confirms that the mail server accepted the message, not that it reached the inbox. */
    @Column(length = 30)
    private String deliveryStatus;
    @Column(length = 300)
    private String failureReason;

    @Column(nullable = false)
    private Instant createdAt;
}
