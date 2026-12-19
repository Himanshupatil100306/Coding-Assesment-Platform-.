package com.codeszone.service;

import com.codeszone.entity.SubmissionStatus;
import com.codeszone.entity.TestCase;
import com.codeszone.judge.CodeRunner;
import com.codeszone.judge.CodeRunner.ExecResult;
import com.codeszone.judge.CodeRunner.Prepared;
import com.codeszone.judge.SandboxClient;
import com.codeszone.judge.SandboxProtocol;
import com.codeszone.repository.ProblemRepository;
import org.springframework.beans.factory.annotation.Value;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.function.IntFunction;

/**
 * Judges a submission for real: compiles the code (so syntax errors are reported as a
 * COMPILATION_ERROR), runs it against the problem's test cases (stdin -> stdout) and compares
 * the output with the expected output.
 *
 * "Run"    = sample (visible) test cases only, runs all of them, nothing is saved.
 * "Submit" = every test case including hidden ones, stops at the first failure, saved by the controller.
 */
@Service
public class JudgeService {

    public enum Kind { JUDGED, PROBLEM_NOT_FOUND, NO_TEST_CASES, UNAVAILABLE }

    public record Outcome(Kind kind, SubmissionStatus status, String compileError, String detail,
                          long timeMs, int passed, int total, int failedAt,
                          List<Map<String, Object>> testResults) {
        static Outcome of(Kind kind, String detail) {
            return new Outcome(kind, null, null, detail, 0, 0, 0, 0, List.of());
        }
    }

    private record CaseData(int number, String input, String expected, boolean visible) {}

    private static final int MAX_SHOWN_CHARS = 2_000;

    private final ProblemRepository problemRepository;
    private final TransactionTemplate readOnlyTx;
    private final CodeRunner runner;
    private final Semaphore slots;

    private final SandboxClient sandbox;
    // development only: when the isolated service is not set up, exams run code on this machine like contests do
    private final boolean allowLocal;
    private static final Logger log = LoggerFactory.getLogger(JudgeService.class);

    public JudgeService(ProblemRepository problemRepository,
                        @Value("${sandbox.url:${SANDBOX_URL:}}") String sandboxUrl,
                        @Value("${sandbox.token:${SANDBOX_TOKEN:}}") String sandboxToken,
                        PlatformTransactionManager txManager,
                        @Value("${judge.python-cmd:python}") String pythonCmd,
                        @Value("${judge.node-cmd:node}") String nodeCmd,
                        @Value("${judge.gpp-cmd:g++}") String gppCmd,
                        @Value("${judge.rustc-cmd:rustc}") String rustcCmd,
                        @Value("${judge.dotnet-cmd:dotnet}") String dotnetCmd,
                        @Value("${judge.dotnet-framework:net8.0}") String dotnetFramework,
                        @Value("${judge.compile-timeout-ms:30000}") long compileTimeoutMs,
                        @Value("${judge.run-timeout-ms:6000}") long runTimeoutMs,
                        @Value("${judge.max-output-bytes:65536}") int maxOutputBytes,
                        @Value("${judge.max-concurrent:4}") int maxConcurrent,
                        @Value("${sandbox.allow-local:${SANDBOX_ALLOW_LOCAL:false}}") boolean allowLocal) {
        this.problemRepository = problemRepository;
        this.readOnlyTx = new TransactionTemplate(txManager);
        this.readOnlyTx.setReadOnly(true);
        this.runner = new CodeRunner(new CodeRunner.Config(pythonCmd, nodeCmd, gppCmd, rustcCmd, dotnetCmd,
                dotnetFramework, compileTimeoutMs, runTimeoutMs, maxOutputBytes));
        this.slots = new Semaphore(Math.max(1, maxConcurrent));
        this.sandbox = new SandboxClient(sandboxUrl, sandboxToken);
        this.allowLocal = allowLocal;
        if (allowLocal && !sandbox.configured()) {
            log.warn("SANDBOX_ALLOW_LOCAL is on: exam code runs directly on this machine. Use this for development only.");
        }
    }

    public Outcome judge(Long problemId, String language, String code, boolean submit) {
        return judge(problemId, language, code, submit, submit);
    }

