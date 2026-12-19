package com.codeszone.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * One problem of a "3-problem set" contest: its tier (LOW / MEDIUM / HIGH) and how many of the
 * 100 contest points it is worth. The three weights of a contest always add up to 100.
 */
@Entity
@Table(name = "competition_problems")
@Getter
@Setter
@NoArgsConstructor
public class CompetitionProblem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "competition_id", nullable = false)
    private Competition competition;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "problem_id", nullable = false)
    private Problem problem;

    /** LOW, MEDIUM or HIGH. */
    @Column(nullable = false, length = 10)
    private String tier;

    /** 1 = LOW, 2 = MEDIUM, 3 = HIGH (keeps the problems in order). */
    @Column(nullable = false)
    private int tierOrder;

    /** Points (out of 100) this problem is worth. */
    @Column(nullable = false)
    private int weight;
}
