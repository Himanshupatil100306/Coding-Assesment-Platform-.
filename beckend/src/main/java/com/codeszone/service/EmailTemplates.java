package com.codeszone.service;

import java.awt.Color;

/**
 * Email templates. Every message has a plain-text version and an HTML version. Anything an organizer or candidate
 * typed is escaped before it goes into the HTML, so it can never add markup or links of its own.
 */
public final class EmailTemplates {

    public enum Type { INVITATION, REMINDER, RESCHEDULED, CANCELLED, COMPLETED, RESULT_PUBLISHED }

    public record Data(String candidate, String title, String organization, String date, String start, String end,
                       String timeZone, Integer durationMinutes, String instructions, String link, String result) {
    }

    /** {@code html} and {@code type} are null for a plain message. */
    public record Mail(String subject, String body, String html, Type type) {
        public Mail(String subject, String body) {
            this(subject, body, null, null);
        }
    }

    private EmailTemplates() {
    }

    public static boolean needsLink(Type type) {
        return type == Type.INVITATION || type == Type.REMINDER || type == Type.RESCHEDULED;
    }

    public static Mail render(Type type, Data d) {
        String subject = switch (type) {
            case INVITATION -> "Assessment invitation: ";
            case REMINDER -> "Exam reminder: ";
            case RESCHEDULED -> "Exam rescheduled: ";
            case CANCELLED -> "Exam cancelled: ";
            case COMPLETED -> "Assessment completed: ";
            case RESULT_PUBLISHED -> "Result published: ";
        } + d.title();
        String intro = switch (type) {
            case INVITATION -> "You are invited to take an online assessment on CodeZone.";
            case REMINDER -> "This is a reminder about your upcoming assessment.";
            case RESCHEDULED -> "The schedule of your assessment has changed. The new schedule is below.";
            case CANCELLED -> "This assessment has been cancelled. You do not need to attend.";
            case COMPLETED -> "The examination window for this assessment has closed.";
            case RESULT_PUBLISHED -> "The result of your assessment has been published.";
        };
        StringBuilder b = new StringBuilder("Dear ").append(line(d.candidate())).append(",\n\n").append(intro)
                .append("\n\nAssessment: ").append(line(d.title()))
                .append("\nOrganization: ").append(line(d.organization()))
                .append("\nExam date: ").append(d.date())
                .append("\nStart time: ").append(d.start()).append(" (").append(d.timeZone()).append(')')
                .append("\nEnd time: ").append(d.end()).append(" (").append(d.timeZone()).append(')')
                .append("\nDuration: ").append(d.durationMinutes()).append(" minutes");
        if (needsLink(type)) {
            b.append("\n\nExam instructions:\n").append(d.instructions())
                    .append("\n\nYour personal joining link:\n").append(d.link())
                    .append("\n\nLog in to CodeZone with this email address to use it. Do not share or forward this link.");
        }
        if (type == Type.RESULT_PUBLISHED) b.append("\n\nResult: ").append(d.result());
        b.append("\n\nCodeZone");
        return new Mail(line(subject), b.toString(), html(type, d, intro), type);
    }

    // ----- HTML version -----

