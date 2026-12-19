package com.codeszone.service;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

/** Who may start an exam, and until when answers are accepted. All times are server times. */
public final class ExamRules {

    /** Time to press Start when late entry is not allowed. */
    public static final int DEFAULT_GRACE_MINUTES = 5;
    /** Allowance for the last autosave to travel to the server. */
    public static final Duration SAVE_GRACE = Duration.ofSeconds(10);

    private ExamRules() {
    }

    public static Instant entryCutoff(Instant start, Instant end, boolean allowLate, Integer lateMinutes) {
        int minutes = allowLate && lateMinutes != null ? lateMinutes : DEFAULT_GRACE_MINUTES;
        Instant cutoff = start.plus(Duration.ofMinutes(minutes));
        return cutoff.isBefore(end) ? cutoff : end;
    }

    /** Null when a new attempt may start now, otherwise a reason code. */
    public static String startProblem(String lifecycle, Instant now, Instant start, Instant end, Instant cutoff,
                                      int attemptsUsed, int maxAttempts, boolean hasActive, int questions) {
        if (!"PUBLISHED".equals(lifecycle)) return "NOT_AVAILABLE";
        if (now.isBefore(start)) return "NOT_STARTED";
        if (!now.isBefore(end)) return "ENDED";
        if (hasActive) return "IN_PROGRESS";
        if (attemptsUsed >= maxAttempts) return "NO_ATTEMPTS_LEFT";
        if (attemptsUsed == 0 && now.isAfter(cutoff)) return "TOO_LATE";
        if (questions < 1) return "NO_QUESTIONS";
        return null;
    }

    public static Instant deadline(Instant startedAt, int durationMinutes, Instant end) {
        Instant byDuration = startedAt.plus(Duration.ofMinutes(durationMinutes));
        return byDuration.isBefore(end) ? byDuration : end;
    }

    public static boolean acceptsAnswers(Instant now, Instant deadline) {
        return !now.isAfter(deadline.plus(SAVE_GRACE));
    }

    /** Sorted, distinct option numbers inside the range. Throws IllegalArgumentException otherwise. */
    public static List<Integer> cleanSelection(List<Integer> selected, int options) {
        if (selected == null) return List.of();
        if (selected.stream().anyMatch(i -> i == null || i < 0 || i >= options)) {
            throw new IllegalArgumentException("Unknown option");
        }
        return selected.stream().distinct().sorted().toList();
    }
}
