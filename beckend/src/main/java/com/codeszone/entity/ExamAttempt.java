package com.codeszone.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

/** One sitting of an exam. The unique key stops two simultaneous starts creating two attempts. */
@Entity
@Table(name = "exam_attempts",
        uniqueConstraints = @UniqueConstraint(name = "uk_attempt_number", columnNames = {"invitation_id", "attempt_no"}),
        indexes = @Index(name = "ix_attempt_deadline", columnList = "status, deadline"))
@Getter
@Setter
@NoArgsConstructor
public class ExamAttempt {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long assessmentId;

    @Column(name = "invitation_id", nullable = false)
    private Long invitationId;

    @Column(nullable = false)
    private Long userId;

    @Column(name = "attempt_no", nullable = false)
    private int attemptNo;

    /** IN_PROGRESS or SUBMITTED. */
    @Column(nullable = false, length = 20)
    private String status;

    /** MANUAL, AUTO or TIME_EXPIRED once submitted. */
    @Column(length = 20)
    private String submitType;

    @Column(nullable = false)
    private Instant startedAt;
    @Column(nullable = false)
    private Instant deadline;
    private Instant submittedAt;
    @Column(nullable = false)
    private Instant rulesAcceptedAt;

    private boolean autoSubmit;

    /** Question link IDs in the order this candidate sees them. */
    @Column(columnDefinition = "TEXT", nullable = false)
    private String questionOrder;

    /** Used when going back is not allowed. */
    private int currentIndex;

    private int violations;
    private Instant lastRunAt;

    // Human review of the recorded events.
    @Column(length = 30)
    private String reviewDecision;
    @Column(length = 1000)
    private String reviewNote;
    private Long reviewedBy;
    private Instant reviewedAt;

    @Version
    private long version;
}
