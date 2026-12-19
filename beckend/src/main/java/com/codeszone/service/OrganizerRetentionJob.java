package com.codeszone.service;

import com.codeszone.entity.ApplicationStatus;
import com.codeszone.entity.DocumentType;
import com.codeszone.entity.OrganizerApplication;
import com.codeszone.repository.OrganizerApplicationRepository;
import com.codeszone.repository.OrganizerDocumentRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;

/** Deletes verification documents once they are no longer needed. The application record and audit log stay. */
@Configuration
@EnableScheduling
@RequiredArgsConstructor
public class OrganizerRetentionJob {

    private final OrganizerApplicationRepository applications;
    private final OrganizerDocumentRepository documents;
    private final OrganizerAudit audit;

    @Value("${organizer.retention.identity-days:30}")
    private int identityDays;
    @Value("${organizer.retention.rejected-days:30}")
    private int rejectedDays;
    @Value("${organizer.retention.approved-days:180}")
    private int approvedDays;
    @Value("${organizer.retention.stale-resubmission-days:90}")
    private int staleDays;

    @Scheduled(initialDelayString = "PT1M", fixedDelayString = "PT24H")
    @Transactional
    public void purge() {
        purgeAll(ApplicationStatus.REJECTED, rejectedDays);
        purgeAll(ApplicationStatus.REVOKED, rejectedDays);
        purgeAll(ApplicationStatus.APPROVED, approvedDays);
        purgeAll(ApplicationStatus.RESUBMISSION_REQUESTED, staleDays);
        for (OrganizerApplication a : applications.findByStatusAndDecidedAtBefore(ApplicationStatus.APPROVED, daysAgo(identityDays))) {
            log(a, documents.deleteByType(a.getId(), DocumentType.IDENTITY_DOCUMENT));
        }
    }

    private void purgeAll(ApplicationStatus status, int days) {
        for (OrganizerApplication a : applications.findByStatusAndDecidedAtBefore(status, daysAgo(days))) {
            log(a, documents.deleteAllFor(a.getId()));
        }
    }

    private void log(OrganizerApplication a, int deleted) {
        if (deleted > 0) audit.record(a.getId(), null, "RETENTION_PURGE", deleted + " file(s)");
    }

    private static Instant daysAgo(int days) {
        return Instant.now().minus(Duration.ofDays(days));
    }
}
