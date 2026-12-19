package com.codeszone.service;

import com.codeszone.entity.ApplicationStatus;

import static com.codeszone.entity.ApplicationStatus.*;

/** The organizer verification workflow in one place. */
public final class OrganizerRules {

    private OrganizerRules() {
    }

    /** A new application (null) or a requested resubmission. Everything else is a duplicate. */
    public static boolean canSubmit(ApplicationStatus current) {
        return current == null || current == RESUBMISSION_REQUESTED;
    }

    public static boolean canDecide(ApplicationStatus from, ApplicationStatus to) {
        if (from == null || to == null) return false;
        return switch (from) {
            case PENDING -> to == APPROVED || to == REJECTED || to == RESUBMISSION_REQUESTED;
            case APPROVED -> to == REVOKED;
            case REJECTED, REVOKED -> to == RESUBMISSION_REQUESTED;
            case RESUBMISSION_REQUESTED -> to == REJECTED;
        };
    }

    public static boolean needsNote(ApplicationStatus to) {
        return to != APPROVED;
    }

    /** Only an open application can be withdrawn completely, so a rejection cannot be erased and retried. */
    public static boolean canWithdraw(ApplicationStatus current) {
        return current == PENDING || current == RESUBMISSION_REQUESTED;
    }

    public static boolean canCreateAssessments(ApplicationStatus current, boolean accountActive) {
        return accountActive && current == APPROVED;
    }
}
