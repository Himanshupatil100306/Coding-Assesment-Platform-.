package com.codeszone.repository;

import com.codeszone.entity.Competition;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface CompetitionRepository extends JpaRepository<Competition, Long> {

    /** Locks the row so starting a competition (and picking its problem) can only happen once. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from Competition c where c.id = :id")
    Optional<Competition> findByIdForUpdate(@Param("id") Long id);

    List<Competition> findAllByOrderByScheduledStartDesc();

    /** Competitions whose start time has passed but that have not been started yet. */
    List<Competition> findByStartedAtIsNullAndScheduledStartLessThanEqual(Instant now);

    boolean existsByProblemPoolId(Long problemId);

    boolean existsBySelectedProblemId(Long problemId);

    /** Started contests that use this problem (used to lock hints and editorials while a contest is live). */
    List<Competition> findBySelectedProblemIdAndStartedAtIsNotNull(Long problemId);

    /** Started contests that use this problem, as their single picked problem or as one of the 3 problems of a set. */
    @Query("select distinct c from Competition c left join c.tiers t "
            + "where c.startedAt is not null and (c.selectedProblem.id = :problemId or t.problem.id = :problemId)")
    List<Competition> findStartedUsingProblem(@Param("problemId") Long problemId);
}
