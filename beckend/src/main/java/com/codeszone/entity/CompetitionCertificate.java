package com.codeszone.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

/**
 * A pass certificate. The certificate itself is only a record here; its unique, unguessable code is printed
 * as a QR code on the certificate. Scanning it opens the public verification page, which looks the code up
 * in this table - a certificate that is not in this table cannot be verified, so a forged one is detected.
 * The holder's details are copied at issue time, so later edits never change an issued certificate.
 */
@Entity
@Table(
        name = "competition_certificates",
        uniqueConstraints = {
                @UniqueConstraint(columnNames = "code"),
                @UniqueConstraint(columnNames = {"competition_id", "user_id"})
        })
@Getter
@Setter
@NoArgsConstructor
public class CompetitionCertificate {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 40)
    private String code;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "competition_id", nullable = false)
    private Competition competition;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(nullable = false)
    private String holderName;

    private String collegeName;

    private String degree;

    private String username;

    @Column(nullable = false)
    private String competitionName;

    private int score;

    private int passScore;

    private int finalRank; // not called "rank": that is a reserved word in some SQL databases

    private int participantCount;

    private Instant competitionDate;

    private int durationMinutes;

    @Column(nullable = false)
    private Instant issuedAt;
}
