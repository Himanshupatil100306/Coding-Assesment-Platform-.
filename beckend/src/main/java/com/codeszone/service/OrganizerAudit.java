package com.codeszone.service;

import com.codeszone.entity.OrganizerAuditLog;
import com.codeszone.repository.OrganizerAuditLogRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Component
@RequiredArgsConstructor
public class OrganizerAudit {

    private final OrganizerAuditLogRepository repository;

    /** Saved together with the change it describes. */
    @Transactional
    public void record(Long applicationId, Long actorUserId, String action, String detail) {
        repository.save(new OrganizerAuditLog(applicationId, actorUserId, action, detail));
    }

    /** Saved even when the surrounding request fails, e.g. a denied access attempt. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordDenied(Long applicationId, Long actorUserId, String detail) {
        repository.save(new OrganizerAuditLog(applicationId, actorUserId, "ACCESS_DENIED", detail));
    }
}
