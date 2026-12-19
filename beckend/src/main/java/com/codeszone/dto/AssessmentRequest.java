package com.codeszone.dto;

import com.codeszone.entity.AssessmentType;
import com.codeszone.entity.Difficulty;
import jakarta.validation.constraints.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

/**
 * Create / update body. Only sizes and ranges are checked here so drafts can be incomplete.
 * The organization is never accepted from the client: it comes from the verified organizer application.
 */
@Getter
@Setter
public class AssessmentRequest {

    @NotBlank(message = "Enter a title") @Size(max = 150)
    private String title;
    @Size(max = 2000)
    private String description;
    @Size(max = 5000)
    private String instructions;
    @Size(max = 100)
    private String category;
    private AssessmentType type;
    private Difficulty difficulty;

    private LocalDate examDate;
    private LocalTime startTime;
    private LocalTime endTime;
    @Size(max = 60)
    private String timeZone;
    @Min(1) @Max(600)
    private Integer durationMinutes;
    private boolean allowLateEntry;
    @Min(1) @Max(600)
    private Integer lateEntryMinutes;
    @Min(1) @Max(10)
    private Integer maxAttempts;

    @Min(1) @Max(10000)
    private Integer totalMarks;
    @Min(0) @Max(10000)
    private Integer passingMarks;
    private boolean negativeMarking;
    @DecimalMin("0") @Digits(integer = 5, fraction = 2)
    private BigDecimal negativeMarks;
    private boolean randomizeQuestions;
    private boolean allowNavigation;
    private boolean autoSubmit;
    private boolean requireCamera;
    private boolean requireFullScreen;

    @Size(max = 1000, message = "An assessment can have at most 1000 participants")
    private List<String> participants;

    /** Bank question IDs in exam order. Null leaves the current selection unchanged. */
    @Size(max = 200, message = "An assessment can have at most 200 questions")
    private List<String> questionIds;
}
