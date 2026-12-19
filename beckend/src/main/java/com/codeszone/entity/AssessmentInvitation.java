package com.codeszone.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

/** One candidate's invitation to one assessment. */
@Entity
@Table(name = "assessment_invitations",
        uniqueConstraints = @UniqueConstraint(name = "uk_invitation_candidate", columnNames = {"assessment_id", "email"}))
@Getter
@Setter
@NoArgsConstructor
public class AssessmentInvitation {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "assessment_id", nullable = false)
    private Long assessmentId;

    @Column(nullable = false, length = 254)
    private String email;

    @Column(nullable = false)
    private Instant expiresAt;
    private Instant revokedAt;
    private Instant acceptedAt;
    /** Set on first acceptance; afterwards only this account can use the invitation. */
    private Long acceptedUserId;

    @Column(nullable = false)
    private Instant createdAt;

    @Version
    private long version;
}
