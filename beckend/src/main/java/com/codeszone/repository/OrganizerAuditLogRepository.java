package com.codeszone.repository;

import com.codeszone.entity.OrganizerAuditLog;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface OrganizerAuditLogRepository extends JpaRepository<OrganizerAuditLog, Long> {
    List<OrganizerAuditLog> findByApplicationIdOrderByIdDesc(Long applicationId);
}
