package com.codeszone.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "exam_answers",
        uniqueConstraints = @UniqueConstraint(name = "uk_attempt_question", columnNames = {"attempt_id", "link_id"}))
@Getter
@Setter
@NoArgsConstructor
public class ExamAnswer {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "attempt_id", nullable = false)
    private Long attemptId;

    @Column(name = "link_id", nullable = false)
    private Long linkId;

    /** Chosen option numbers for multiple choice, comma separated. */
    @Column(length = 100)
    private String selected;

    @Column(columnDefinition = "TEXT")
    private String textAnswer;

    @Column(length = 20)
    private String language;

    /** Client save counter: an older request that arrives late is ignored. */
    private long revision;

    private Instant savedAt;
    /** Set by "Submit answer", cleared when the answer changes again. */
    private Instant submittedAt;

    // Hidden-test evaluation of a coding answer. All nullable: added to an existing table.
    /** The revision the marks below belong to. */
    private Long gradedRevision;
    private Integer testsPassed;
    private Integer testsTotal;
    @Column(precision = 8, scale = 2)
    private BigDecimal score;
    @Column(length = 40)
    private String verdict;
    /** Failed tries because the runner was unavailable. */
    private Integer gradeFailures;
    private Instant lastGradeTry;
    /** Evaluations asked for with "Submit answer". */
    private Integer evaluations;
}
