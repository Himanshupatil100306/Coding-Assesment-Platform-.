package com.codeszone.service;

import com.codeszone.entity.*;
import com.codeszone.repository.*;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.json.JsonMapper;

import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Evaluates coding answers against the hidden tests in the isolated runner. Candidates only ever get the
 * verdict and the number of tests passed: never inputs, expected outputs, program output or error text.
 * No database transaction is open while code runs.
 */
@Slf4j
@Service
public class ExamGrader {

    /** "Submit answer" evaluates at most this often per question; the final code is always evaluated afterwards. */
    private static final int MAX_EVALUATIONS = 20;

    private final ExamAnswerRepository answers;
    private final ExamAttemptRepository attempts;
    private final AssessmentQuestionLinkRepository links;
    private final JudgeService judge;
    private final JsonMapper json;
    private final TransactionTemplate tx;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final AtomicBoolean busy = new AtomicBoolean();

    public ExamGrader(ExamAnswerRepository answers, ExamAttemptRepository attempts, AssessmentQuestionLinkRepository links,
                      JudgeService judge, JsonMapper json, PlatformTransactionManager manager) {
        this.answers = answers;
        this.attempts = attempts;
        this.links = links;
        this.judge = judge;
        this.json = json;
        this.tx = new TransactionTemplate(manager);
    }

    private record Work(Long attemptId, Long userId, long revision, String language, String code, ExamService.Snapshot question) {
    }

    /** Evaluation right after "Submit answer". The caller has already checked that the attempt is the user's. */
    public Map<String, Object> evaluateNow(Long attemptId, Long linkId) {
        Long id = tx.execute(s -> {
            Long owner = attempts.findById(attemptId).orElseThrow().getUserId();
            attempts.lock(attemptId, owner); // before reading the answer, so an autosave is not overwritten
            ExamAnswer a = answers.findByAttemptIdAndLinkId(attemptId, linkId).orElse(null);
            if (a == null || a.getLanguage() == null) return null;
            int used = a.getEvaluations() == null ? 0 : a.getEvaluations();
            boolean tooSoon = a.getLastGradeTry() != null && Instant.now().isBefore(a.getLastGradeTry().plusSeconds(10));
            if (used >= MAX_EVALUATIONS || tooSoon) return null;
            a.setEvaluations(used + 1);
            a.setLastGradeTry(Instant.now());
            return a.getId();
        });
        Map<String, Object> result = id == null ? null : grade(id);
        return result == null ? Map.of("pending", true) : result;
    }

    /** Evaluates final answers after submission, including automatic submission. */
    @Scheduled(initialDelayString = "PT20S", fixedDelayString = "PT15S")
    public void gradeSubmitted() {
        if (!busy.compareAndSet(false, true)) return;
        worker.execute(() -> { // its own thread, so slow code never delays the other scheduled jobs
            try {
                for (Long id : answers.findUngraded(Instant.now().minus(Duration.ofMinutes(10)), PageRequest.of(0, 10))) {
                    grade(id);
                }
            } catch (RuntimeException e) {
                log.error("Grading failed", e);
            } finally {
                busy.set(false);
            }
        });
    }

    /** Null when no marks could be stored (runner unavailable, or the code changed meanwhile). */
    private Map<String, Object> grade(Long answerId) {
        Work w = tx.execute(s -> {
            ExamAnswer a = answers.findById(answerId).orElse(null);
            if (a == null || a.getLanguage() == null) return null;
            ExamAttempt x = attempts.findById(a.getAttemptId()).orElseThrow();
            String snapshot = links.findById(a.getLinkId()).map(AssessmentQuestionLink::getSnapshotJson).orElse(null);
            if (snapshot == null) return null;
            return new Work(x.getId(), x.getUserId(), a.getRevision(), a.getLanguage(), a.getTextAnswer(),
                    json.readValue(snapshot, ExamService.Snapshot.class));
        });
        if (w == null) return null;
        QuestionRules.Content c = w.question().content();
        int total = c.hiddenCases().size();
        JudgeService.Outcome o = null;
        if (w.code() != null && !w.code().isBlank() && total > 0) {
            o = judge.runIsolated(w.language(), w.code(), c.hiddenCases().stream()
                            .map(t -> new String[]{t.input(), t.output()}).toList(), false,
                    c.executionTimeLimitMs() == null ? 6000 : c.executionTimeLimitMs(),
                    c.memoryLimitMb() == null ? 256 : c.memoryLimitMb());
            if (o.kind() != JudgeService.Kind.JUDGED) {
                store(answerId, w, null);
                return null;
            }
        }
        String verdict = o == null ? "NO_CODE" : o.status().name();
        int passed = o == null ? 0 : o.passed();
        Map<String, Object> feedback = Map.of("verdict", verdict, "passed", passed, "total", total);
        return store(answerId, w, feedback) ? feedback : null;
    }

    private boolean store(Long answerId, Work w, Map<String, Object> feedback) {
        return Boolean.TRUE.equals(tx.execute(s -> {
            attempts.lock(w.attemptId(), w.userId()); // not at the same time as an autosave
            ExamAnswer a = answers.findById(answerId).orElse(null);
            if (a == null || a.getRevision() != w.revision()) return false;
            a.setLastGradeTry(Instant.now());
            if (feedback == null) {
                a.setGradeFailures(a.getGradeFailures() == null ? 1 : a.getGradeFailures() + 1);
                return false;
            }
            int passed = (Integer) feedback.get("passed");
            int total = (Integer) feedback.get("total");
            a.setTestsPassed(passed);
            a.setTestsTotal(total);
            a.setVerdict((String) feedback.get("verdict"));
            a.setScore(ExamScoring.score(w.question().marks(), passed, total));
            a.setGradedRevision(w.revision());
            a.setGradeFailures(0);
            return true;
        }));
    }

    @PreDestroy
    void stop() {
        worker.shutdownNow();
    }
}
