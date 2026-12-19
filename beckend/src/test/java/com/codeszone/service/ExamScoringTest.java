package com.codeszone.service;

import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class ExamScoringTest {

    @Test
    void marks() {
        assertTrue(ExamScoring.score(10, 3, 3).toPlainString().equals("10.00"));
        assertTrue(ExamScoring.score(10, 1, 3).toPlainString().equals("3.33"));
        assertTrue(ExamScoring.score(10, 0, 3).toPlainString().equals("0.00"));
        assertTrue(ExamScoring.score(10, 0, 0).toPlainString().equals("0.00"));
    }

    @Test
    void review() {
        assertFalse(ExamScoring.needsReview(Map.of(), 3));
        assertFalse(ExamScoring.needsReview(Map.of("CONNECTION_LOST", 20L), 3));
        assertFalse(ExamScoring.needsReview(Map.of("TAB_SWITCH", 2L), 3));
        assertTrue(ExamScoring.needsReview(Map.of("TAB_SWITCH", 2L, "FULLSCREEN_EXIT", 1L), 3));
    }
}
