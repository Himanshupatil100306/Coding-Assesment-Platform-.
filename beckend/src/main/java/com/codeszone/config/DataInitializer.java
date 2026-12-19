package com.codeszone.config;

import com.codeszone.entity.Problem;
import com.codeszone.entity.Role;
import com.codeszone.entity.TestCase;
import com.codeszone.entity.User;
import com.codeszone.repository.ProblemRepository;
import com.codeszone.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@RequiredArgsConstructor
public class DataInitializer implements CommandLineRunner {

    private final UserRepository userRepository;
    private final ProblemRepository problemRepository;
    private final PasswordEncoder passwordEncoder;

    // The first admin comes from settings (app.admin.email / app.admin.password), never from the source code.
    @Value("${app.admin.email:}")
    private String adminEmail;

    @Value("${app.admin.password:}")
    private String adminPassword;

    @Override
    @Transactional
    public void run(String... args) {
        if (!adminEmail.isBlank() && !adminPassword.isBlank() && !userRepository.existsByEmail(adminEmail)) {
            User admin = User.builder()
                    .name("CodesZone Admin")
                    .email(adminEmail)
                    .password(passwordEncoder.encode(adminPassword))
                    .role(Role.ADMIN)
                    .active(true)
                    .build();
            userRepository.save(admin);
            System.out.println("✅ Admin account created for " + adminEmail);
        }

        ensureTwoSumHasFourSampleCases();
    }

    // Tops up the "Two Sum" problem to 4 sample test cases (all verified correct).
    // Safe to run on every startup: it only adds cases that are missing and never removes anything.
    private void ensureTwoSumHasFourSampleCases() {
        String[][] extraCases = {
                {"3 2 4\n6", "1 2"},
                {"3 3\n6", "0 1"},
                {"1 5 3 7\n10", "2 3"}
        };

        for (Problem problem : problemRepository.findByTitleContainingIgnoreCase("Two Sum")) {
            if (!"Two Sum".equalsIgnoreCase(problem.getTitle().trim())) continue;

            boolean changed = false;
            for (String[] extra : extraCases) {
                if (problem.getTestCases().size() >= 4) break;
                boolean exists = problem.getTestCases().stream().anyMatch(tc -> extra[0].equals(tc.getInput()));
                if (exists) continue;

                problem.getTestCases().add(TestCase.builder()
                        .input(extra[0])
                        .expectedOutput(extra[1])
                        .visible(true)
                        .problem(problem)
                        .build());
                changed = true;
            }

            if (changed) {
                problemRepository.save(problem);
                System.out.println("✅ Two Sum now has " + problem.getTestCases().size() + " sample test cases");
            }
        }
    }
}
