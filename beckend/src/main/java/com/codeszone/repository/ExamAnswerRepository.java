package com.codeszone.repository;

import com.codeszone.entity.ExamAnswer;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;

import java.util.List;
import java.util.Optional;

public interface ExamAnswerRepository extends JpaRepository<ExamAnswer, Long> {
    List<ExamAnswer> findByAttemptId(Long attemptId);

    Optional<ExamAnswer> findByAttemptIdAndLinkId(Long attemptId, Long linkId);

    /** Coding answers (only they have a language) of finished attempts whose latest code has no marks yet. */
    @Query("select s.id from ExamAnswer s, ExamAttempt a where a.id = s.attemptId and a.status = 'SUBMITTED' "
            + "and s.language is not null and (s.gradedRevision is null or s.gradedRevision <> s.revision) "
            + "and (s.gradeFailures is null or s.gradeFailures < 5 or s.lastGradeTry < :retryBefore) order by s.id")
    List<Long> findUngraded(@Param("retryBefore") Instant retryBefore, Pageable page);
}
