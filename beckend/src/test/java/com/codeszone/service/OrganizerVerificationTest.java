package com.codeszone.service;

import com.codeszone.entity.ApplicationStatus;
import org.junit.jupiter.api.Test;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;

import static com.codeszone.entity.ApplicationStatus.*;
import static org.junit.jupiter.api.Assertions.*;

class OrganizerVerificationTest {

    private static byte[] image(String format) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(10, 10, BufferedImage.TYPE_INT_RGB), format, out);
        return out.toByteArray();
    }

    private static void rejected(String name, byte[] data) {
        assertThrows(IllegalArgumentException.class, () -> DocumentValidator.validate(name, data));
    }

    @Test
    void acceptsValidFiles() throws Exception {
        assertEquals("application/pdf", DocumentValidator.validate("a.pdf", "%PDF-1.4\nx\n%%EOF".getBytes()));
        assertEquals("image/png", DocumentValidator.validate("a.PNG", image("png")));
        assertEquals("image/jpeg", DocumentValidator.validate("a.jpg", image("jpg")));
    }

    @Test
    void rejectsUnsafeFiles() throws Exception {
        rejected("a.pdf", "MZ".getBytes());
        rejected("a.pdf", "%PDF-1.4\n/JS (x)\n%%EOF".getBytes());
        rejected("a.jpg", image("png"));
        rejected("a.exe", image("png"));
        rejected("a.pdf", new byte[0]);
        rejected("a.pdf", new byte[DocumentValidator.MAX_BYTES + 1]);
    }

    @Test
    void workflowRules() {
        assertTrue(OrganizerRules.canSubmit(null));
        for (ApplicationStatus s : ApplicationStatus.values()) {
            assertEquals(s == RESUBMISSION_REQUESTED, OrganizerRules.canSubmit(s));
            assertEquals(s == APPROVED, OrganizerRules.canCreateAssessments(s, true));
        }
        assertTrue(OrganizerRules.canDecide(PENDING, APPROVED));
        assertTrue(OrganizerRules.canDecide(APPROVED, REVOKED));
        assertFalse(OrganizerRules.canDecide(REJECTED, APPROVED));
        assertFalse(OrganizerRules.canWithdraw(REJECTED));
        assertFalse(OrganizerRules.canCreateAssessments(APPROVED, false));
    }
}
