package com.codeszone.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.Instant;

/** Append-only history. Holds ids and action names only, no personal data. */
@Entity
@Table(name = "organizer_audit_logs", indexes = @Index(name = "ix_organizer_audit_application", columnList = "application_id"))
@Getter
@NoArgsConstructor
public class OrganizerAuditLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "application_id")
    private Long applicationId;

    /** Null for automatic actions such as retention clean-up. */
    private Long actorUserId;

    @Column(nullable = false, length = 40)
    private String action;

    @Column(length = 200)
    private String detail;

    @Column(nullable = false)
    private Instant createdAt;

    public OrganizerAuditLog(Long applicationId, Long actorUserId, String action, String detail) {
        this.applicationId = applicationId;
        this.actorUserId = actorUserId;
        this.action = action;
        this.detail = detail;
        this.createdAt = Instant.now();
    }
}
