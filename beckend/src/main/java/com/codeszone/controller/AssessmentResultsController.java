package com.codeszone.controller;

import com.codeszone.service.AssessmentResults;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/** Organizer only: the service looks the assessment up by ID and owner, so other organizers' results stay private. */
@RestController
@RequestMapping("/api/assessments/{publicId}/results")
@RequiredArgsConstructor
public class AssessmentResultsController {

    private final AssessmentResults results;

    @GetMapping
    public Map<String, Object> get(Authentication auth, @PathVariable String publicId) {
        return results.results(auth.getName(), publicId);
    }
}
