package com.codeszone.repository;

import com.codeszone.entity.CompetitionCertificate;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface CompetitionCertificateRepository extends JpaRepository<CompetitionCertificate, Long> {

    Optional<CompetitionCertificate> findByCode(String code);

    Optional<CompetitionCertificate> findByCompetitionIdAndUserId(Long competitionId, Long userId);

    boolean existsByCode(String code);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from CompetitionCertificate c where c.competition.id = :competitionId")
    void deleteAllByCompetition(@Param("competitionId") Long competitionId);
}