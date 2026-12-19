package com.codeszone.service;

import com.codeszone.entity.CertificationRule;
import com.codeszone.repository.CertificationRuleRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/** Fills the table with the original milestones the first time the backend starts. */
@Component
@RequiredArgsConstructor
public class CertificationRuleSeeder implements ApplicationRunner {

    private final CertificationRuleRepository repository;

    @Override
    public void run(ApplicationArguments args) {
        if (repository.count() > 0) return;
        add("BRONZE", "Bronze Coder", 5, null);
        add("SILVER", "Silver Coder", 10, null);
        add("GOLD", "Gold Coder", 25, null);
        add("PLATINUM", "Platinum Coder", 50, null);
        add("DIAMOND", "Diamond Coder", 100, null);
        CertificationRule.LANGUAGES.forEach(language -> add("BRONZE", language + " Bronze", 5, language));
    }

    private void add(String level, String title, int required, String language) {
        repository.save(new CertificationRule(null, CertificationRule.codeFor(level, language),
                title, level, required, language, true));
    }
}
