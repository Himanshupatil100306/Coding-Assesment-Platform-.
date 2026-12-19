package com.codeszone.repository;

import com.codeszone.entity.Assessment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface AssessmentRepository extends JpaRepository<Assessment, Long> {
    List<Assessment> findByOwnerIdOrderByCreatedAtDesc(Long ownerId);

    Optional<Assessment> findByPublicIdAndOwnerId(String publicId, Long ownerId);

    boolean existsByPublicId(String publicId);

    /** True while the owner still has a published assessment that has not ended (scheduled or live). */
    boolean existsByOwnerIdAndLifecycleAndEndsAtAfter(Long ownerId, String lifecycle, Instant now);
}
