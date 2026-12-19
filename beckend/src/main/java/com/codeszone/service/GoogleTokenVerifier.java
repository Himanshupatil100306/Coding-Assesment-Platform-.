package com.codeszone.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import tools.jackson.databind.json.JsonMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Checks a Google ID token ("Continue with Google") with Google's own tokeninfo endpoint, so no extra library is
 * needed. The token is accepted only when it was issued for this app's client ID, by Google, for a verified email.
 */
@Slf4j
@Service
public class GoogleTokenVerifier {

    public record Identity(String email, String name) {
    }

    private static final Set<String> ISSUERS = Set.of("accounts.google.com", "https://accounts.google.com");
    private static final String TOKEN_INFO = "https://oauth2.googleapis.com/tokeninfo?id_token=";

    private final String clientId;
    private final JsonMapper json;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    public GoogleTokenVerifier(@Value("${google.client-id:}") String clientId, JsonMapper json) {
        this.clientId = clientId == null ? "" : clientId.trim();
        this.json = json;
    }

    public boolean configured() {
        return !clientId.isEmpty();
    }

    /**
     * @throws IllegalArgumentException when the token is not valid for this app
     * @throws IllegalStateException    when Google sign-in is not set up or Google cannot be reached
     */
    public Identity verify(String idToken) {
        if (!configured()) throw new IllegalStateException("Google sign-in is not configured on the server.");
        // A JWT only contains these characters; refusing anything else keeps the value safe inside the URL.
        if (idToken == null || idToken.length() > 4096 || !idToken.matches("[A-Za-z0-9_.\\-]+")) {
            throw new IllegalArgumentException("Invalid Google token.");
        }
        Map<?, ?> claims;
        try {
            HttpRequest request = HttpRequest.newBuilder(URI.create(TOKEN_INFO + idToken))
                    .timeout(Duration.ofSeconds(8)).GET().build();
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                log.warn("Google tokeninfo answered HTTP {}", response.statusCode());
                throw new IllegalArgumentException("Invalid Google token.");
            }
            claims = json.readValue(response.body(), Map.class);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Google sign-in is temporarily unavailable.");
        } catch (IllegalArgumentException e) {
            throw e;
        } catch (Exception e) {
            log.warn("Google token check failed: {}", e.getClass().getSimpleName());
            throw new IllegalStateException("Google sign-in is temporarily unavailable.");
        }

        String issuer = text(claims.get("iss"));
        boolean verifiedEmail = "true".equalsIgnoreCase(text(claims.get("email_verified")));
        long expires;
        try {
            expires = Long.parseLong(text(claims.get("exp")));
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Invalid Google token.");
        }
        String email = text(claims.get("email")).trim().toLowerCase(Locale.ROOT);
        if (!clientId.equals(text(claims.get("aud"))) || !ISSUERS.contains(issuer) || !verifiedEmail
                || expires <= Instant.now().getEpochSecond() || email.isEmpty() || email.length() > 254) {
            // Which check failed, never the token itself, so a wrong client ID is easy to spot in the log.
            log.warn("Google token rejected: audienceMatches={}, issuerOk={}, emailVerified={}, expired={}, hasEmail={}",
                    clientId.equals(text(claims.get("aud"))), ISSUERS.contains(issuer), verifiedEmail,
                    expires <= Instant.now().getEpochSecond(), !email.isEmpty());
            throw new IllegalArgumentException("Invalid Google token.");
        }
        String name = text(claims.get("name")).trim();
        if (name.isEmpty()) name = email.substring(0, email.indexOf('@') > 0 ? email.indexOf('@') : email.length());
        return new Identity(email, name.length() > 100 ? name.substring(0, 100) : name);
    }

    private static String text(Object value) {
        return value == null ? "" : String.valueOf(value);
    }
}