    private static String html(Type type, Data d, String intro) {
        Color[] colors = EmailImages.colors(type);
        String accent = hex(colors[0]);
        String heading = switch (type) {
            case INVITATION -> "You're invited to an exam";
            case REMINDER -> "Your exam is coming up";
            case RESCHEDULED -> "Your exam has a new time";
            case CANCELLED -> "This exam was cancelled";
            case COMPLETED -> "The exam window has closed";
            case RESULT_PUBLISHED -> "Your result is ready";
        };
        StringBuilder h = new StringBuilder(4096);
        h.append("<!DOCTYPE html><html><head><meta charset=\"UTF-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">")
                .append("<title>").append(esc(heading)).append("</title></head>")
                .append("<body style=\"margin:0;padding:0;background:#eef2fb;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#14182b;\">")
                .append("<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#eef2fb;padding:24px 12px;\"><tr><td align=\"center\">")
                .append("<table role=\"presentation\" width=\"600\" cellpadding=\"0\" cellspacing=\"0\" style=\"width:100%;max-width:600px;background:#ffffff;border-radius:18px;overflow:hidden;box-shadow:0 8px 30px rgba(59,108,246,.15);\">");

        h.append("<!--banner--><tr><td style=\"padding:0;line-height:0;\"><img src=\"cid:banner\" width=\"600\" alt=\"CodeZone\" style=\"display:block;width:100%;max-width:600px;height:auto;border:0;\"></td></tr><!--/banner-->");

        h.append("<tr><td style=\"padding:32px 36px 8px;\">")
                .append("<p style=\"margin:0 0 6px;font-size:14px;color:#6b7390;\">Hi ").append(esc(line(d.candidate()))).append(",</p>")
                .append("<h1 style=\"margin:0 0 12px;font-size:26px;line-height:1.25;color:#14182b;\">").append(esc(heading)).append("</h1>")
                .append("<p style=\"margin:0;font-size:15px;line-height:1.6;color:#3b4261;\">").append(esc(intro)).append("</p>")
                .append("</td></tr>");

        h.append("<tr><td style=\"padding:20px 36px 4px;\">")
                .append("<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#f5f8ff;border:1px solid #dde6fb;border-left:5px solid ").append(accent).append(";border-radius:12px;\"><tr><td style=\"padding:16px 20px;\">")
                .append("<div style=\"font-size:19px;font-weight:700;color:#14182b;\">").append(esc(line(d.title()))).append("</div>")
                .append("<div style=\"margin-top:4px;font-size:14px;color:#6b7390;\">\uD83C\uDFE2 ").append(esc(line(d.organization()))).append("</div>")
                .append("</td></tr></table></td></tr>");

        h.append("<tr><td style=\"padding:12px 36px 0;\"><table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\">")
                .append("<tr>")
                .append(tile("\uD83D\uDCC5", "Date", esc(line(d.date())), "100%"))
                .append("</tr></table>")
                .append("<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\"><tr>")
                .append(tile("\uD83D\uDD58", "Starts", esc(line(d.start())), "33%"))
                .append(tile("\uD83C\uDFC1", "Ends", esc(line(d.end())), "33%"))
                .append(tile("\u23F1", "Duration", d.durationMinutes() + " min", "33%"))
                .append("</tr></table>")
                .append("<div style=\"margin:8px 0 0;font-size:12px;color:#6b7390;\">Time zone: ").append(esc(line(d.timeZone()))).append("</div>")
                .append("</td></tr>");

        if (needsLink(type)) {
            h.append("<tr><td style=\"padding:20px 36px 0;\">")
                    .append("<div style=\"font-size:15px;font-weight:700;margin-bottom:8px;\">\uD83D\uDCCB Exam instructions</div>")
                    .append("<div style=\"background:#fffbeb;border:1px solid #fde68a;border-radius:12px;padding:14px 18px;font-size:14px;line-height:1.7;color:#45390f;\">")
                    .append(esc(d.instructions() == null ? "" : d.instructions().trim()).replace("\r\n", "\n").replace("\n", "<br>"))
                    .append("</div></td></tr>");
            String link = d.link() == null ? "" : d.link();
            if (link.startsWith("http://") || link.startsWith("https://")) {
                h.append("<tr><td align=\"center\" style=\"padding:28px 36px 8px;\">")
                        .append("<a href=\"").append(esc(link)).append("\" style=\"display:inline-block;background:").append(accent)
                        .append(";background-image:linear-gradient(135deg,").append(hex(colors[0])).append(",").append(hex(colors[1]))
                        .append(");color:#ffffff;text-decoration:none;font-weight:700;font-size:16px;padding:15px 40px;border-radius:999px;\">")
                        .append(type == Type.INVITATION ? "Join the exam" : "Open my exam").append(" &rarr;</a>")
                        .append("<div style=\"margin-top:14px;font-size:12px;line-height:1.5;color:#6b7390;word-break:break-all;\">Button not working? Copy this link into your browser:<br>")
                        .append("<a href=\"").append(esc(link)).append("\" style=\"color:").append(accent).append(";\">").append(esc(link)).append("</a></div>")
                        .append("</td></tr>");
            } else {
                h.append("<tr><td style=\"padding:20px 36px 0;font-size:13px;color:#6b7390;\">").append(esc(link)).append("</td></tr>");
            }
            h.append("<tr><td style=\"padding:16px 36px 0;\"><div style=\"background:#eef6ff;border-radius:12px;padding:12px 16px;font-size:13px;line-height:1.6;color:#2b4a7a;\">")
                    .append("\uD83D\uDD12 This link is personal and only works for this email address. Please do not share or forward it.</div></td></tr>");
        }
        if (type == Type.RESULT_PUBLISHED && d.result() != null && !d.result().isBlank()) {
            h.append("<tr><td style=\"padding:20px 36px 0;\"><div style=\"background:#ecfdf5;border:1px solid #a7f3d0;border-radius:12px;padding:14px 18px;font-size:15px;font-weight:700;color:#065f46;\">Result: ")
                    .append(esc(line(d.result()))).append("</div></td></tr>");
        }

        h.append("<tr><td style=\"padding:32px 36px 28px;\"><table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"border-top:1px solid #e5eaf6;\"><tr><td style=\"padding-top:18px;text-align:center;font-size:12px;line-height:1.6;color:#8a93b2;\">")
                .append("<strong style=\"color:#3b4261;\">CodeZone</strong> &middot; Code &bull; Practice &bull; Excel<br>")
                .append("You received this email because you were invited to an assessment.")
                .append("</td></tr></table></td></tr>");

        h.append("</table></td></tr></table></body></html>");
        return h.toString();
    }

    private static String tile(String icon, String label, String value, String width) {
        return "<td width=\"" + width + "\" style=\"padding:4px;\"><table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" "
                + "style=\"background:#ffffff;border:1px solid #e5eaf6;border-radius:12px;\"><tr><td style=\"padding:12px 14px;\">"
                + "<div style=\"font-size:12px;color:#6b7390;\">" + icon + " " + label + "</div>"
                + "<div style=\"margin-top:3px;font-size:15px;font-weight:700;color:#14182b;\">" + value + "</div>"
                + "</td></tr></table></td>";
    }

    private static String hex(Color c) {
        return String.format("#%02x%02x%02x", c.getRed(), c.getGreen(), c.getBlue());
    }

    private static String esc(String s) {
        if (s == null) return "";
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;").replace("'", "&#39;");
    }

    /** Keeps single-line values on one line (no header or layout injection). */
    private static String line(String s) {
        return s == null ? "" : s.replaceAll("[\\r\\n\\t]+", " ").trim();
    }
}