    /**
     * stopAtFirstFailure = false judges every test case even after a failure, so the number of passed
     * test cases is known (competitions use it to award points for partly correct solutions).
     */
    public Outcome judge(Long problemId, String language, String code, boolean submit, boolean stopAtFirstFailure) {
        List<CaseData> cases = loadCases(problemId, submit);
        if (cases == null) return Outcome.of(Kind.PROBLEM_NOT_FOUND, null);
        if (cases.isEmpty()) return Outcome.of(Kind.NO_TEST_CASES, null);

        boolean acquired;
        try {
            acquired = slots.tryAcquire(20, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return Outcome.of(Kind.UNAVAILABLE, "The request was interrupted. Please try again.");
        }
        if (!acquired) {
            return Outcome.of(Kind.UNAVAILABLE, "The judge is busy right now. Please try again in a moment.");
        }
        try {
            return judgeCases(language, code, cases, stopAtFirstFailure);
        } finally {
            slots.release();
        }
    }

    /**
     * Assessment exams: runs in the isolated execution service only. Each case is {input, expected}.
     * With visible = false the results carry no input, expected output or program output.
     */
    public Outcome runIsolated(String language, String code, List<String[]> samples, boolean visible,
                               int timeLimitMs, int memoryMb) {
        List<CaseData> cases = new ArrayList<>();
        for (String[] s : samples) cases.add(new CaseData(cases.size() + 1, s[0], s[1], visible));
        if (cases.isEmpty()) return Outcome.of(Kind.NO_TEST_CASES, null);
        if (useLocal()) return withSlot(() -> judgeCases(language, code, cases, false));
        SandboxProtocol.Response r = sandbox.execute(new SandboxProtocol.Request(language, code, timeLimitMs, memoryMb,
                cases.stream().map(CaseData::input).toList()));
        if (r.setupError() != null) return Outcome.of(Kind.UNAVAILABLE, r.setupError());
        if (r.compileError() != null) {
            return new Outcome(Kind.JUDGED, SubmissionStatus.COMPILATION_ERROR, r.compileError(),
                    null, 0, 0, cases.size(), 0, List.of());
        }
        if (r.notRunnable() == null && r.results().size() != cases.size()) {
            return Outcome.of(Kind.UNAVAILABLE, "The isolated runner returned an incomplete result.");
        }
        return evaluate(cases, i -> r.results().get(i), r.notRunnable(), false);
    }

    /** Runs the program once with the candidate's own input, in the isolated service. */
    public SandboxProtocol.Response runCustom(String language, String code, String input, int timeLimitMs, int memoryMb) {
        if (useLocal()) return runCustomLocally(language, code, input);
        return sandbox.execute(new SandboxProtocol.Request(language, code, timeLimitMs, memoryMb, List.of(input)));
    }

    /** True only when the developer switched local running on and no isolated service is configured. */
    private boolean useLocal() {
        return allowLocal && !sandbox.configured();
    }

    /** Same limit on parallel runs as contests, for the development-only local mode. */
    private Outcome withSlot(java.util.function.Supplier<Outcome> work) {
        try {
            if (!slots.tryAcquire(20, TimeUnit.SECONDS)) {
                return Outcome.of(Kind.UNAVAILABLE, "The judge is busy right now. Please try again in a moment.");
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return Outcome.of(Kind.UNAVAILABLE, "The request was interrupted. Please try again.");
        }
        try {
            return work.get();
        } finally {
            slots.release();
        }
    }

    private SandboxProtocol.Response runCustomLocally(String language, String code, String input) {
        try {
            if (!slots.tryAcquire(20, TimeUnit.SECONDS)) {
                return new SandboxProtocol.Response("The judge is busy right now. Please try again in a moment.", null, null, List.of());
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return new SandboxProtocol.Response("The request was interrupted. Please try again.", null, null, List.of());
        }
        try (Prepared prepared = runner.prepare(language, code)) {
            if (prepared.setupError() != null) return new SandboxProtocol.Response(prepared.setupError(), null, null, List.of());
            if (prepared.compileError() != null) return new SandboxProtocol.Response(null, prepared.compileError(), null, List.of());
            if (prepared.notRunnable() != null) return new SandboxProtocol.Response(null, null, prepared.notRunnable(), List.of());
            return new SandboxProtocol.Response(null, null, null, List.of(runner.run(prepared, input)));
        } finally {
            slots.release();
        }
    }

    private Outcome judgeCases(String language, String code, List<CaseData> cases, boolean stopAtFirstFailure) {
        try (Prepared prepared = runner.prepare(language, code)) {
            if (prepared.setupError() != null) {
                return Outcome.of(Kind.UNAVAILABLE, prepared.setupError());
            }
            if (prepared.compileError() != null) {
                return new Outcome(Kind.JUDGED, SubmissionStatus.COMPILATION_ERROR, prepared.compileError(),
                        null, 0, 0, cases.size(), 0, List.of());
            }

            return evaluate(cases, i -> runner.run(prepared, cases.get(i).input()), prepared.notRunnable(), stopAtFirstFailure);
        }
    }

    /** Compares each run with the expected output. The same rules for local and isolated execution. */
    private Outcome evaluate(List<CaseData> cases, IntFunction<ExecResult> execution, String notRunnable,
                             boolean stopAtFirstFailure) {
        List<Map<String, Object>> results = new ArrayList<>();
        SubmissionStatus finalStatus = SubmissionStatus.ACCEPTED;
        int passed = 0;
        int failedAt = 0;
        long maxMs = 0;

        for (int i = 0; i < cases.size(); i++) {
            CaseData c = cases.get(i);
            SubmissionStatus verdict;
            String actual = "";
            String error = "";
            long ms = 0;

            if (notRunnable != null) {
                verdict = SubmissionStatus.RUNTIME_ERROR;
                error = notRunnable;
            } else {
                ExecResult r = execution.apply(i);
                if (r.startError() != null) {
                    return Outcome.of(Kind.UNAVAILABLE, "Could not start your program: " + r.startError());
                }
                ms = r.timeMs();
                actual = r.stdout();
                error = r.stderr();
                if (r.timedOut()) {
                    verdict = SubmissionStatus.TIME_LIMIT_EXCEEDED;
                } else if (r.exitCode() != 0) {
                    verdict = SubmissionStatus.RUNTIME_ERROR;
                } else {
                    verdict = sameOutput(actual, c.expected()) ? SubmissionStatus.ACCEPTED : SubmissionStatus.WRONG_ANSWER;
                }
            }

            maxMs = Math.max(maxMs, ms);
            boolean ok = verdict == SubmissionStatus.ACCEPTED;
            if (ok) {
                passed++;
            } else if (failedAt == 0) {
                failedAt = c.number();
                finalStatus = verdict;
            }
            results.add(caseResult(c, ok, verdict, ms, actual, error));

            if (!ok && stopAtFirstFailure) break; // judging stops at the first failing test case
        }

        return new Outcome(Kind.JUDGED, finalStatus, null, null, maxMs, passed, cases.size(), failedAt, results);
    }

    private Map<String, Object> caseResult(CaseData c, boolean ok, SubmissionStatus verdict, long ms,
                                           String actual, String error) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("number", c.number());
        m.put("passed", ok);
        m.put("verdict", verdict.name());
        m.put("timeMs", ms);
        m.put("visible", c.visible());
        // Hidden test cases never reveal their input, expected output or your output.
        if (c.visible()) {
            m.put("input", c.input());
            m.put("expectedOutput", c.expected());
            m.put("actualOutput", truncate(actual));
            if (!ok && error != null && !error.isBlank()) {
                m.put("error", truncate(error));
            }
        }
        return m;
    }

    /** Test cases sorted by id and numbered 1..n. Returns null when the problem does not exist. */
    private List<CaseData> loadCases(Long problemId, boolean includeHidden) {
        return readOnlyTx.execute(status -> {
            Optional<List<CaseData>> loaded = problemRepository.findById(problemId).map(problem -> {
                List<TestCase> sorted = new ArrayList<>(problem.getTestCases());
                sorted.sort(Comparator.comparing(TestCase::getId, Comparator.nullsLast(Comparator.naturalOrder())));
                List<CaseData> out = new ArrayList<>();
                for (TestCase tc : sorted) {
                    if (includeHidden || tc.isVisible()) {
                        out.add(new CaseData(out.size() + 1, tc.getInput(), tc.getExpectedOutput(), tc.isVisible()));
                    }
                }
                return out;
            });
            return loaded.orElse(null);
        });
    }

    /** Ignores line-ending differences and trailing spaces / trailing blank lines. */
    private static boolean sameOutput(String actual, String expected) {
        return normalize(actual).equals(normalize(expected));
    }

    private static String normalize(String s) {
        if (s == null) return "";
        String[] lines = s.replace("\r\n", "\n").replace('\r', '\n').split("\n", -1);
        StringBuilder sb = new StringBuilder();
        for (String line : lines) {
            sb.append(line.stripTrailing()).append('\n');
        }
        return sb.toString().stripTrailing();
    }

    private static String truncate(String s) {
        if (s == null) return "";
        return s.length() <= MAX_SHOWN_CHARS ? s : s.substring(0, MAX_SHOWN_CHARS) + "\n... (truncated)";
    }
}
