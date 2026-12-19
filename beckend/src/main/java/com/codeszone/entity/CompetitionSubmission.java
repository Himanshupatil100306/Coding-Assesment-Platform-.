package com.codeszone.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

/** A code submission made inside a competition (kept separate from the normal practice submissions). */
@Entity
@Table(name = "competition_submissions")
@Getter
@Setter
@NoArgsConstructor
public class CompetitionSubmission {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "competition_id", nullable = false)
    private Competition competition;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "problem_id", nullable = false)
    private Problem problem;

    @Column(nullable = false)
    private String language;

    @Column(columnDefinition = "TEXT", nullable = false)
    private String code;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private SubmissionStatus status;

    private int passedCount;

    private int totalCount;

    /** Points this submission earned (0 - 100): the share of test cases it passed. */
    private int score;

    private Long executionTimeMs;

    @Column(nullable = false)
    private Instant submittedAt;
}
