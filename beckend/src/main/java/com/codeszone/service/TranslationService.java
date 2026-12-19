package com.codeszone.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.util.HtmlUtils;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Translates UI strings from English into other languages using the
 * Google Cloud Translation API (Basic / v2).
 *
 * The API key stays on the server (never sent to the browser) and every
 * translated string is cached in memory, so each text is only billed once per
 * language until the server restarts.
 */
@Service
public class TranslationService {

    private static final String ENDPOINT = "https://translation.googleapis.com/language/translate/v2";
    private static final int BATCH_SIZE = 100; // Google allows up to 128 strings per request

    // {name} style placeholders must survive translation untouched.
    private static final Pattern PLACEHOLDER = Pattern.compile("\\{[A-Za-z0-9_]+}");
    private static final Pattern SPAN_TAGS = Pattern.compile("</?span[^>]*>");

    /** Target languages the API will accept (every language in the frontend list except English and Hindi, which are hand-written). */
    public static final Set<String> SUPPORTED_TARGETS = Set.of(
            "mr", "gu", "bn", "ta", "te", "kn", "ml", "pa", "ur", "ne",
            "or", "as", "si", "sa", "sd", "mai", "doi", "gom", "es", "fr",
            "de", "pt", "it", "nl", "ru", "uk", "pl", "cs", "sk", "sl",
            "hr", "sr", "bs", "bg", "ro", "hu", "el", "tr", "sv", "da",
            "no", "fi", "is", "et", "lv", "lt", "sq", "mk", "be", "ca",
            "gl", "eu", "ga", "cy", "mt", "lb", "ar", "he", "fa", "ku",
            "ckb", "ps", "yi", "ug", "dv", "az", "ka", "hy", "kk", "uz",
            "ky", "tg", "tk", "mn", "tt", "ja", "ko", "zh-CN", "zh-TW", "th",
            "vi", "id", "ms", "tl", "jv", "su", "my", "km", "lo", "ceb",
            "sw", "am", "ha", "yo", "ig", "zu", "xh", "af"
    );

    /** App language code -> the code the Google v2 API expects, where they differ (Hebrew is still "iw" there). */
    private static final Map<String, String> API_CODES = Map.of("he", "iw");

    private final RestClient client;
    private final String apiKey;

    // key = targetLanguage + "\u0000" + english text
    private final Map<String, String> cache = new ConcurrentHashMap<>();

    public TranslationService(@Value("${google.translate.api-key:}") String apiKey) {
        // Created directly (not injected): Spring Boot 4 only auto-configures RestClient.Builder
        // when the separate restclient starter is on the classpath.
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(
                HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build());
        factory.setReadTimeout(Duration.ofSeconds(15));
        this.client = RestClient.builder().requestFactory(factory).build();
        this.apiKey = apiKey == null ? "" : apiKey.trim();
    }

    /**
     * Always true: with an API key the official Cloud Translation API is used, without one the free
     * (unofficial, no key, no card) Google Translate web endpoint is used instead.
     */
    public boolean isConfigured() {
        return true;
    }

    /** "google-cloud-api" (official, needs key + billing) or "free-web-endpoint" (no key). */
    public String mode() {
        return apiKey.isEmpty() ? "free-web-endpoint" : "google-cloud-api";
    }

    /** Translates every value of {@code texts} (English) into {@code target}, keeping the keys. */
    public Map<String, String> translate(String target, Map<String, String> texts) {
        if (!isConfigured()) {
            throw new TranslationException("Google Translate API key is not configured on the server.", null);
        }

        // Only send texts we have not translated before.
        Set<String> missing = new LinkedHashSet<>();
        for (String text : texts.values()) {
            if (text != null && !text.isBlank() && !cache.containsKey(cacheKey(target, text))) {
                missing.add(text);
            }
        }

        List<String> pending = new ArrayList<>(missing);
        for (int i = 0; i < pending.size(); i += BATCH_SIZE) {
            List<String> batch = pending.subList(i, Math.min(i + BATCH_SIZE, pending.size()));
            List<String> translated = apiKey.isEmpty() ? callFree(target, batch) : callGoogle(target, batch);
            for (int j = 0; j < batch.size(); j++) {
                cache.put(cacheKey(target, batch.get(j)), translated.get(j));
            }
        }

        Map<String, String> result = new LinkedHashMap<>();
        for (Map.Entry<String, String> e : texts.entrySet()) {
            String text = e.getValue();
            result.put(e.getKey(), text == null ? "" : cache.getOrDefault(cacheKey(target, text), text));
        }
        return result;
    }

