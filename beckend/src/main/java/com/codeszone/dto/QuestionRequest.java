package com.codeszone.dto;

import com.codeszone.entity.Difficulty;
import com.codeszone.entity.QuestionType;
import com.codeszone.service.QuestionRules;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;

@Getter
@Setter
public class QuestionRequest {
    @NotNull(message = "Choose a question type")
    private QuestionType type;
    @Size(max = 150)
    private String title;
    @Size(max = 100)
    private String category;
    private Difficulty difficulty;
    private Integer marks;
    private BigDecimal negativeMarks;
    private Integer timeLimitSeconds;
    @NotNull(message = "Question details are missing")
    private QuestionRules.Content content;
}
