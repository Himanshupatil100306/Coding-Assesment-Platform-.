package com.codeszone.service;

import com.codeszone.dto.QuestionRequest;
import com.codeszone.entity.BankQuestion;
import com.codeszone.entity.Problem;
import com.codeszone.entity.QuestionType;
import com.codeszone.entity.TestCase;
import com.codeszone.entity.User;
import com.codeszone.repository.AssessmentQuestionLinkRepository;
import com.codeszone.repository.BankQuestionRepository;
import com.codeszone.repository.ProblemRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.*;

/**
 * The organizer's private question bank. Every method requires an approved organizer and every lookup
 * is by question ID AND owner, so answers are only ever returned to the person who wrote them.
 */
@Service
@RequiredArgsConstructor
public class QuestionBankService {

    private static final int MAX_QUESTIONS = 2000;
    private static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    private final BankQuestionRepository questions;
    private final ProblemRepository problems;
    private final AssessmentQuestionLinkRepository links;
    private final OrganizerService organizers;
    private final JsonMapper json;
    private final SecureRandom random = new SecureRandom();

    @Transactional(readOnly = true)
    public Map<String, Object> list(String email, String search, String difficulty, String language, String type, String category) {
        User user = approved(email);
        Set<String> categories = new TreeSet<>(String.CASE_INSENSITIVE_ORDER);
        List<Map<String, Object>> found = new ArrayList<>();
        for (BankQuestion q : questions.findByOwnerIdOrderByIdDesc(user.getId())) {
            if (q.getCategory() != null) categories.add(q.getCategory());
            if (QuestionRules.matches(search, difficulty, language, type, category,
                    q.getTitle(), content(q).description(), q.getDifficulty().name(), languagesOf(q),
                    q.getType().name(), q.getCategory())) {
                found.add(summary(q));
            }
        }
        return Map.of("questions", found, "categories", categories);
    }

    /** Full question with answers, for its owner. */
    @Transactional(readOnly = true)
    public Map<String, Object> get(String email, String publicId) {
        BankQuestion q = own(approved(email), publicId);
        Map<String, Object> m = summary(q);
        m.put("timeLimitSeconds", q.getTimeLimitSeconds());
        m.put("content", content(q));
        return m;
    }

    /** Exactly what a candidate would be allowed to see. */
    @Transactional(readOnly = true)
    public Map<String, Object> preview(String email, String publicId) {
        BankQuestion q = own(approved(email), publicId);
        return QuestionRules.candidateView(q.getType().name(), q.getTitle(), q.getDifficulty().name(), q.getMarks(),
                q.getNegativeMarks(), q.getTimeLimitSeconds(), content(q));
    }

    @Transactional
    public Map<String, Object> create(String email, QuestionRequest request) {
        User user = approved(email);
        if (questions.countByOwnerId(user.getId()) >= MAX_QUESTIONS) {
            throw new OrganizerException(409, "BANK_FULL", "Your question bank is full (" + MAX_QUESTIONS + " questions).");
        }
        BankQuestion q = new BankQuestion();
        q.setOwnerId(user.getId());
        q.setPublicId(newPublicId());
        q.setCreatedAt(Instant.now());
        return save(q, request);
    }

    @Transactional
    public Map<String, Object> update(String email, String publicId, QuestionRequest request) {
        return save(own(approved(email), publicId), request);
    }

    /** Published assessments keep their own copy, so only drafts block deletion. */
    @Transactional
    public void delete(String email, String publicId) {
        BankQuestion q = own(approved(email), publicId);
        if (links.countDraftUses(q.getId()) > 0) {
            throw new OrganizerException(409, "QUESTION_IN_DRAFT", "This question is used in a draft assessment. Remove it from the draft first.");
        }
        questions.delete(q);
    }

    /**
     * Copies the public practice problems into this organizer's own bank. The bank keeps its own copy, so editing
     * one never changes practice, and running it again only adds problems that are not in the bank yet.
     */
    @Transactional
    public Map<String, Object> importProblems(String email) {
        User user = approved(email);
        Set<String> have = new HashSet<>();
        for (BankQuestion q : questions.findByOwnerIdOrderByIdDesc(user.getId())) have.add(q.getTitle().trim().toLowerCase(Locale.ROOT));
        long total = questions.countByOwnerId(user.getId());
        int added = 0, already = 0;
        List<String> skipped = new ArrayList<>();
        for (Problem p : problems.findAll(Sort.by("id"))) {
            String title = p.getTitle().trim();
            if (title.length() > 150) title = title.substring(0, 150).trim();
            if (have.contains(title.toLowerCase(Locale.ROOT))) {
                already++;
                continue;
            }
            QuestionRequest request = fromProblem(p, title);
            if (request == null || total + added >= MAX_QUESTIONS) {
                skipped.add(p.getTitle());
                continue;
            }
            BankQuestion q = new BankQuestion();
            q.setOwnerId(user.getId());
            q.setPublicId(newPublicId());
            q.setCreatedAt(Instant.now());
            try {
                save(q, request);
            } catch (AssessmentValidationException e) { // nothing was written for this one
                skipped.add(p.getTitle());
                continue;
            }
            have.add(title.toLowerCase(Locale.ROOT));
            added++;
        }
        return Map.of("added", added, "alreadyInBank", already, "skipped", skipped);
    }

