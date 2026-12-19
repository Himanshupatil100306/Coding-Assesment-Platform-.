package com.codeszone.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

/**
 * One user's registration in one competition. The unique constraint makes it impossible to join the
 * same competition twice. The score fields are kept up to date by the backend on every submission.
 */
@Entity
@Table(
        name = "competition_participants",
        uniqueConstraints = @UniqueConstraint(columnNames = {"competition_id", "user_id"}))
@Getter
@Setter
@NoArgsConstructor
public class CompetitionParticipant {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "competition_id", nullable = false)
    private Competition competition;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    private Instant joinedAt;

    /** Best score reached so far (0 - 100). */
    private int score;

    /** 1 once the problem is fully solved (score 100), otherwise 0. */
    private int problemsSolved;

    /** The moment the current best score was reached - used as the tie-breaker (earlier wins). */
    private Instant scoreAchievedAt;

    private int submissionCount;

    /** Set when this participant solves the problem: the competition is over for them only. */
    private Instant finishedAt;

    /** When this participant pressed Start: their personal time limit counts from here. Set once. */
    private Instant examStartedAt;

    // ---- registration form (filled in before joining) ----
    private String fullName;
    private String collegeName;
    private String degree;
    private String contactEmail;

    /** The username shown on the leaderboard (unique inside one competition). */
    private String username;

    // ---- exam rules: tab switching is counted; too many violations disqualify the participant ----
    // (wrapper types, so the new columns can be added to rows that already exist)
    private Integer violationCount;
    private Boolean disqualified;
    private Instant disqualifiedAt;
    private String lastViolationType;
    private Instant lastViolationAt;

    public int violations() {
        return violationCount == null ? 0 : violationCount;
    }

    public boolean isFinished() {
        return finishedAt != null;
    }

    public boolean isDisqualified() {
        return Boolean.TRUE.equals(disqualified);
    }

    @PrePersist
    protected void onCreate() {
        if (this.joinedAt == null) this.joinedAt = Instant.now();
    }
}
