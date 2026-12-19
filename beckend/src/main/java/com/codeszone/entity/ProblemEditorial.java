package com.codeszone.entity;

import jakarta.persistence.*;
import lombok.*;

/** The editorial (explained solution) of a problem. A problem has at most one. */
@Entity
@Table(name = "problem_editorials")
@Getter
@Setter
@NoArgsConstructor
public class ProblemEditorial {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "problem_id", nullable = false, unique = true)
    private Long problemId;

    @Column(columnDefinition = "TEXT", nullable = false)
    private String approach;

    @Column(columnDefinition = "TEXT", nullable = false)
    private String algorithm;

    @Column(columnDefinition = "TEXT")
    private String timeComplexity;

    @Column(columnDefinition = "TEXT")
    private String spaceComplexity;

    @Column(columnDefinition = "TEXT")
    private String solutionCode;
}
