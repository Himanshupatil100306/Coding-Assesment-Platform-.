package com.codeszone.service;

import java.awt.*;
import java.awt.geom.Ellipse2D;
import java.awt.geom.RoundRectangle2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Draws the picture at the top of each email. It is made in code and attached to the email itself, so it shows
 * even when the candidate's mail app cannot reach this server (for example while it runs on localhost).
 * Returns null if the server cannot draw images; the email is then sent without the picture.
 */
public final class EmailImages {

    private static final int W = 1200, H = 400;
    private static final Map<EmailTemplates.Type, byte[]> CACHE = new ConcurrentHashMap<>();

    private EmailImages() {
    }

    public static byte[] banner(EmailTemplates.Type type) {
        EmailTemplates.Type key = type == null ? EmailTemplates.Type.INVITATION : type;
        byte[] cached = CACHE.get(key);
        if (cached != null) return cached;
        try {
            System.setProperty("java.awt.headless", "true");
            byte[] png = draw(key);
            CACHE.put(key, png);
            return png;
        } catch (Throwable e) { // no fonts or no graphics support on this server
            return null;
        }
    }

    public static Color[] colors(EmailTemplates.Type type) {
        return switch (type) {
            case REMINDER -> new Color[]{new Color(0xF59E0B), new Color(0xEF4444)};
            case RESCHEDULED -> new Color[]{new Color(0x7C4DFF), new Color(0xDB2777)};
            case CANCELLED -> new Color[]{new Color(0xEF4444), new Color(0x7F1D1D)};
            case COMPLETED -> new Color[]{new Color(0x10B981), new Color(0x0284C7)};
            case RESULT_PUBLISHED -> new Color[]{new Color(0x10B981), new Color(0x4F46E5)};
            default -> new Color[]{new Color(0x0284C7), new Color(0x4F46E5)};
        };
    }

