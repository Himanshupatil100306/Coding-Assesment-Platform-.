package com.codeszone.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * A timed coding competition. The backend owns all timing:
 *  - scheduledStart: when the admin planned it to start
 *  - startedAt:      when it really started (set once, never changes) - the 30-minute timer counts from here
 *  - selectedProblem: the ONE problem picked at random from problemPool when the competition starts,
 *                     so every participant gets the same problem
 */
@Entity
@Table(name = "competitions")
@Getter
@Setter
@NoArgsConstructor
public class Competition {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(nullable = false)
    private Instant scheduledStart;

    /** Time limit for EACH participant to write and submit code, counted from when they start. */
    @Column(nullable = false)
    private int durationMinutes = 30;

    /** When the contest closes for everyone. Nullable for older rows (they close durationMinutes after the start). */
    private Instant scheduledEnd;

    /** Score (0-100) a participant needs to pass and earn a certificate. Nullable so older rows keep working (null = default). */
    private Integer passScore;

    private Instant startedAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "selected_problem_id")
    private Problem selectedProblem;

    @ManyToMany
    @JoinTable(
            name = "competition_problem_pool",
            joinColumns = @JoinColumn(name = "competition_id"),
            inverseJoinColumns = @JoinColumn(name = "problem_id"))
    private Set<Problem> problemPool = new LinkedHashSet<>();

    /**
     * RANDOM: one problem is picked from the pool when the contest starts.
     * TIERED: a fixed set of three problems (Low / Medium / High) with point weights.
     * Null (older contests) means RANDOM. In TIERED mode the pool holds the same three problems.
     */
    @Column(length = 10)
    private String problemMode;

    @OneToMany(mappedBy = "competition", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("tierOrder ASC")
    private List<CompetitionProblem> tiers = new ArrayList<>();

    private Instant createdAt;

    @PrePersist
    protected void onCreate() {
        this.createdAt = Instant.now();
    }
}
