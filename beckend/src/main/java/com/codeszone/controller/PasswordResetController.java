package com.codeszone.controller;

import com.codeszone.entity.PasswordResetToken;
import com.codeszone.entity.User;
import com.codeszone.repository.PasswordResetTokenRepository;
import com.codeszone.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;

@Slf4j
@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class PasswordResetController {

    private static final int EXPIRY_MINUTES = 15;
    private static final long COOLDOWN_MS = 60_000;

    private final UserRepository userRepository;
    private final PasswordResetTokenRepository tokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final JavaMailSender mailSender;

    private final SecureRandom random = new SecureRandom();
    // One email per account per minute, so nobody can flood an inbox
    private final Map<Long, Long> lastSent = new ConcurrentHashMap<>();

    @Value("${app.frontend-url}")
    private String frontendUrl;

    @Value("${spring.mail.username}")
    private String mailFrom;

    @PostMapping("/forgot-password")
    public ResponseEntity<?> forgotPassword(@RequestBody Map<String, String> body) {
        String email = body.get("email");
        if (email == null || email.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Enter your email"));
        }

        // Runs in the background and always gives the same reply,
        // so nobody can find out which emails are registered
        CompletableFuture.runAsync(() -> sendResetLink(email.trim()))
                .exceptionally(error -> {
                    log.error("Could not send password reset email", error);
                    return null;
                });

        return ResponseEntity.ok(Map.of("message",
                "If that email is registered, a reset link has been sent. Check your inbox and spam folder."));
    }

    private void sendResetLink(String email) {
        User user = userRepository.findByEmail(email).orElse(null);
        if (user == null) {
            return;
        }

        long now = System.currentTimeMillis();
        Long previous = lastSent.get(user.getId());
        if (previous != null && now - previous < COOLDOWN_MS) {
            return;
        }
        lastSent.put(user.getId(), now);

        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String token = HexFormat.of().formatHex(bytes);

        tokenRepository.deleteForUser(user.getId()); // older links stop working
        tokenRepository.save(PasswordResetToken.builder()
                .userId(user.getId())
                .tokenHash(sha256(token))
                .expiresAt(LocalDateTime.now().plusMinutes(EXPIRY_MINUTES))
                .build());

        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(mailFrom);
        message.setTo(user.getEmail());
        message.setSubject("Reset your CodeZone password");
        message.setText("Hi " + user.getName() + ",\n\n"
                + "Open this link to reset your password (valid for " + EXPIRY_MINUTES + " minutes):\n"
                + frontendUrl + "/reset-password/" + token + "\n\n"
                + "If you didn't ask for this, you can ignore this email.");
        mailSender.send(message);
    }

    @Transactional
    @PostMapping("/reset-password")
    public ResponseEntity<?> resetPassword(@RequestBody Map<String, String> body) {
        String token = body.get("token");
        String password = body.get("password");

        if (password == null || password.length() < 8
                || password.getBytes(StandardCharsets.UTF_8).length > 72) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Password must be between 8 and 72 characters"));
        }

        PasswordResetToken record = token == null ? null
                : tokenRepository.findByTokenHash(sha256(token)).orElse(null);

        if (record == null || record.getExpiresAt().isBefore(LocalDateTime.now())
                || tokenRepository.consume(record.getId()) != 1) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "This link is invalid or has expired"));
        }

        User user = userRepository.findById(record.getUserId()).orElseThrow();
        user.setPassword(passwordEncoder.encode(password));
        userRepository.save(user);

        return ResponseEntity.ok(Map.of("message", "Password updated. You can now log in."));
    }

    private static String sha256(String value) {
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
