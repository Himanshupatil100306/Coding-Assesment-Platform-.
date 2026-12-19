package com.codeszone.controller;

import com.codeszone.service.CompetitionService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Public certificate check. The QR code printed on a certificate opens a page that calls this endpoint.
 * It needs no login (see SecurityConfig), and only returns the details that are printed on the certificate.
 * A code that does not exist gives 404 { "error": "CERTIFICATE_NOT_FOUND" }.
 */
@RestController
@RequestMapping("/api/certificates")
@RequiredArgsConstructor
public class CertificateController {

    private final CompetitionService competitionService;

    @GetMapping("/verify/{code}")
    public ResponseEntity<?> verify(@PathVariable String code) {
        return ResponseEntity.ok(competitionService.verifyCertificate(code));
    }
}
