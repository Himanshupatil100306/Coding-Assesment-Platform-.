package com.codeszone.repository;

import com.codeszone.entity.AssessmentQuestionLink;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface AssessmentQuestionLinkRepository extends JpaRepository<AssessmentQuestionLink, Long> {
    List<AssessmentQuestionLink> findByAssessmentIdOrderByPosition(Long assessmentId);

    long countByAssessmentId(Long assessmentId);

    @Query("select count(l) from AssessmentQuestionLink l, Assessment a "
            + "where l.assessmentId = a.id and l.questionId = :questionId and a.lifecycle = 'DRAFT'")
    long countDraftUses(@Param("questionId") Long questionId);

    @Modifying
    @Query("delete from AssessmentQuestionLink l where l.assessmentId = :assessmentId")
    int deleteAllFor(@Param("assessmentId") Long assessmentId);
}
