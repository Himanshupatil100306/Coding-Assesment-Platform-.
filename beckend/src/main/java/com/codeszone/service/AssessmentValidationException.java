package com.codeszone.service;

import java.util.Map;

public class AssessmentValidationException extends RuntimeException {

    private final Map<String, String> fields;

    public AssessmentValidationException(Map<String, String> fields) {
        super("Check the highlighted fields.");
        this.fields = fields;
    }

    public Map<String, String> fields() {
        return fields;
    }
}
