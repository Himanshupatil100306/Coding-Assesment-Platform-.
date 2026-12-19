package com.codeszone.repository;

import com.codeszone.entity.AssessmentParticipant;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;

public interface AssessmentParticipantRepository extends JpaRepository<AssessmentParticipant, Long> {
    List<AssessmentParticipant> findByAssessmentIdOrderById(Long assessmentId);

    long countByAssessmentId(Long assessmentId);

    @Modifying
    @Query("delete from AssessmentParticipant p where p.assessmentId = :assessmentId")
    int deleteAllFor(@Param("assessmentId") Long assessmentId);

    @Transactional
    @Modifying
    @Query("update AssessmentParticipant p set p.invitedAt = :at where p.assessmentId = :assessmentId and p.email = :email")
    void markInvited(@Param("assessmentId") Long assessmentId, @Param("email") String email, @Param("at") Instant at);
}
