package com.codeszone.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** A bank question used in an assessment. */
@Entity
@Table(name = "assessment_question_links",
        uniqueConstraints = @UniqueConstraint(name = "uk_assessment_question", columnNames = {"assessment_id", "question_id"}),
        indexes = @Index(name = "ix_question_link_question", columnList = "question_id"))
@Getter
@NoArgsConstructor
public class AssessmentQuestionLink {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "assessment_id", nullable = false)
    private Long assessmentId;

    @Column(name = "question_id", nullable = false)
    private Long questionId;

    @Column(nullable = false)
    private int position;

    /** Frozen copy taken at publish time, so later edits or deletion in the bank do not change the exam. */
    @Setter
    @Column(columnDefinition = "TEXT")
    private String snapshotJson;

    public AssessmentQuestionLink(Long assessmentId, Long questionId, int position) {
        this.assessmentId = assessmentId;
        this.questionId = questionId;
        this.position = position;
    }
}
