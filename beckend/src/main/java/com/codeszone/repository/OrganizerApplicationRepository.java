package com.codeszone.repository;

import com.codeszone.entity.ApplicationStatus;
import com.codeszone.entity.OrganizerApplication;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface OrganizerApplicationRepository extends JpaRepository<OrganizerApplication, Long> {
    Optional<OrganizerApplication> findByUserId(Long userId);

    List<OrganizerApplication> findAllByOrderBySubmittedAtDesc();

    long countByStatus(ApplicationStatus status);

    List<OrganizerApplication> findByStatusOrderBySubmittedAtDesc(ApplicationStatus status);

    List<OrganizerApplication> findByStatusAndDecidedAtBefore(ApplicationStatus status, Instant cutoff);
}
