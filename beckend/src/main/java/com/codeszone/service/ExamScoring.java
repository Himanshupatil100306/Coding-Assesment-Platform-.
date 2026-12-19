package com.codeszone.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Map;

/** Marks for coding answers, and the rules for exam events. Events are signals for a person, never a verdict. */
public final class ExamScoring {

    public static final List<String> EVENT_TYPES = List.of("TAB_SWITCH", "WINDOW_BLUR", "FULLSCREEN_EXIT", "CONNECTION_LOST");
    public static final int DEFAULT_FLAG_THRESHOLD = 3;

    private ExamScoring() {
    }

    /** Marks in proportion to the hidden tests passed. */
    public static BigDecimal score(int marks, int passed, int total) {
        if (total <= 0 || passed <= 0) return BigDecimal.ZERO.setScale(2);
        return BigDecimal.valueOf((long) marks * Math.min(passed, total))
                .divide(BigDecimal.valueOf(total), 2, RoundingMode.HALF_UP);
    }

    /** True when the attempt should be looked at by a person. A lost connection alone never counts. */
    public static boolean needsReview(Map<String, Long> counts, int threshold) {
        long left = counts.entrySet().stream().filter(e -> !"CONNECTION_LOST".equals(e.getKey()))
                .mapToLong(Map.Entry::getValue).sum();
        return left >= Math.max(1, threshold);
    }
}