    private static byte[] draw(EmailTemplates.Type type) throws Exception {
        BufferedImage img = new BufferedImage(W, H, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = img.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        g.setRenderingHint(RenderingHints.KEY_STROKE_CONTROL, RenderingHints.VALUE_STROKE_PURE);

        Color[] c = colors(type);
        g.setPaint(new GradientPaint(0, 0, c[0], W, H, c[1]));
        g.fillRect(0, 0, W, H);

        // soft shapes in the background
        g.setColor(new Color(255, 255, 255, 28));
        g.fill(new Ellipse2D.Double(-120, 220, 380, 380));
        g.fill(new Ellipse2D.Double(900, -160, 420, 420));
        g.setColor(new Color(255, 255, 255, 18));
        g.fill(new Ellipse2D.Double(430, 280, 220, 220));

        // brand mark
        g.setColor(new Color(255, 255, 255, 235));
        g.fill(new RoundRectangle2D.Double(60, 48, 56, 56, 16, 16));
        g.setColor(c[0]);
        g.setFont(new Font(Font.SANS_SERIF, Font.BOLD, 24));
        g.drawString("</>", 66, 85);
        g.setColor(Color.WHITE);
        g.setFont(new Font(Font.SANS_SERIF, Font.BOLD, 40));
        g.drawString("CodeZone", 132, 90);
        g.setFont(new Font(Font.SANS_SERIF, Font.PLAIN, 22));
        g.setColor(new Color(255, 255, 255, 210));
        g.drawString("Online assessments", 134, 120);

        // large icon for this kind of email
        int cx = 250, cy = 250;
        g.setColor(new Color(255, 255, 255, 46));
        g.fill(new Ellipse2D.Double(cx - 105, cy - 105, 210, 210));
        g.setColor(new Color(255, 255, 255, 70));
        g.fill(new Ellipse2D.Double(cx - 80, cy - 80, 160, 160));
        g.setColor(Color.WHITE);
        g.setStroke(new BasicStroke(9, BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND));
        icon(g, type, cx, cy);

        // a code window
        int x = 560, y = 110, w = 540, h = 230;
        g.setColor(new Color(0, 0, 0, 40));
        g.fill(new RoundRectangle2D.Double(x + 8, y + 12, w, h, 28, 28));
        g.setColor(new Color(255, 255, 255, 245));
        g.fill(new RoundRectangle2D.Double(x, y, w, h, 28, 28));
        g.setColor(new Color(0xF1F5F9));
        g.fill(new RoundRectangle2D.Double(x, y, w, 48, 28, 28));
        g.fillRect(x, y + 24, w, 24);
        g.setColor(new Color(0xEF4444));
        g.fill(new Ellipse2D.Double(x + 24, y + 16, 16, 16));
        g.setColor(new Color(0xF59E0B));
        g.fill(new Ellipse2D.Double(x + 50, y + 16, 16, 16));
        g.setColor(new Color(0x10B981));
        g.fill(new Ellipse2D.Double(x + 76, y + 16, 16, 16));
        bar(g, x + 36, y + 80, 110, new Color(0x7C4DFF));
        bar(g, x + 160, y + 80, 190, new Color(0x94A3B8));
        bar(g, x + 70, y + 116, 150, new Color(0x0284C7));
        bar(g, x + 234, y + 116, 120, new Color(0x94A3B8));
        bar(g, x + 70, y + 152, 90, new Color(0x10B981));
        bar(g, x + 174, y + 152, 210, new Color(0x94A3B8));
        bar(g, x + 36, y + 188, 70, new Color(0xF59E0B));

        // badge on the corner of the window
        g.setColor(Color.WHITE);
        g.fill(new Ellipse2D.Double(x + w - 62, y - 34, 84, 84));
        g.setColor(c[1]);
        g.fill(new Ellipse2D.Double(x + w - 54, y - 26, 68, 68));
        g.setColor(Color.WHITE);
        g.setStroke(new BasicStroke(8, BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND));
        badge(g, type, x + w - 20, y + 8);

        g.dispose();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        javax.imageio.ImageIO.write(img, "png", out);
        return out.toByteArray();
    }

    private static void bar(Graphics2D g, int x, int y, int width, Color color) {
        g.setColor(color);
        g.fill(new RoundRectangle2D.Double(x, y, width, 14, 14, 14));
    }

    private static void icon(Graphics2D g, EmailTemplates.Type type, int cx, int cy) {
        switch (type) {
            case REMINDER -> {
                g.draw(new Ellipse2D.Double(cx - 58, cy - 58, 116, 116));
                g.drawLine(cx, cy, cx, cy - 34);
                g.drawLine(cx, cy, cx + 26, cy + 14);
            }
            case RESCHEDULED -> {
                g.draw(new RoundRectangle2D.Double(cx - 62, cy - 52, 124, 112, 20, 20));
                g.drawLine(cx - 62, cy - 18, cx + 62, cy - 18);
                g.drawLine(cx - 28, cy - 66, cx - 28, cy - 40);
                g.drawLine(cx + 28, cy - 66, cx + 28, cy - 40);
                g.fill(new Ellipse2D.Double(cx - 34, cy + 2, 14, 14));
                g.fill(new Ellipse2D.Double(cx - 7, cy + 2, 14, 14));
                g.fill(new Ellipse2D.Double(cx + 20, cy + 2, 14, 14));
                g.fill(new Ellipse2D.Double(cx - 34, cy + 28, 14, 14));
            }
            case CANCELLED -> {
                g.draw(new Ellipse2D.Double(cx - 58, cy - 58, 116, 116));
                g.drawLine(cx - 26, cy - 26, cx + 26, cy + 26);
                g.drawLine(cx + 26, cy - 26, cx - 26, cy + 26);
            }
            case COMPLETED, RESULT_PUBLISHED -> {
                g.draw(new Ellipse2D.Double(cx - 58, cy - 58, 116, 116));
                g.drawPolyline(new int[]{cx - 28, cx - 6, cx + 30}, new int[]{cy + 2, cy + 24, cy - 20}, 3);
            }
            default -> { // invitation: an envelope
                g.draw(new RoundRectangle2D.Double(cx - 68, cy - 46, 136, 94, 16, 16));
                g.drawPolyline(new int[]{cx - 62, cx, cx + 62}, new int[]{cy - 38, cy + 8, cy - 38}, 3);
            }
        }
    }

    private static void badge(Graphics2D g, EmailTemplates.Type type, int cx, int cy) {
        if (type == EmailTemplates.Type.CANCELLED) {
            g.drawLine(cx - 12, cy - 12, cx + 12, cy + 12);
            g.drawLine(cx + 12, cy - 12, cx - 12, cy + 12);
        } else {
            g.drawPolyline(new int[]{cx - 14, cx - 3, cx + 15}, new int[]{cy + 1, cy + 12, cy - 10}, 3);
        }
    }
}
