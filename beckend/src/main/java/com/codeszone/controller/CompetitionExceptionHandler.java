package com.codeszone.controller;

import com.codeszone.service.CompetitionService.ApiException;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.Map;

/** Turns competition errors into { "error": CODE, "message": text } with the right HTTP status. Only affects the two competition controllers. */
@RestControllerAdvice(assignableTypes = {CompetitionController.class, AdminCompetitionController.class, CertificateController.class})
public class CompetitionExceptionHandler {

    @ExceptionHandler(ApiException.class)
    public ResponseEntity<Map<String, Object>> handle(ApiException ex) {
        return ResponseEntity.status(ex.status()).body(Map.of("error", ex.code(), "message", ex.getMessage()));
    }
}
