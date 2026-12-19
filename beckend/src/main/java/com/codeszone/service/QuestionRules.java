package com.codeszone.service;

import java.math.BigDecimal;
import java.util.*;

/** Validation, search and the candidate-safe view of bank questions. */
public final class QuestionRules {

    /** The languages the existing judge (CodeRunner) can run. */
    public static final List<String> LANGUAGES = List.of("java", "python", "cpp", "javascript", "csharp", "rust");
    private static final int TEXT = 20_000;
    private static final int TOTAL = 500_000;

    public record Option(String text, boolean correct) {
    }

    public record Case(String input, String output) {
    }

    /** Type-specific details. Only the parts that belong to the question's type are kept. */
    public record Content(String description, String instructions,
                          List<Option> options, String explanation,
                          String inputFormat, String outputFormat, String constraints,
                          List<Case> sampleCases, List<Case> hiddenCases,
                          List<String> languages, Map<String, String> starterCode,
                          Integer executionTimeLimitMs, Integer memoryLimitMb,
                          String schemaSql, String expectedResult, String hiddenData,
                          String codeSnippet, String expectedOutput, String modelAnswer) {
    }

    private QuestionRules() {
    }

    public static Content clean(String type, Content c) {
        boolean mcq = "MCQ".equals(type), code = "CODING".equals(type), sql = "SQL".equals(type),
                out = "OUTPUT".equals(type), subj = "SUBJECTIVE".equals(type);
        List<String> languages = code ? list(c.languages()).stream().filter(Objects::nonNull)
                .map(l -> l.trim().toLowerCase(Locale.ROOT)).distinct().toList() : List.of();
        Map<String, String> starter = new LinkedHashMap<>();
        if (code && c.starterCode() != null) {
            for (String l : languages) {
                String s = c.starterCode().get(l);
                if (s != null && !s.isBlank()) starter.put(l, s);
            }
        }
        return new Content(text(c.description()), text(c.instructions()),
                mcq ? list(c.options()).stream().filter(Objects::nonNull).map(o -> new Option(text(o.text()).trim(), o.correct())).toList() : List.of(),
                mcq || out ? text(c.explanation()) : "",
                code ? text(c.inputFormat()) : "", code ? text(c.outputFormat()) : "", code ? text(c.constraints()) : "",
                code ? cases(c.sampleCases()) : List.of(), code ? cases(c.hiddenCases()) : List.of(),
                languages, starter,
                code ? c.executionTimeLimitMs() : null, code ? c.memoryLimitMb() : null,
                sql ? text(c.schemaSql()) : "", sql ? text(c.expectedResult()) : "", sql ? text(c.hiddenData()) : "",
                out ? text(c.codeSnippet()) : "", out ? text(c.expectedOutput()) : "", subj ? text(c.modelAnswer()) : "");
    }

    /** Field name to message. Expects content already passed through clean(). */
    public static Map<String, String> errors(String type, String title, String difficulty, Integer marks,
                                             BigDecimal negative, Integer timeLimitSeconds, Content c) {
        Map<String, String> e = new LinkedHashMap<>();
        if (type == null) e.put("type", "Choose a question type");
        if (title == null || title.isBlank() || title.length() > 150) e.put("title", "Enter a title of up to 150 characters");
        if (difficulty == null) e.put("difficulty", "Choose a difficulty");
        boolean marksOk = marks != null && marks >= 1 && marks <= 1000;
        if (!marksOk) e.put("marks", "Marks must be 1 to 1000");
        if (negative != null && (negative.signum() < 0 || (marksOk && negative.compareTo(BigDecimal.valueOf(marks)) > 0))) {
            e.put("negativeMarks", "Negative marks must be between 0 and the marks");
        }
        if (timeLimitSeconds != null && (timeLimitSeconds < 10 || timeLimitSeconds > 36_000)) {
            e.put("timeLimitSeconds", "Time limit must be 10 to 36000 seconds");
        }
        if (c.description().isBlank()) e.put("description", "Enter the question or problem statement");
        if ("MCQ".equals(type)) {
            Set<String> seen = new HashSet<>();
            boolean bad = c.options().size() < 2 || c.options().size() > 10
                    || c.options().stream().anyMatch(o -> o.text().isEmpty() || !seen.add(o.text()));
            if (bad) e.put("options", "Add 2 to 10 different, non-empty options");
            else if (c.options().stream().noneMatch(Option::correct)) e.put("options", "Mark the correct answer");
        }
        if ("CODING".equals(type)) {
            need(e, "inputFormat", c.inputFormat());
            need(e, "outputFormat", c.outputFormat());
            need(e, "constraints", c.constraints());
            checkCases(e, "sampleCases", c.sampleCases());
            checkCases(e, "hiddenCases", c.hiddenCases());
            if (c.languages().isEmpty() || !LANGUAGES.containsAll(c.languages())) e.put("languages", "Choose supported languages");
            if (c.executionTimeLimitMs() == null || c.executionTimeLimitMs() < 100 || c.executionTimeLimitMs() > 6000) {
                e.put("executionTimeLimitMs", "Execution time limit must be 100 to 6000 ms");
            }
            if (c.memoryLimitMb() == null || c.memoryLimitMb() < 16 || c.memoryLimitMb() > 512) {
                e.put("memoryLimitMb", "Memory limit must be 16 to 512 MB");
            }
        }
        if ("SQL".equals(type)) {
            need(e, "schemaSql", c.schemaSql());
            need(e, "expectedResult", c.expectedResult());
            need(e, "hiddenData", c.hiddenData());
        }
        if ("OUTPUT".equals(type)) {
            need(e, "codeSnippet", c.codeSnippet());
            need(e, "expectedOutput", c.expectedOutput());
        }
        long size = 0;
        List<String> all = new ArrayList<>(List.of(c.description(), c.instructions(), c.explanation(), c.inputFormat(),
                c.outputFormat(), c.constraints(), c.schemaSql(), c.expectedResult(), c.hiddenData(), c.codeSnippet(),
                c.expectedOutput(), c.modelAnswer()));
        c.options().forEach(o -> all.add(o.text()));
        c.sampleCases().forEach(t -> { all.add(t.input()); all.add(t.output()); });
        c.hiddenCases().forEach(t -> { all.add(t.input()); all.add(t.output()); });
        all.addAll(c.starterCode().values());
        for (String s : all) {
            size += s.length();
            if (s.length() > TEXT) e.put("size", "Each text box can hold at most " + TEXT + " characters");
        }
        if (size > TOTAL) e.put("size", "This question is too large");
        return e;
    }

