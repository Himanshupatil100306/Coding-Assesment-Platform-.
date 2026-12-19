package com.codeszone.entity;

import jakarta.persistence.*;
import lombok.*;

/** One hint of a problem. Hints are shown in the order they were created. */
@Entity
@Table(name = "problem_hints")
@Getter
@Setter
@NoArgsConstructor
public class ProblemHint {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "problem_id", nullable = false)
    private Long problemId;

    @Column(columnDefinition = "TEXT", nullable = false)
    private String content;
}
