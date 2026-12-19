package com.codeszone.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.Instant;

/** SHA-256 of a joining-link token. Each emailed link has its own token; the token itself is never stored. */
@Entity
@Table(name = "invitation_tokens", indexes = @Index(name = "ix_token_invitation", columnList = "invitation_id"))
@Getter
@NoArgsConstructor
public class InvitationToken {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "invitation_id", nullable = false)
    private Long invitationId;

    @Column(nullable = false, unique = true, length = 64)
    private String tokenHash;

    @Column(nullable = false)
    private Instant createdAt;

    public InvitationToken(Long invitationId, String tokenHash) {
        this.invitationId = invitationId;
        this.tokenHash = tokenHash;
        this.createdAt = Instant.now();
    }
}
