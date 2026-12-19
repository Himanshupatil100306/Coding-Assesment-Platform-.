package com.codeszone.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** A milestone certificate for solving practice problems. One per user and milestone. */
@Entity
@Table(name = "practice_certificates",
        uniqueConstraints = @UniqueConstraint(columnNames = {"user_id", "code"}))
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class PracticeCertificate {

    /** Random id printed on the certificate and used to verify it. */
    @Id
    @Column(length = 36)
    private String id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(nullable = false, length = 40)
    private String code;

    @Column(nullable = false)
    private String title;

    @Column(nullable = false)
    private int problemsAtIssue;

    @Column(nullable = false)
    private LocalDateTime issuedAt;

    /** Set by an admin. Nullable so the column can be added to existing rows. */
    private Boolean revoked;
}
