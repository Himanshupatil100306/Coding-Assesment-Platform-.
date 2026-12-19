package com.codeszone.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;

/** An online examination. Most columns are nullable because a draft may be incomplete. */
@Entity
@Table(name = "assessments", indexes = @Index(name = "ix_assessment_owner", columnList = "owner_id"))
@Getter
@Setter
@NoArgsConstructor
public class Assessment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** The unique assessment ID shown to people and used in URLs. */
    @Column(nullable = false, unique = true, length = 20)
    private String publicId;

    @Column(name = "owner_id", nullable = false)
    private Long ownerId;

    /** DRAFT, PUBLISHED or CANCELLED. Scheduled / Live / Completed are worked out from the times. */
    @Column(nullable = false, length = 20)
    private String lifecycle;

    @Column(nullable = false, length = 150)
    private String title;
    @Column(length = 2000)
    private String description;
    @Column(nullable = false, length = 150)
    private String organization;
    @Column(length = 100)
    private String category;
    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private AssessmentType type;
    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private Difficulty difficulty;

    private LocalDate examDate;
    private LocalTime startTime;
    private LocalTime endTime;
    @Column(length = 60)
    private String timeZone;
    private Instant startsAt;
    private Instant endsAt;
    private Integer durationMinutes;
    private boolean allowLateEntry;
    private Integer lateEntryMinutes;
    private Integer maxAttempts;

    private Integer totalMarks;
    private Integer passingMarks;
    private boolean negativeMarking;
    @Column(precision = 8, scale = 2)
    private BigDecimal negativeMarks;
    private boolean randomizeQuestions;
    private boolean allowNavigation;
    private boolean autoSubmit;
    private boolean requireCamera;
    private boolean requireFullScreen;

    @Column(nullable = false)
    private Instant createdAt;
    private Instant updatedAt;
    /** Exam instructions included in invitation emails. */
    @Column(length = 5000)
    private String instructions;
    /** Counts reschedules. Nullable so the column can be added to a table that already has rows. */
    private Integer scheduleRevision;
    /** Exam monitoring: warn candidates (default yes), and how many events ask for a human review. Nullable on purpose. */
    private Boolean showEventWarnings;
    private Integer reviewThreshold;
    private Instant publishedAt;
    private Instant cancelledAt;

    @Version
    private long version;
}
