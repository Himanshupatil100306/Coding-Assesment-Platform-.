package com.codeszone.service;

import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class ExamRulesTest {

    private static final Instant START = Instant.parse("2027-01-10T10:00:00Z");
    private static final Instant END = START.plus(Duration.ofHours(2));

    private static String check(String lifecycle, int minutesAfterStart, int used, boolean active, int questions) {
        Instant cutoff = ExamRules.entryCutoff(START, END, false, null);
        return ExamRules.startProblem(lifecycle, START.plusSeconds(minutesAfterStart * 60L), START, END, cutoff, used, 2, active, questions);
    }

    private static void is(String expected, String actual) {
        assertTrue(expected == null ? actual == null : expected.equals(actual), expected + " vs " + actual);
    }

    @Test
    void eligibility() {
        is(null, check("PUBLISHED", 0, 0, false, 3));
        is("NOT_STARTED", check("PUBLISHED", -1, 0, false, 3));
        is("ENDED", check("PUBLISHED", 120, 0, false, 3));
        is("NOT_AVAILABLE", check("CANCELLED", 0, 0, false, 3));
        is("TOO_LATE", check("PUBLISHED", 6, 0, false, 3));
        is(null, check("PUBLISHED", 60, 1, false, 3));
        is("NO_ATTEMPTS_LEFT", check("PUBLISHED", 1, 2, false, 3));
        is("IN_PROGRESS", check("PUBLISHED", 1, 1, true, 3));
        is("NO_QUESTIONS", check("PUBLISHED", 1, 0, false, 0));
    }

    @Test
    void timing() {
        assertTrue(ExamRules.entryCutoff(START, END, true, 30).equals(START.plusSeconds(1800)));
        assertTrue(ExamRules.deadline(START, 60, END).equals(START.plusSeconds(3600)));
        assertTrue(ExamRules.deadline(START.plusSeconds(5400), 60, END).equals(END));
        assertTrue(ExamRules.acceptsAnswers(END.plusSeconds(10), END));
        assertFalse(ExamRules.acceptsAnswers(END.plusSeconds(11), END));
    }

    @Test
    void selection() {
        assertTrue(ExamRules.cleanSelection(Arrays.asList(2, 0, 2), 3).equals(List.of(0, 2)));
        for (List<Integer> bad : List.of(List.of(3), List.of(-1))) {
            boolean threw = false;
            try { ExamRules.cleanSelection(bad, 3); } catch (IllegalArgumentException e) { threw = true; }
            assertTrue(threw);
        }
    }
}
