package com.codeszone.service;

import com.codeszone.service.EmailTemplates.*;
import com.codeszone.service.InvitationRules.Access;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.Instant;
import java.util.HashSet;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

class InvitationRulesTest {

    private static final Instant NOW = Instant.parse("2026-12-04T00:00:00Z");

    @Test
    void tokens() {
        Set<String> seen = new HashSet<>();
        for (int i = 0; i < 1000; i++) {
            String t = InvitationRules.newToken();
            assertTrue(InvitationRules.looksLikeToken(t));
            assertTrue(seen.add(t));
            assertTrue(InvitationRules.hash(t).length() == 64 && !InvitationRules.hash(t).contains(t));
        }
        assertFalse(InvitationRules.looksLikeToken("short"));
        assertFalse(InvitationRules.looksLikeToken(null));
    }

    @Test
    void retriesAndReminders() {
        assertTrue(InvitationRules.retryDelay(1).equals(Duration.ofMinutes(1)));
        assertNull(InvitationRules.retryDelay(5));
        assertTrue(InvitationRules.reminders(NOW.plus(Duration.ofDays(3)), NOW).size() == 2);
        assertTrue(InvitationRules.reminders(NOW.plus(Duration.ofHours(5)), NOW).keySet().equals(Set.of("REM1")));
        assertTrue(InvitationRules.reminders(NOW.plus(Duration.ofMinutes(30)), NOW).isEmpty());
        assertFalse(InvitationRules.reminderStillUseful("REM24", NOW.plus(Duration.ofHours(1)), NOW));
        assertTrue(InvitationRules.reminderStillUseful("REM1", NOW.plus(Duration.ofMinutes(10)), NOW));
        assertFalse(InvitationRules.reminderStillUseful("REM1", NOW, NOW));
    }

    @Test
    void access() {
        Instant later = NOW.plusSeconds(60);
        assertTrue(InvitationRules.access(null, later, NOW, "a@x.com", "A@x.com", null, 1L) == Access.OK);
        assertTrue(InvitationRules.access(null, later, NOW, "a@x.com", "a@x.com", 1L, 1L) == Access.OK);
        assertTrue(InvitationRules.access(null, later, NOW, "a@x.com", "b@x.com", null, 2L) == Access.WRONG_ACCOUNT);
        assertTrue(InvitationRules.access(NOW, later, NOW, "a@x.com", "a@x.com", null, 1L) == Access.REVOKED);
        assertTrue(InvitationRules.access(null, NOW, NOW, "a@x.com", "a@x.com", null, 1L) == Access.EXPIRED);
        assertTrue(InvitationRules.access(null, later, NOW, "a@x.com", "a@x.com", 2L, 1L) == Access.USED_BY_OTHER);
    }

    @Test
    void templates() {
        Data d = new Data("Asha", "Java\r\nBcc: x@y.com", "Org", "10 Jan 2027", "10:00", "12:00", "Asia/Kolkata", 60,
                "Be on time", "http://localhost:5173/join#token=abc", "80%");
        for (Type type : Type.values()) {
            Mail m = EmailTemplates.render(type, d);
            assertFalse(m.subject().contains("\n"));
            for (String part : new String[]{"Asha", "Org", "10 Jan 2027", "10:00", "12:00", "60 minutes"}) assertTrue(m.body().contains(part), type + " " + part);
            assertTrue(m.body().contains("#token=abc") == EmailTemplates.needsLink(type), type.name());
            assertTrue(m.body().contains("Be on time") == EmailTemplates.needsLink(type), type.name());
        }
    }
}
