package com.codeszone.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.*;

/** Token, retry, reminder and link-access rules. */
public final class InvitationRules {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final List<Duration> RETRIES = List.of(Duration.ofMinutes(1), Duration.ofMinutes(5),
            Duration.ofMinutes(30), Duration.ofHours(2));

    public enum Access { OK, REVOKED, EXPIRED, WRONG_ACCOUNT, USED_BY_OTHER }

    private InvitationRules() {
    }

    /** 256 random bits, URL safe. Only its hash is ever stored. */
    public static String newToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public static boolean looksLikeToken(String token) {
        return token != null && token.matches("[A-Za-z0-9_-]{43}");
    }

    public static String hash(String token) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    /** Wait before the next try, or null when no more retries are allowed. */
    public static Duration retryDelay(int attemptsMade) {
        return attemptsMade >= 1 && attemptsMade <= RETRIES.size() ? RETRIES.get(attemptsMade - 1) : null;
    }

    /** Reminder name to send time; times already past are left out. */
    public static Map<String, Instant> reminders(Instant start, Instant now) {
        Map<String, Instant> result = new LinkedHashMap<>();
        Instant day = start.minus(Duration.ofHours(24));
        Instant hour = start.minus(Duration.ofHours(1));
        if (day.isAfter(now)) result.put("REM24", day);
        if (hour.isAfter(now)) result.put("REM1", hour);
        return result;
    }

    /** A late reminder (for example after server downtime) is dropped instead of sent at a misleading time. */
    public static boolean reminderStillUseful(String name, Instant start, Instant now) {
        Instant deadline = "REM24".equals(name) ? start.minus(Duration.ofHours(2)) : start;
        return now.isBefore(deadline);
    }

    public static Access access(Instant revokedAt, Instant expiresAt, Instant now, String invitedEmail,
                                String userEmail, Long boundUserId, Long userId) {
        if (userEmail == null || !userEmail.trim().equalsIgnoreCase(invitedEmail)) return Access.WRONG_ACCOUNT;
        if (revokedAt != null) return Access.REVOKED;
        if (!now.isBefore(expiresAt)) return Access.EXPIRED;
        if (boundUserId != null && !boundUserId.equals(userId)) return Access.USED_BY_OTHER;
        return Access.OK;
    }
}
