package com.codeszone.controller;

import com.codeszone.dto.AuthResponse;
import com.codeszone.dto.GoogleLoginRequest;
import com.codeszone.dto.LoginRequest;
import com.codeszone.dto.RegisterRequest;
import com.codeszone.entity.Role;
import com.codeszone.entity.User;
import com.codeszone.repository.UserRepository;
import com.codeszone.security.JwtService;
import com.codeszone.service.GoogleTokenVerifier;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final GoogleTokenVerifier googleVerifier;

    @PostMapping("/register")
    public ResponseEntity<?> register(@RequestBody RegisterRequest request) {
        if (userRepository.existsByEmail(request.getEmail())) {
            return ResponseEntity.badRequest().body(Map.of("message", "Email already registered"));
        }

        User user = User.builder()
                .name(request.getName())
                .email(request.getEmail())
                .password(passwordEncoder.encode(request.getPassword()))
                .role(Role.USER)
                .active(true)
                .build();

        User saved = userRepository.save(user);
        String token = jwtService.generateToken(saved.getEmail(), saved.getRole().name());

        return ResponseEntity.ok(AuthResponse.builder()
                .token(token)
                .id(saved.getId())
                .name(saved.getName())
                .email(saved.getEmail())
                .role(saved.getRole().name())
                .build());
    }

    /**
     * "Continue with Google": signs in, or creates the account on first use. Accounts get an unusable random
     * password, so they can only be opened through Google (or after a password reset). Admin accounts are never
     * opened this way: they keep their password login.
     */
    @PostMapping("/google")
    public ResponseEntity<?> google(@Valid @RequestBody GoogleLoginRequest request) {
        GoogleTokenVerifier.Identity who;
        try {
            who = googleVerifier.verify(request.getCredential());
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(401).body(Map.of("message", "Google sign-in failed. Please try again."));
        } catch (IllegalStateException e) {
            return ResponseEntity.status(503).body(Map.of("message", e.getMessage()));
        }

        User user = userRepository.findByEmail(who.email()).orElse(null);
        if (user == null) {
            try {
                user = userRepository.save(User.builder()
                        .name(who.name())
                        .email(who.email())
                        // 64 characters: BCrypt refuses anything over 72 bytes
                        .password(passwordEncoder.encode(UUID.randomUUID().toString().replace("-", "")
                                + UUID.randomUUID().toString().replace("-", "")))
                        .role(Role.USER)
                        .active(true)
                        .build());
            } catch (DataIntegrityViolationException e) { // two first sign-ins at the same moment
                user = userRepository.findByEmail(who.email()).orElseThrow();
            }
        }
        if (!user.isActive()) {
            return ResponseEntity.status(403).body(Map.of("message", "Your account has been blocked by Admin"));
        }
        if (user.getRole() == Role.ADMIN) {
            return ResponseEntity.status(403).body(Map.of("message", "Admin accounts must sign in with their password."));
        }

        return ResponseEntity.ok(AuthResponse.builder()
                .token(jwtService.generateToken(user.getEmail(), user.getRole().name()))
                .id(user.getId())
                .name(user.getName())
                .email(user.getEmail())
                .role(user.getRole().name())
                .build());
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody LoginRequest request) {
        User user = userRepository.findByEmail(request.getEmail()).orElse(null);

        if (user == null || !passwordEncoder.matches(request.getPassword(), user.getPassword())) {
            return ResponseEntity.status(401).body(Map.of("message", "Invalid email or password"));
        }

        if (!user.isActive()) {
            return ResponseEntity.status(403).body(Map.of("message", "Your account has been blocked by Admin"));
        }

        String token = jwtService.generateToken(user.getEmail(), user.getRole().name());

        return ResponseEntity.ok(AuthResponse.builder()
                .token(token)
                .id(user.getId())
                .name(user.getName())
                .email(user.getEmail())
                .role(user.getRole().name())
                .build());
    }
}