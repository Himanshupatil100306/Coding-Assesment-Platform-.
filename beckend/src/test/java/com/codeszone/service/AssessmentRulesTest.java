package com.codeszone.service;

import com.codeszone.service.AssessmentRules.Spec;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class AssessmentRulesTest {

    private static final Instant NOW = Instant.parse("2026-12-04T00:00:00Z");

    private static Spec spec(int startHour, int endHour, String zone, int duration, int passing, int people) {
        return new Spec("t", "d", "c", "MCQ", "EASY", LocalDate.of(2027, 1, 10),
                LocalTime.of(startHour, 0), LocalTime.of(endHour, 0), zone,
                duration, false, null, 1, 100, passing, false, null, people);
    }

    private static boolean has(Spec s, String field) {
        return AssessmentRules.publishErrors(s, NOW).containsKey(field);
    }

    @Test
    void publishRules() {
        assertTrue(AssessmentRules.publishErrors(spec(10, 12, "Asia/Calcutta", 60, 40, 1), NOW).isEmpty());
        assertTrue(has(spec(12, 10, "UTC", 60, 40, 1), "endTime"));
        assertTrue(has(spec(10, 12, "Mars/Base", 60, 40, 1), "timeZone"));
        assertTrue(has(spec(10, 12, "UTC", 121, 40, 1), "durationMinutes"));
        assertTrue(has(spec(10, 12, "UTC", 60, 101, 1), "passingMarks"));
        assertTrue(has(spec(10, 12, "UTC", 60, 40, 0), "participants"));
    }

    @Test
    void emails() {
        assertEquals(2, AssessmentRules.cleanEmails(List.of(" A@x.com", "a@x.com", "b@y.org")).size());
        for (String bad : new String[]{"a", "a@x", "a@@x.com", "a b@x.com"}) {
            assertThrows(IllegalArgumentException.class, () -> AssessmentRules.cleanEmails(List.of(bad)));
        }
    }

    @Test
    void statuses() {
        Instant start = Instant.parse("2027-01-10T10:00:00Z");
        Instant end = start.plusSeconds(3600);
        assertEquals("SCHEDULED", AssessmentRules.status("PUBLISHED", start, end, NOW));
        assertEquals("LIVE", AssessmentRules.status("PUBLISHED", start, end, start));
        assertEquals("COMPLETED", AssessmentRules.status("PUBLISHED", start, end, end));
        assertEquals("CANCELLED", AssessmentRules.status("CANCELLED", start, end, end));
    }
}
