package com.codeszone.controller;

import com.codeszone.service.AssessmentValidationException;
import com.codeszone.service.OrganizerException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.LinkedHashMap;
import java.util.Map;

/** Same { "error", "message" } shape as the competition errors. Only affects the organizer and assessment controllers. */
@RestControllerAdvice(assignableTypes = {OrganizerController.class, AdminOrganizerController.class, AssessmentController.class, QuestionBankController.class, InvitationController.class, ExamController.class, ExamReviewController.class})
public class OrganizerExceptionHandler {

    @ExceptionHandler(OrganizerException.class)
    public ResponseEntity<Map<String, Object>> handle(OrganizerException ex) {
        return ResponseEntity.status(ex.status()).body(Map.of("error", ex.code(), "message", ex.getMessage()));
    }

    @ExceptionHandler(AssessmentValidationException.class)
    public ResponseEntity<Map<String, Object>> assessment(AssessmentValidationException ex) {
        return ResponseEntity.badRequest().body(Map.of("error", "VALIDATION", "message", ex.getMessage(), "fields", ex.fields()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, Object>> invalid(MethodArgumentNotValidException ex) {
        Map<String, String> fields = new LinkedHashMap<>();
        ex.getBindingResult().getFieldErrors().forEach(e -> fields.putIfAbsent(e.getField(),
                e.isBindingFailure() ? "Invalid value" : String.valueOf(e.getDefaultMessage())));
        return ResponseEntity.badRequest().body(Map.of("error", "VALIDATION", "message", "Check the highlighted fields.", "fields", fields));
    }

    @ExceptionHandler({DataIntegrityViolationException.class, OptimisticLockingFailureException.class})
    public ResponseEntity<Map<String, Object>> conflict(Exception ex) {
        return ResponseEntity.status(409).body(Map.of("error", "CONFLICT", "message", "This record changed or already exists. Refresh and try again."));
    }
}
