package com.codeszone.controller;

import com.codeszone.entity.Role;
import com.codeszone.entity.User;
import com.codeszone.entity.UserProfile;
import com.codeszone.repository.UserProfileRepository;
import com.codeszone.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

/** The logged-in user's own account. The user always comes from the token, never from the request. */
@RestController
@RequestMapping("/api/account")
@RequiredArgsConstructor
public class AccountController {

    private static final Set<String> FIELDS = Set.of(
            "gender", "location", "birthday", "website", "github", "linkedin", "x", "readme",
            "work", "education", "skills", "phone");
    private static final int MAX_LENGTH = 2000;

    private final UserRepository userRepository;
    private final UserProfileRepository profileRepository;
    private final ObjectMapper objectMapper;

    @GetMapping
    public ResponseEntity<?> get(Authentication auth) {
        User user = userRepository.findByEmail(auth.getName()).orElse(null);
        if (user == null) return ResponseEntity.status(401).build();
        return ResponseEntity.ok(Map.of(
                "id", user.getId(),
                "email", user.getEmail(),
                "profile", read(user.getId())));
    }

    /** Changes only the fields that are sent. An empty value clears a field. */
    @PutMapping("/profile")
    public ResponseEntity<?> update(@RequestBody Map<String, String> body, Authentication auth) {
        User user = userRepository.findByEmail(auth.getName()).orElse(null);
        if (user == null) return ResponseEntity.status(401).build();

        Map<String, String> profile = read(user.getId());
        for (Map.Entry<String, String> entry : body.entrySet()) {
            if (!FIELDS.contains(entry.getKey())) continue;
            String value = entry.getValue() == null ? "" : entry.getValue().trim();
            if (value.length() > MAX_LENGTH) {
                return ResponseEntity.badRequest().body(Map.of("message", "That text is too long"));
            }
            profile.put(entry.getKey(), value);
        }
        profileRepository.save(new UserProfile(user.getId(), objectMapper.writeValueAsString(profile)));
        return ResponseEntity.ok(profile);
    }

    /**
     * "Delete account" switches the account off instead of erasing rows, because submissions, contests and
     * assessments still point to the user. An admin can switch it back on.
     */
    @PostMapping("/deactivate")
    public ResponseEntity<?> deactivate(@RequestBody Map<String, String> body, Authentication auth) {
        User user = userRepository.findByEmail(auth.getName()).orElse(null);
        if (user == null) return ResponseEntity.status(401).build();
        if (user.getRole() == Role.ADMIN) {
            return ResponseEntity.status(403).body(Map.of("message", "Admin accounts cannot be deleted here"));
        }
        if (!user.getEmail().equalsIgnoreCase(body.getOrDefault("email", "").trim())) {
            return ResponseEntity.badRequest().body(Map.of("message", "The email does not match your account"));
        }
        user.setActive(false);
        userRepository.save(user);
        return ResponseEntity.ok(Map.of("message", "Account deactivated"));
    }

    private Map<String, String> read(Long userId) {
        String json = profileRepository.findById(userId).map(UserProfile::getData).orElse(null);
        if (json == null) return new LinkedHashMap<>();
        return objectMapper.readValue(json, new TypeReference<LinkedHashMap<String, String>>() {});
    }
}