    /**
     * What a candidate may see. This is an allow-list: correct answers, explanations, hidden test cases,
     * expected results, hidden data and model answers are never copied into it.
     */
    public static Map<String, Object> candidateView(String type, String title, String difficulty, int marks,
                                                    BigDecimal negative, Integer timeLimitSeconds, Content c) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("type", type);
        m.put("title", title);
        m.put("difficulty", difficulty);
        m.put("marks", marks);
        m.put("negativeMarks", negative);
        m.put("timeLimitSeconds", timeLimitSeconds);
        m.put("description", c.description());
        m.put("instructions", c.instructions());
        switch (type) {
            case "MCQ" -> m.put("options", c.options().stream().map(Option::text).toList());
            case "CODING" -> {
                m.put("inputFormat", c.inputFormat());
                m.put("outputFormat", c.outputFormat());
                m.put("constraints", c.constraints());
                m.put("sampleCases", c.sampleCases());
                m.put("languages", c.languages());
                m.put("starterCode", c.starterCode());
                m.put("executionTimeLimitMs", c.executionTimeLimitMs());
                m.put("memoryLimitMb", c.memoryLimitMb());
            }
            case "SQL" -> m.put("schemaSql", c.schemaSql());
            case "OUTPUT" -> m.put("codeSnippet", c.codeSnippet());
            default -> { }
        }
        return m;
    }

    /** Blank filters match everything. */
    public static boolean matches(String search, String difficulty, String language, String type, String category,
                                  String qTitle, String qDescription, String qDifficulty, List<String> qLanguages,
                                  String qType, String qCategory) {
        if (has(difficulty) && !difficulty.equalsIgnoreCase(qDifficulty)) return false;
        if (has(type) && !type.equalsIgnoreCase(qType)) return false;
        if (has(language) && !qLanguages.contains(language.toLowerCase(Locale.ROOT))) return false;
        if (has(category) && !category.equalsIgnoreCase(text(qCategory))) return false;
        if (!has(search)) return true;
        String needle = search.trim().toLowerCase(Locale.ROOT);
        return (text(qTitle) + "\n" + text(qDescription) + "\n" + text(qCategory)).toLowerCase(Locale.ROOT).contains(needle);
    }

    /** Checks the questions chosen for an assessment before publishing. Returns null when they are fine. */
    public static String assessmentProblem(String assessmentType, Integer totalMarks, List<String> types, List<Integer> marks) {
        if (types.isEmpty()) return null;
        if (!"MIXED".equals(assessmentType) && types.stream().anyMatch(t -> !t.equals(assessmentType))) {
            return "This assessment type only allows " + assessmentType + " questions. Choose Mixed to combine types.";
        }
        int sum = marks.stream().mapToInt(Integer::intValue).sum();
        if (totalMarks == null || sum != totalMarks) {
            return "The questions add up to " + sum + " marks, which must equal the total marks.";
        }
        return null;
    }

    private static void need(Map<String, String> e, String field, String value) {
        if (value.isBlank()) e.put(field, "This field is required");
    }

    private static void checkCases(Map<String, String> e, String field, List<Case> cases) {
        if (cases.isEmpty() || cases.size() > 50 || cases.stream().anyMatch(t -> t.output().isBlank())) {
            e.put(field, "Add 1 to 50 test cases, each with an expected output");
        }
    }

    private static List<Case> cases(List<Case> raw) {
        return list(raw).stream().filter(Objects::nonNull).map(t -> new Case(text(t.input()), text(t.output()))).toList();
    }

    private static <T> List<T> list(List<T> l) {
        return l == null ? List.of() : l;
    }

    private static String text(String s) {
        return s == null ? "" : s;
    }

    private static boolean has(String s) {
        return s != null && !s.isBlank();
    }
}
