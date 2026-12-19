package com.codeszone.service;

import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import java.util.Locale;

/** Checks uploaded verification documents by content, not only by name or the browser's content type. */
public final class DocumentValidator {

    public static final int MAX_BYTES = 5 * 1024 * 1024;
    private static final long MAX_PIXELS = 40_000_000L;
    private static final String[] RISKY_PDF = {"/JavaScript", "/JS", "/Launch", "/EmbeddedFile", "/OpenAction", "/XFA"};

    private DocumentValidator() {
    }

    /** Returns the verified content type, or throws IllegalArgumentException with a message for the user. */
    public static String validate(String filename, byte[] data) {
        if (data == null || data.length == 0) throw new IllegalArgumentException("The file is empty.");
        if (data.length > MAX_BYTES) throw new IllegalArgumentException("Each file must be 5 MB or smaller.");
        String name = filename == null ? "" : filename.toLowerCase(Locale.ROOT);
        if (name.endsWith(".pdf")) return pdf(data);
        if (name.endsWith(".png")) return image(data, "png", "image/png");
        if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return image(data, "jpeg", "image/jpeg");
        throw new IllegalArgumentException("Only PDF, JPG and PNG files are allowed.");
    }

    private static String pdf(byte[] data) {
        String text = new String(data, StandardCharsets.ISO_8859_1);
        if (!text.startsWith("%PDF-") || text.lastIndexOf("%%EOF") < text.length() - 2048) {
            throw new IllegalArgumentException("The file is not a valid PDF.");
        }
        for (String marker : RISKY_PDF) {
            if (containsName(text, marker)) {
                throw new IllegalArgumentException("PDFs with scripts, automatic actions or attachments are not allowed. Print it to a new PDF and upload that.");
            }
        }
        return "application/pdf";
    }

    private static boolean containsName(String text, String name) {
        for (int i = text.indexOf(name); i >= 0; i = text.indexOf(name, i + 1)) {
            int end = i + name.length();
            if (end >= text.length() || !Character.isLetterOrDigit(text.charAt(end))) return true;
        }
        return false;
    }

    private static String image(byte[] data, String format, String contentType) {
        try (ImageInputStream in = ImageIO.createImageInputStream(new ByteArrayInputStream(data))) {
            Iterator<ImageReader> readers = ImageIO.getImageReaders(in);
            if (!readers.hasNext()) throw new IllegalArgumentException("The file is not a valid image.");
            ImageReader reader = readers.next();
            try {
                reader.setInput(in);
                if (!reader.getFormatName().equalsIgnoreCase(format)) {
                    throw new IllegalArgumentException("The file content does not match its extension.");
                }
                // size is checked from the header before the pixels are decoded
                if ((long) reader.getWidth(0) * reader.getHeight(0) > MAX_PIXELS) {
                    throw new IllegalArgumentException("The image dimensions are too large.");
                }
                reader.read(0);
            } finally {
                reader.dispose();
            }
            return contentType;
        } catch (IllegalArgumentException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalArgumentException("The file is not a valid image.");
        }
    }
}
