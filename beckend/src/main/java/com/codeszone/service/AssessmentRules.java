package com.codeszone.service;

import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import java.util.regex.Pattern;

/** Scheduling, marking, participant and status rules. A draft may be incomplete; publishing requires all of this. */
public final class AssessmentRules {

    public static final int MAX_PARTICIPANTS = 1000;
    private static final Pattern EMAIL = Pattern.compile(
            "^[A-Za-z0-9._%+'-]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\\.[A-Za-z]{2,}$");

    public record Spec(String title, String description, String category, String type, String difficulty,
                       LocalDate examDate, LocalTime startTime, LocalTime endTime, String timeZone,
                       Integer durationMinutes, boolean allowLateEntry, Integer lateEntryMinutes, Integer maxAttempts,
                       Integer totalMarks, Integer passingMarks, boolean negativeMarking, BigDecimal negativeMarks,
                       int participantCount) {
    }

    public record Window(Instant start, Instant end) {
    }

    private AssessmentRules() {
    }

    /** Lower-cases, trims and removes duplicates. Throws IllegalArgumentException naming the first bad address. */
    public static List<String> cleanEmails(List<String> raw) {
        Set<String> result = new LinkedHashSet<>();
        if (raw != null) {
            for (String value : raw) {
                String email = value == null ? "" : value.trim().toLowerCase(Locale.ROOT);
                if (email.length() > 254 || !EMAIL.matcher(email).matches()) {
                    throw new IllegalArgumentException("Invalid email address: " + (email.length() > 80 ? email.substring(0, 80) : email));
                }
                result.add(email);
            }
        }
        if (result.size() > MAX_PARTICIPANTS) {
            throw new IllegalArgumentException("An assessment can have at most " + MAX_PARTICIPANTS + " participants.");
        }
        return new ArrayList<>(result);
    }

    /** Start and end as instants, or null while the schedule is incomplete or the time zone is unknown. */
    public static Window window(LocalDate date, LocalTime start, LocalTime end, String zone) {
        if (date == null || start == null || end == null || zone == null || zone.isBlank()) return null;
        try {
            ZoneId id = ZoneId.of(zone);
            return new Window(date.atTime(start).atZone(id).toInstant(), date.atTime(end).atZone(id).toInstant());
        } catch (DateTimeException e) {
            return null;
        }
    }

    /** Field name to message. Empty means the assessment can be published. */
    public static Map<String, String> publishErrors(Spec s, Instant now) {
        Map<String, String> e = new LinkedHashMap<>();
        if (blank(s.title())) e.put("title", "Enter a title");
        if (blank(s.description())) e.put("description", "Enter a description");
        if (blank(s.category())) e.put("category", "Enter a category");
        if (blank(s.type())) e.put("type", "Choose a type");
        if (blank(s.difficulty())) e.put("difficulty", "Choose a difficulty");
        if (s.examDate() == null) e.put("examDate", "Choose the exam date");
        if (s.startTime() == null) e.put("startTime", "Choose the start time");
        if (s.endTime() == null) e.put("endTime", "Choose the end time");
        Window w = window(s.examDate(), s.startTime(), s.endTime(), s.timeZone());
        if (blank(s.timeZone()) || (s.examDate() != null && s.startTime() != null && s.endTime() != null && w == null)) {
            e.put("timeZone", "Choose a valid time zone");
        }
        long minutes = 0;
        if (w != null) {
            minutes = Duration.between(w.start(), w.end()).toMinutes();
            if (minutes <= 0) e.put("endTime", "End time must be after the start time on the same day");
            if (!w.start().isAfter(now)) e.put("startTime", "The start must be in the future");
        }
        if (s.durationMinutes() == null || s.durationMinutes() < 1 || s.durationMinutes() > 600) {
            e.put("durationMinutes", "Duration must be 1 to 600 minutes");
        } else if (minutes > 0 && s.durationMinutes() > minutes) {
            e.put("durationMinutes", "Duration cannot be longer than the time between start and end");
        }
        if (s.allowLateEntry() && (s.lateEntryMinutes() == null || s.lateEntryMinutes() < 1
                || (minutes > 0 && s.lateEntryMinutes() >= minutes))) {
            e.put("lateEntryMinutes", "Late entry must be at least 1 minute and shorter than the exam window");
        }
        if (s.maxAttempts() == null || s.maxAttempts() < 1 || s.maxAttempts() > 10) e.put("maxAttempts", "Attempts must be 1 to 10");
        boolean totalOk = s.totalMarks() != null && s.totalMarks() >= 1 && s.totalMarks() <= 10000;
        if (!totalOk) e.put("totalMarks", "Total marks must be 1 to 10000");
        if (s.passingMarks() == null || s.passingMarks() < 0 || (totalOk && s.passingMarks() > s.totalMarks())) {
            e.put("passingMarks", "Passing marks must be between 0 and the total marks");
        }
        if (s.negativeMarking() && (s.negativeMarks() == null || s.negativeMarks().signum() <= 0
                || (totalOk && s.negativeMarks().compareTo(BigDecimal.valueOf(s.totalMarks())) > 0))) {
            e.put("negativeMarks", "Enter the marks deducted for a wrong answer");
        }
        if (s.participantCount() < 1) e.put("participants", "Add at least one participant");
        return e;
    }

    public static String status(String lifecycle, Instant start, Instant end, Instant now) {
        if (!"PUBLISHED".equals(lifecycle)) return lifecycle;
        if (now.isBefore(start)) return "SCHEDULED";
        return now.isBefore(end) ? "LIVE" : "COMPLETED";
    }

    private static boolean blank(String s) {
        return s == null || s.isBlank();
    }
}
