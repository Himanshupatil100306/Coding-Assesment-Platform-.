package com.codeszone.entity;

import jakarta.persistence.*;
import lombok.*;

import java.util.List;

/** What a user must solve to earn a practice certificate. Managed by the admin. */
@Entity
@Table(name = "certification_rules")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class CertificationRule {

    public static final List<String> LEVELS = List.of("BRONZE", "SILVER", "GOLD", "PLATINUM", "DIAMOND");
    public static final List<String> LANGUAGES = List.of("Python", "Java", "C++", "JavaScript", "C#", "Rust");

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Stored on issued certificates, so it never changes. */
    @Column(nullable = false, unique = true, length = 40)
    private String code;

    @Column(nullable = false, length = 80)
    private String title;

    @Column(name = "level_name", nullable = false, length = 20)
    private String level;

    @Column(name = "required_count", nullable = false)
    private int required;

    /** Null for a milestone that counts problems in any language. */
    @Column(length = 20)
    private String language;

    @Column(nullable = false)
    private boolean active;

    public static String codeFor(String level, String language) {
        if (language == null) return level;
        String base = "LANG_" + language.toUpperCase();
        return level.equals("BRONZE") ? base : base + "_" + level; // "LANG_JAVA" matches certificates issued earlier
    }

    /** Older certificates may use CPP / CSHARP in their code. */
    public static String normalizeCode(String code) {
        return code.replace("LANG_CPP", "LANG_C++").replace("LANG_CSHARP", "LANG_C#");
    }

    /** The standard spelling of a submission language, or null if it is not one we know. */
    public static String canonicalLanguage(String raw) {
        if (raw == null) return null;
        String value = raw.trim();
        if (value.equalsIgnoreCase("cpp")) return "C++";
        if (value.equalsIgnoreCase("csharp")) return "C#";
        return LANGUAGES.stream().filter(l -> l.equalsIgnoreCase(value)).findFirst().orElse(null);
    }
}
