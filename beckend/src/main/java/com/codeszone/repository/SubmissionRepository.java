package com.codeszone.repository;

import com.codeszone.entity.Submission;
import com.codeszone.entity.SubmissionStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

public interface SubmissionRepository extends JpaRepository<Submission, Long> {
    List<Submission> findByUserIdOrderBySubmittedAtDesc(Long userId);
    List<Submission> findAllByOrderBySubmittedAtDesc();

    /** How many of this user's submissions for one problem, made since a given time, ended with one of these results. */
    long countByUserIdAndProblemIdAndStatusInAndSubmittedAtGreaterThanEqual(
            Long userId, Long problemId, Collection<SubmissionStatus> statuses, LocalDateTime since);

    /** Per problem: [problemId, all submissions, accepted submissions]. Used for the acceptance rate in the contest form. */
    @Query("select s.problem.id, count(s), sum(case when s.status = com.codeszone.entity.SubmissionStatus.ACCEPTED then 1 else 0 end) "
            + "from Submission s group by s.problem.id")
    List<Object[]> acceptanceStats();
}
