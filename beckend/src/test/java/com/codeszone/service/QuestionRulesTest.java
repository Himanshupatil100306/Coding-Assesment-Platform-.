package com.codeszone.service;

import com.codeszone.service.QuestionRules.*;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

class QuestionRulesTest {

    private static Content full() {
        return new Content("d", "i", List.of(new Option("a", true), new Option("b", false)), "SECRET-explanation",
                "in", "out", "c", List.of(new Case("1", "1")), List.of(new Case("SECRET-in", "SECRET-out")),
                List.of("Java", "python"), Map.of("java", "class Main{}"), 2000, 256,
                "create table t(a int)", "SECRET-result", "SECRET-data", "print(1)", "SECRET-output", "SECRET-model");
    }

    private static Map<String, String> check(String type, Content c) {
        return QuestionRules.errors(type, "t", "EASY", 5, BigDecimal.ONE, null, QuestionRules.clean(type, c));
    }

    private static final List<String> TYPES = List.of("MCQ", "CODING", "SQL", "OUTPUT", "SUBJECTIVE");

    @Test
    void validQuestionsPass() {
        for (String type : TYPES) assertTrue(check(type, full()).isEmpty(), type + " " + check(type, full()));
    }

    @Test
    void candidateViewHidesAnswers() {
        for (String type : TYPES) {
            String view = QuestionRules.candidateView(type, "t", "EASY", 5, null, null, QuestionRules.clean(type, full())).toString();
            assertFalse(view.contains("SECRET"), type);
            assertFalse(view.contains("correct"), type);
        }
    }

    @Test
    void invalidQuestions() {
        Content empty = new Content(null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null);
        assertTrue(check("MCQ", empty).containsKey("options"));
        assertTrue(check("CODING", empty).keySet().containsAll(List.of("hiddenCases", "sampleCases", "languages", "memoryLimitMb")));
        assertTrue(check("SQL", empty).containsKey("hiddenData"));
        assertTrue(check("OUTPUT", empty).containsKey("expectedOutput"));
        assertTrue(check("SUBJECTIVE", empty).containsKey("description"));
        assertTrue(QuestionRules.errors("SUBJECTIVE", "t", "EASY", 5, BigDecimal.TEN, 1, QuestionRules.clean("SUBJECTIVE", full()))
                .keySet().containsAll(List.of("negativeMarks", "timeLimitSeconds")));
    }

    @Test
    void searchAndAssessmentChecks() {
        assertTrue(QuestionRules.matches("arr", "easy", "java", "CODING", "", "Array sum", "", "EASY", List.of("java"), "CODING", "DSA"));
        assertFalse(QuestionRules.matches("", "", "rust", "", "", "x", "", "EASY", List.of("java"), "CODING", null));
        assertFalse(QuestionRules.matches("zzz", null, null, null, null, "x", "y", "EASY", List.of(), "MCQ", null));
        assertNull(QuestionRules.assessmentProblem("MIXED", 10, List.of("MCQ", "SQL"), List.of(4, 6)));
        assertNotNull(QuestionRules.assessmentProblem("MCQ", 10, List.of("SQL"), List.of(10)));
        assertNotNull(QuestionRules.assessmentProblem("MIXED", 10, List.of("MCQ"), List.of(4)));
        assertNull(QuestionRules.assessmentProblem("MCQ", 10, List.of(), List.of()));
    }
}
