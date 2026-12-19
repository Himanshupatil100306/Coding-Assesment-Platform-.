package com.codeszone.repository;

import com.codeszone.entity.AssessmentInvitation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface AssessmentInvitationRepository extends JpaRepository<AssessmentInvitation, Long> {
    List<AssessmentInvitation> findByAssessmentIdOrderById(Long assessmentId);

    Optional<AssessmentInvitation> findByIdAndAssessmentId(Long id, Long assessmentId);
}
