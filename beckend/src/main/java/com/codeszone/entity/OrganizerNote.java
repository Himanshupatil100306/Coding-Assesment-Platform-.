package com.codeszone.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.Instant;

/**
 * Reviewer text. With a decision it is the reason sent to the applicant, kept as history;
 * without one it is an internal note that only admins ever see.
 */
@Entity
@Table(name = "organizer_notes", indexes = @Index(name = "ix_organizer_note_application", columnList = "application_id"))
@Getter
@NoArgsConstructor
public class OrganizerNote {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "application_id", nullable = false)
    private Long applicationId;

    @Column(nullable = false)
    private Long authorUserId;

    /** Null for internal notes. */
    @Column(length = 30)
    private String decision;

    @Column(nullable = false, length = 1000)
    private String body;

    @Column(nullable = false)
    private Instant createdAt;

    public OrganizerNote(Long applicationId, Long authorUserId, String decision, String body) {
        this.applicationId = applicationId;
        this.authorUserId = authorUserId;
        this.decision = decision;
        this.body = body;
        this.createdAt = Instant.now();
    }
}
