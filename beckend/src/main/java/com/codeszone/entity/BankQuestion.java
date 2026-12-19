package com.codeszone.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * A reusable question owned by one organizer. Separate from the public practice "problems" table,
 * so private exam questions never show up in practice.
 */
@Entity
@Table(name = "bank_questions", indexes = @Index(name = "ix_bank_question_owner", columnList = "owner_id"))
@Getter
@Setter
@NoArgsConstructor
public class BankQuestion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 20)
    private String publicId;

    @Column(name = "owner_id", nullable = false)
    private Long ownerId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private QuestionType type;

    @Column(nullable = false, length = 150)
    private String title;

    @Column(length = 100)
    private String category;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Difficulty difficulty;

    @Column(nullable = false)
    private int marks;

    @Column(precision = 8, scale = 2)
    private BigDecimal negativeMarks;

    private Integer timeLimitSeconds;

    /** Comma separated, for the language filter. Empty for non-coding questions. */
    @Column(length = 100)
    private String languages;

    /** JSON of the type-specific details, INCLUDING answers and hidden test cases. Never return it to candidates. */
    @Column(columnDefinition = "TEXT", nullable = false)
    private String contentJson;

    @Column(nullable = false)
    private Instant createdAt;
    private Instant updatedAt;

    @Version
    private long version;
}
