package com.codeszone.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

/** Something disclosed to the candidate that happened during an exam. It proves nothing by itself. */
@Entity
@Table(name = "exam_events", indexes = @Index(name = "ix_exam_event_attempt", columnList = "attempt_id"))
@Getter
@Setter
@NoArgsConstructor
public class ExamEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "attempt_id", nullable = false)
    private Long attemptId;

    @Column(nullable = false, length = 30)
    private String type;

    /** Server time at which it was reported. */
    @Column(nullable = false)
    private Instant occurredAt;

    /** For a lost connection, as measured by the browser. */
    private Integer durationSeconds;

    public ExamEvent(Long attemptId, String type, Instant occurredAt, Integer durationSeconds) {
        this.attemptId = attemptId;
        this.type = type;
        this.occurredAt = occurredAt;
        this.durationSeconds = durationSeconds;
    }
}
