package com.codeszone.service;

import com.codeszone.entity.ApplicationStatus;
import com.codeszone.entity.OrganizerApplication;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;

import java.util.concurrent.CompletableFuture;

/** Emails the applicant about status changes. Call it after the change is saved; a mail failure never undoes it. */
@Slf4j
@Component
@RequiredArgsConstructor
public class OrganizerNotifier {

    private final JavaMailSender mailSender;

    @Value("${spring.mail.username}")
    private String mailFrom;

    @Value("${app.frontend-url}")
    private String frontendUrl;

    public void statusChanged(OrganizerApplication application) {
        if (mailFrom == null || mailFrom.isBlank()) {
            log.warn("Mail is not configured: no email sent for organizer application {}", application.getId());
            return;
        }
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(mailFrom);
        message.setTo(application.getEmail());
        String subject = switch (application.getStatus()) {
            case PENDING -> "We received your organizer application";
            case APPROVED -> "You are now a verified CodeZone organizer";
            case REJECTED -> "Your organizer application was rejected";
            case RESUBMISSION_REQUESTED -> "Additional documents needed for your organizer application";
            case REVOKED -> "Your organizer access was withdrawn";
        };
        String label = application.getStatus() == ApplicationStatus.APPROVED ? "Verified"
                : application.getStatus().name().replace('_', ' ');
        message.setSubject(subject);
        message.setText("Hi " + application.getFullName() + ",\n\n"
                + subject + ". Status: " + label + "."
                + (application.getReviewNote() == null ? "" : "\n\nReviewer message: " + application.getReviewNote())
                + "\n\nView it here: " + frontendUrl + "/assessments/organizer");
        CompletableFuture.runAsync(() -> mailSender.send(message))
                .exceptionally(error -> {
                    log.error("Could not email organizer application {}", application.getId(), error);
                    return null;
                });
    }
}
