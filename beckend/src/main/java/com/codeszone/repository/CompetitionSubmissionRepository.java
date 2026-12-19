package com.codeszone.repository;

import com.codeszone.entity.CompetitionSubmission;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface CompetitionSubmissionRepository extends JpaRepository<CompetitionSubmission, Long> {

    @Query("select s from CompetitionSubmission s join fetch s.user where s.competition.id = :competitionId order by s.submittedAt desc")
    List<CompetitionSubmission> findAllWithUser(@Param("competitionId") Long competitionId);

    List<CompetitionSubmission> findByCompetitionIdAndUserIdOrderBySubmittedAtDesc(Long competitionId, Long userId);

    long countByCompetitionId(Long competitionId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from CompetitionSubmission s where s.competition.id = :competitionId")
    void deleteAllByCompetition(@Param("competitionId") Long competitionId);
}
