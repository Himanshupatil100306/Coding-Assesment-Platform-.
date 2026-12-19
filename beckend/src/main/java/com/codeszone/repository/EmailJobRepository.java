package com.codeszone.repository;

import com.codeszone.entity.EmailJob;
import com.codeszone.entity.EmailJobStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;

public interface EmailJobRepository extends JpaRepository<EmailJob, Long> {
    boolean existsByDedupeKey(String dedupeKey);

    List<EmailJob> findByAssessmentIdOrderById(Long assessmentId);

    List<EmailJob> findByInvitationIdOrderById(Long invitationId);

    List<EmailJob> findTop20ByStatusAndNextAttemptAtLessThanEqualOrderByNextAttemptAt(EmailJobStatus status, Instant now);

    List<EmailJob> findByStatusAndClaimedAtBefore(EmailJobStatus status, Instant cutoff);

    /** Returns 1 only for the one worker that wins the job. */
    @Transactional
    @Modifying
    @Query("update EmailJob j set j.status = com.codeszone.entity.EmailJobStatus.SENDING, j.claimedAt = :now "
            + "where j.id = :id and j.status = com.codeszone.entity.EmailJobStatus.PENDING")
    int claim(@Param("id") Long id, @Param("now") Instant now);
}