    /** Null when the problem has no test cases, because it could not be marked. */
    private static QuestionRequest fromProblem(Problem p, String title) {
        List<TestCase> cases = p.getTestCases();
        if (cases == null || cases.isEmpty()) return null;
        List<QuestionRules.Case> all = cases.stream().map(c -> new QuestionRules.Case(c.getInput(), c.getExpectedOutput())).toList();
        List<QuestionRules.Case> sample = cases.stream().filter(TestCase::isVisible)
                .map(c -> new QuestionRules.Case(c.getInput(), c.getExpectedOutput())).toList();
        List<QuestionRules.Case> hidden = cases.stream().filter(c -> !c.isVisible())
                .map(c -> new QuestionRules.Case(c.getInput(), c.getExpectedOutput())).toList();
        if (sample.isEmpty()) sample = List.of(all.get(0));
        if (hidden.isEmpty()) hidden = all; // every test case also counts when marking

        Map<String, String> starter = new LinkedHashMap<>();
        addStarter(starter, "java", p.getJavaStarterCode());
        addStarter(starter, "python", p.getPythonStarterCode());
        addStarter(starter, "cpp", p.getCppStarterCode());
        addStarter(starter, "javascript", p.getJavascriptStarterCode());
        List<String> languages = starter.isEmpty() ? List.of("java", "python", "cpp", "javascript") : new ArrayList<>(starter.keySet());

        QuestionRules.Content content = new QuestionRules.Content(p.getDescription(), "", List.of(), "",
                "Read the input as shown in the sample cases.", "Print the result as shown in the sample cases.",
                "See the problem statement.", sample, hidden, languages, starter, 2000, 256,
                "", "", "", "", "", "");
        String difficulty = p.getDifficulty().name();
        String tag = p.getTopicTags() == null || p.getTopicTags().isEmpty() ? null : p.getTopicTags().get(0);

        QuestionRequest r = new QuestionRequest();
        r.setType(QuestionType.CODING);
        r.setTitle(title);
        r.setCategory(tag == null ? "Practice problems" : "Data Structures and Algorithms \u2013 " + pretty(tag));
        r.setDifficulty(p.getDifficulty());
        r.setMarks("EASY".equals(difficulty) ? 10 : "MEDIUM".equals(difficulty) ? 20 : 30);
        r.setNegativeMarks(BigDecimal.ZERO);
        r.setContent(content);
        return r;
    }

    private static void addStarter(Map<String, String> starter, String language, String code) {
        if (code != null && !code.isBlank()) starter.put(language, code);
    }

    /** ARRAY -> Array, DYNAMIC_PROGRAMMING -> Dynamic Programming. */
    private static String pretty(String tag) {
        StringBuilder b = new StringBuilder();
        for (String word : tag.trim().toLowerCase(Locale.ROOT).split("[_\\s]+")) {
            if (word.isEmpty()) continue;
            if (b.length() > 0) b.append(' ');
            b.append(Character.toUpperCase(word.charAt(0))).append(word.substring(1));
        }
        return b.toString();
    }

    private Map<String, Object> save(BankQuestion q, QuestionRequest r) {
        QuestionRules.Content content = QuestionRules.clean(r.getType().name(), r.getContent());
        BigDecimal negative = r.getNegativeMarks() == null ? BigDecimal.ZERO : r.getNegativeMarks();
        Map<String, String> errors = QuestionRules.errors(r.getType().name(), r.getTitle(),
                r.getDifficulty() == null ? null : r.getDifficulty().name(), r.getMarks(), negative,
                r.getTimeLimitSeconds(), content);
        if (negative.stripTrailingZeros().scale() > 2) errors.put("negativeMarks", "Use at most two decimal places");
        if (!errors.isEmpty()) throw new AssessmentValidationException(errors);
        q.setType(r.getType());
        q.setTitle(r.getTitle().trim());
        q.setCategory(r.getCategory() == null || r.getCategory().isBlank() ? null : r.getCategory().trim());
        q.setDifficulty(r.getDifficulty());
        q.setMarks(r.getMarks());
        q.setNegativeMarks(negative);
        q.setTimeLimitSeconds(r.getTimeLimitSeconds());
        q.setLanguages(String.join(",", content.languages()));
        q.setContentJson(json.writeValueAsString(content));
        q.setUpdatedAt(Instant.now());
        return summary(questions.saveAndFlush(q));
    }

    private QuestionRules.Content content(BankQuestion q) {
        return json.readValue(q.getContentJson(), QuestionRules.Content.class);
    }

    private static List<String> languagesOf(BankQuestion q) {
        return q.getLanguages() == null || q.getLanguages().isEmpty() ? List.of() : List.of(q.getLanguages().split(","));
    }

    private static Map<String, Object> summary(BankQuestion q) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", q.getPublicId());
        m.put("type", q.getType());
        m.put("title", q.getTitle());
        m.put("category", q.getCategory());
        m.put("difficulty", q.getDifficulty());
        m.put("marks", q.getMarks());
        m.put("negativeMarks", q.getNegativeMarks());
        m.put("languages", languagesOf(q));
        return m;
    }

    private User approved(String email) {
        organizers.requireApprovedOrganizer(email);
        return organizers.requireUser(email);
    }

    private BankQuestion own(User user, String publicId) {
        return questions.findByPublicIdAndOwnerId(publicId, user.getId())
                .orElseThrow(() -> new OrganizerException(404, "NOT_FOUND", "Question not found."));
    }

    private String newPublicId() {
        String id;
        do {
            StringBuilder sb = new StringBuilder("QST-");
            for (int i = 0; i < 10; i++) sb.append(ALPHABET.charAt(random.nextInt(ALPHABET.length())));
            id = sb.toString();
        } while (questions.existsByPublicId(id));
        return id;
    }
}
