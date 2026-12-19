package com.codeszone.service;

import com.codeszone.entity.Assessment;
import com.codeszone.entity.AssessmentQuestionLink;
import com.codeszone.entity.BankQuestion;
import com.codeszone.repository.AssessmentQuestionLinkRepository;
import com.codeszone.repository.BankQuestionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

import java.util.*;

/** The questions chosen for an assessment. Called inside AssessmentService transactions, after its owner check. */
@Component
@RequiredArgsConstructor
public class AssessmentQuestions {

    private final AssessmentQuestionLinkRepository links;
    private final BankQuestionRepository questions;
    private final JsonMapper json;

    /** Replaces the selection of a draft. Only the owner's own questions can be added. */
    public void replace(Assessment a, List<String> publicIds) {
        List<BankQuestion> chosen = new ArrayList<>();
        for (String publicId : new LinkedHashSet<>(publicIds)) {
            chosen.add(questions.findByPublicIdAndOwnerId(publicId, a.getOwnerId())
                    .orElseThrow(() -> new AssessmentValidationException(
                            Map.of("questionIds", "A selected question no longer exists. Remove it and try again."))));
        }
        links.deleteAllFor(a.getId());
        for (int i = 0; i < chosen.size(); i++) {
            links.save(new AssessmentQuestionLink(a.getId(), chosen.get(i).getId(), i));
        }
    }

    /** IDs of the bank questions still present, in order. */
    public List<String> publicIds(Long assessmentId) {
        return links.findByAssessmentIdOrderByPosition(assessmentId).stream()
                .map(l -> questions.findById(l.getQuestionId()).map(BankQuestion::getPublicId).orElse(null))
                .filter(Objects::nonNull).toList();
    }

    public long count(Long assessmentId) {
        return links.countByAssessmentId(assessmentId);
    }

    /** Validates the selection and freezes a copy of every question. */
    public void freeze(Assessment a) {
        List<AssessmentQuestionLink> chosen = links.findByAssessmentIdOrderByPosition(a.getId());
        List<BankQuestion> found = chosen.stream()
                .map(l -> questions.findById(l.getQuestionId())
                        .orElseThrow(() -> new AssessmentValidationException(
                                Map.of("questionIds", "A selected question no longer exists. Save the draft again."))))
                .toList();
        String problem = QuestionRules.assessmentProblem(a.getType().name(), a.getTotalMarks(),
                found.stream().map(q -> q.getType().name()).toList(),
                found.stream().map(BankQuestion::getMarks).toList());
        if (problem != null) throw new AssessmentValidationException(Map.of("questionIds", problem));
        for (int i = 0; i < chosen.size(); i++) {
            BankQuestion q = found.get(i);
            Map<String, Object> copy = new LinkedHashMap<>();
            copy.put("questionId", q.getPublicId());
            copy.put("type", q.getType().name());
            copy.put("title", q.getTitle());
            copy.put("difficulty", q.getDifficulty().name());
            copy.put("marks", q.getMarks());
            copy.put("negativeMarks", q.getNegativeMarks());
            copy.put("timeLimitSeconds", q.getTimeLimitSeconds());
            copy.put("content", json.readValue(q.getContentJson(), QuestionRules.Content.class));
            chosen.get(i).setSnapshotJson(json.writeValueAsString(copy));
        }
        links.saveAll(chosen);
    }

    public void deleteFor(Long assessmentId) {
        links.deleteAllFor(assessmentId);
    }
}
