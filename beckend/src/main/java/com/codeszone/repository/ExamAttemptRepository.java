package com.codeszone.repository;

import com.codeszone.entity.ExamAttempt;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface ExamAttemptRepository extends JpaRepository<ExamAttempt, Long> {
    List<ExamAttempt> findByInvitationIdOrderByAttemptNo(Long invitationId);

    /** Used for results: the attempts of one assessment that candidates have finished. */
    List<ExamAttempt> findByAssessmentIdAndStatus(Long assessmentId, String status);

    Optional<ExamAttempt> findByIdAndUserId(Long id, Long userId);

    /** Row lock, so saving and submitting the same attempt happen one after the other. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from ExamAttempt a where a.id = :id and a.userId = :userId")
    Optional<ExamAttempt> lock(@Param("id") Long id, @Param("userId") Long userId);

    @Transactional
    @Modifying
    @Query("update ExamAttempt a set a.status = 'SUBMITTED', a.submittedAt = a.deadline, a.submitType = :type, "
            + "a.version = a.version + 1 where a.status = 'IN_PROGRESS' and a.autoSubmit = :auto and a.deadline < :cutoff")
    int closeOverdue(@Param("auto") boolean auto, @Param("type") String type, @Param("cutoff") Instant cutoff);
}
