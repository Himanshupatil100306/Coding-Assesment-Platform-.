package com.codeszone.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

/** One organizer application per user (enforced by the unique key). A resubmission updates the same row. */
@Entity
@Table(name = "organizer_applications", uniqueConstraints = @UniqueConstraint(name = "uk_organizer_application_user", columnNames = "user_id"))
@Getter
@Setter
@NoArgsConstructor
public class OrganizerApplication {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(nullable = false, length = 100)
    private String fullName;
    @Column(nullable = false)
    private String email;
    @Column(nullable = false, length = 20)
    private String mobile;
    @Column(nullable = false, length = 100)
    private String designation;
    @Column(nullable = false, length = 1000)
    private String profile;

    @Column(nullable = false, length = 150)
    private String organizationName;
    @Column(nullable = false, length = 100)
    private String industry;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private OrganizationType organizationType;
    @Column(length = 200)
    private String website;
    @Column(nullable = false)
    private String officialEmail;
    @Column(nullable = false, length = 500)
    private String address;
    @Column(nullable = false, length = 100)
    private String applicantRole;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private ApplicationStatus status;

    @Column(length = 1000)
    private String reviewNote;

    private Long reviewedBy;

    @Column(nullable = false)
    private Instant submittedAt;

    private Instant decidedAt;

    /** Stops two admins (or two requests) from overwriting each other. */
    @Version
    private long version;
}