    @SuppressWarnings("unchecked")
    private List<String> callGoogle(String target, List<String> batch) {
        List<String> encoded = new ArrayList<>(batch.size());
        for (String text : batch) {
            encoded.add(protect(text));
        }

        Map<String, Object> body = new HashMap<>();
        body.put("q", encoded);
        body.put("source", "en");
        body.put("target", API_CODES.getOrDefault(target, target));
        body.put("format", "html");

        Map<String, Object> response;
        try {
            response = client.post()
                    .uri(ENDPOINT)
                    .header("X-Goog-Api-Key", apiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});
        } catch (RestClientException ex) {
            throw new TranslationException("Google Translate request failed: " + ex.getMessage(), ex);
        }

        try {
            Map<String, Object> data = (Map<String, Object>) response.get("data");
            List<Map<String, Object>> items = (List<Map<String, Object>>) data.get("translations");
            if (items == null || items.size() != batch.size()) {
                throw new TranslationException("Unexpected response from Google Translate.", null);
            }
            List<String> out = new ArrayList<>(items.size());
            for (Map<String, Object> item : items) {
                out.add(restore(String.valueOf(item.get("translatedText"))));
            }
            return out;
        } catch (ClassCastException | NullPointerException ex) {
            throw new TranslationException("Unexpected response from Google Translate.", ex);
        }
    }

    // ---------------------------------------------------------------- free mode (no API key)

    private static final int FREE_THREADS = 6;

    /** Translates each text with the free web endpoint, a few requests at a time. */
    private List<String> callFree(String target, List<String> batch) {
        String tl = API_CODES.getOrDefault(target, target);
        ExecutorService pool = Executors.newFixedThreadPool(FREE_THREADS);
        try {
            List<CompletableFuture<String>> futures = new ArrayList<>();
            for (String text : batch) {
                futures.add(CompletableFuture.supplyAsync(() -> freeOne(tl, text), pool));
            }
            List<String> out = new ArrayList<>(batch.size());
            for (CompletableFuture<String> f : futures) {
                out.add(f.join());
            }
            return out;
        } catch (CompletionException ex) {
            if (ex.getCause() instanceof TranslationException te) throw te;
            throw new TranslationException("Free translation failed: " + ex.getMessage(), ex);
        } finally {
            pool.shutdownNow();
        }
    }

    @SuppressWarnings("unchecked")
    private String freeOne(String tl, String text) {
        if (text == null || text.isBlank()) return text == null ? "" : text;

        // {name} placeholders are swapped for neutral tokens so they survive translation.
        List<String> placeholders = new ArrayList<>();
        Matcher m = PLACEHOLDER.matcher(text);
        StringBuilder masked = new StringBuilder();
        while (m.find()) {
            placeholders.add(m.group());
            m.appendReplacement(masked, "XQ" + (placeholders.size() - 1) + "X");
        }
        m.appendTail(masked);

        URI uri = URI.create("https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&dt=t"
                + "&tl=" + URLEncoder.encode(tl, StandardCharsets.UTF_8)
                + "&q=" + URLEncoder.encode(masked.toString(), StandardCharsets.UTF_8));

        Exception last = null;
        for (int attempt = 1; attempt <= 3; attempt++) {
            try {
                List<Object> root = client.get()
                        .uri(uri)
                        .header("User-Agent", "Mozilla/5.0")
                        .retrieve()
                        .body(new ParameterizedTypeReference<List<Object>>() {});
                StringBuilder result = new StringBuilder();
                for (Object sentence : (List<Object>) root.get(0)) {
                    Object piece = ((List<Object>) sentence).get(0);
                    if (piece != null) result.append(piece);
                }
                String translated = result.toString();
                for (int i = 0; i < placeholders.size(); i++) {
                    translated = translated.replaceAll("(?i)X\\s*Q\\s*" + i + "\\s*X",
                            Matcher.quoteReplacement(placeholders.get(i)));
                }
                return translated;
            } catch (RestClientException | ClassCastException | NullPointerException | IndexOutOfBoundsException ex) {
                last = ex;
                try {
                    Thread.sleep(400L * attempt);
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                    break;
                }
            }
        }
        throw new TranslationException("Free Google Translate request failed: "
                + (last == null ? "unknown error" : last.getMessage()), last);
    }

    /** Escapes the text for format=html and marks {placeholders} as "do not translate". */
    private String protect(String text) {
        String escaped = HtmlUtils.htmlEscape(text);
        return PLACEHOLDER.matcher(escaped).replaceAll(m -> "<span translate=\"no\">" + m.group() + "</span>");
    }

    /** Reverses {@link #protect(String)} on Google's answer. */
    private String restore(String translated) {
        return HtmlUtils.htmlUnescape(SPAN_TAGS.matcher(translated).replaceAll(""));
    }

    private static String cacheKey(String target, String text) {
        return target + "\u0000" + text;
    }

    public static class TranslationException extends RuntimeException {
        public TranslationException(String message, Throwable cause) {
            super(message, cause);
        }
    }
}
