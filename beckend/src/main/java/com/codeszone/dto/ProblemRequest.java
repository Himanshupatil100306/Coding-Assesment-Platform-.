package com.codeszone.dto;

import com.codeszone.entity.Difficulty;
import lombok.Data;
import java.util.List;

@Data
public class ProblemRequest {
    private String title;
    private String description;
    private Difficulty difficulty;
    private List<String> topicTags;
    private String javaStarterCode;
    private String pythonStarterCode;
    private String cppStarterCode;
    private String javascriptStarterCode;
    private List<TestCaseDto> testCases;

    @Data
    public static class TestCaseDto {
        private String input;
        private String expectedOutput;
        private boolean visible = true;
    }
}