package com.codeszone.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.Instant;

/** An invited email address. It does not create a user account. */
@Entity
@Table(name = "assessment_participants",
        uniqueConstraints = @UniqueConstraint(name = "uk_assessment_participant", columnNames = {"assessment_id", "email"}))
@Getter
@NoArgsConstructor
public class AssessmentParticipant {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "assessment_id", nullable = false)
    private Long assessmentId;

    @Column(nullable = false, length = 254)
    private String email;

    /** Set only after the invitation email was handed to the mail server. */
    private Instant invitedAt;

    public AssessmentParticipant(Long assessmentId, String email) {
        this.assessmentId = assessmentId;
        this.email = email;
    }
}
