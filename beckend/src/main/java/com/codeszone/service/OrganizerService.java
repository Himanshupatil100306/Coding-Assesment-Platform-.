package com.codeszone.service;

import com.codeszone.dto.OrganizerApplicationForm;
import com.codeszone.entity.*;
import com.codeszone.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.Instant;
import java.util.*;

@Service
@RequiredArgsConstructor
public class OrganizerService {

    private final UserRepository users;
    private final OrganizerApplicationRepository applications;
    private final OrganizerDocumentRepository documents;
    private final OrganizerAuditLogRepository auditLogs;
    private final OrganizerNoteRepository notes;
    private final AssessmentRepository assessments;
    private final OrganizerAudit audit;

    public User requireUser(String email) {
        User user = users.findByEmail(email)
                .orElseThrow(() -> new OrganizerException(401, "UNAUTHORIZED", "Please log in again."));
        if (!user.isActive()) {
            throw new OrganizerException(403, "ACCOUNT_BLOCKED", "Your account is blocked.");
        }
        return user;
    }

    /** The server-side permission for creating assessments. */
    @Transactional(readOnly = true)
    public void requireApprovedOrganizer(String email) {
        User user = requireUser(email);
        ApplicationStatus status = applications.findByUserId(user.getId()).map(OrganizerApplication::getStatus).orElse(null);
        if (!OrganizerRules.canCreateAssessments(status, user.isActive())) {
            throw new OrganizerException(403, "ORGANIZER_NOT_APPROVED", "Only approved organizers can create assessments.");
        }
    }

    @Transactional(readOnly = true)
    public Map<String, Object> mine(String email) {
        User user = requireUser(email);
        Map<String, Object> result = new HashMap<>();
        result.put("accountName", user.getName());
        result.put("accountEmail", user.getEmail());
        result.put("canApply", user.getRole() != Role.ADMIN);
        result.put("application", applications.findByUserId(user.getId()).map(this::view).orElse(null));
        return result;
    }

    @Transactional
    public OrganizerApplication submit(String email, OrganizerApplicationForm form, Map<DocumentType, MultipartFile> files) {
        User user = requireUser(email);
        if (user.getRole() == Role.ADMIN) {
            throw new OrganizerException(403, "ADMIN_CANNOT_APPLY", "Admins review applications and cannot apply.");
        }
        OrganizerApplication application = applications.findByUserId(user.getId()).orElse(null);
        ApplicationStatus current = application == null ? null : application.getStatus();
        if (!OrganizerRules.canSubmit(current)) {
            throw new OrganizerException(409, "DUPLICATE_APPLICATION", "You already have an organizer application.");
        }

        List<OrganizerDocument> uploads = files.entrySet().stream().map(e -> read(e.getKey(), e.getValue())).toList();
        if (files.containsKey(DocumentType.IDENTITY_DOCUMENT) && current == null
                && form.getOrganizationType() != OrganizationType.INDIVIDUAL_EDUCATOR
                && form.getOrganizationType() != OrganizationType.OTHER) {
            throw new OrganizerException(400, "IDENTITY_NOT_NEEDED",
                    "An identity document is only accepted from individual educators and 'Other' applicants.");
        }
        if (application == null && uploads.isEmpty()) {
            throw new OrganizerException(400, "DOCUMENT_REQUIRED", "Upload at least one supporting document.");
        }

        boolean resubmission = application != null;
        if (resubmission && uploads.isEmpty()) {
            throw new OrganizerException(400, "DOCUMENT_REQUIRED", "Upload the requested document(s) before resubmitting.");
        }
        if (application == null) {
            application = new OrganizerApplication();
            application.setUserId(user.getId());
        }
        application.setEmail(user.getEmail());
        application.setFullName(form.getFullName().trim());
        application.setMobile(form.getMobile().trim());
        application.setDesignation(form.getDesignation().trim());
        application.setProfile(form.getProfile().trim());
        application.setOrganizationName(form.getOrganizationName().trim());
        application.setIndustry(form.getIndustry().trim());
        application.setOrganizationType(form.getOrganizationType());
        application.setWebsite(form.getWebsite() == null || form.getWebsite().isBlank() ? null : form.getWebsite().trim());
        application.setOfficialEmail(form.getOfficialEmail().trim());
        application.setAddress(form.getAddress().trim());
        application.setApplicantRole(form.getApplicantRole().trim());
        application.setStatus(ApplicationStatus.PENDING);
        application.setReviewNote(null);
        application.setReviewedBy(null);
        application.setDecidedAt(null);
        application.setSubmittedAt(Instant.now());
        application = applications.saveAndFlush(application);

        for (OrganizerDocument upload : uploads) {
            documents.deleteByType(application.getId(), upload.getType()); // a new file replaces the old one
            upload.setApplicationId(application.getId());
            documents.save(upload);
        }
        if (documents.findByApplicationIdOrderById(application.getId()).isEmpty()) {
            throw new OrganizerException(400, "DOCUMENT_REQUIRED", "Upload at least one supporting document.");
        }
        audit.record(application.getId(), user.getId(), resubmission ? "RESUBMITTED" : "SUBMITTED", uploads.size() + " file(s)");
        return application;
    }

    /** Withdraws an open application completely; otherwise removes only the stored documents. */
    @Transactional
    public void delete(String email) {
        User user = requireUser(email);
        OrganizerApplication application = own(user);
        documents.deleteAllFor(application.getId());
        if (OrganizerRules.canWithdraw(application.getStatus())) {
            audit.record(application.getId(), user.getId(), "WITHDRAWN", null);
            notes.deleteAllFor(application.getId());
            applications.delete(application);
        } else {
            audit.record(application.getId(), user.getId(), "DOCUMENTS_DELETED", "by applicant");
        }
    }

    @Transactional
    public OrganizerDocument ownDocument(String email, Long documentId) {
        User user = requireUser(email);
        OrganizerApplication application = own(user);
        OrganizerDocument document = documents.findByIdAndApplicationId(documentId, application.getId()).orElse(null);
        if (document == null) {
            audit.recordDenied(application.getId(), user.getId(), "document " + documentId);
            throw notFound();
        }
        audit.record(application.getId(), user.getId(), "DOCUMENT_DOWNLOADED", "document " + documentId);
        return document;
    }

    // ----- admin (URLs under /api/admin are already limited to ADMIN in SecurityConfig) -----

    @Transactional(readOnly = true)
    public Map<String, Long> stats(String adminEmail) {
        requireAdmin(adminEmail);
        return Map.of(
                "total", applications.count(),
                "pending", applications.countByStatus(ApplicationStatus.PENDING),
                "approved", applications.countByStatus(ApplicationStatus.APPROVED),
                "rejected", applications.countByStatus(ApplicationStatus.REJECTED));
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> list(String adminEmail, ApplicationStatus status) {
        requireAdmin(adminEmail);
        List<OrganizerApplication> found = status == null
                ? applications.findAllByOrderBySubmittedAtDesc()
                : applications.findByStatusOrderBySubmittedAtDesc(status);
        return found.stream().map(a -> Map.<String, Object>of(
                "id", a.getId(), "fullName", a.getFullName(), "organizationName", a.getOrganizationName(),
                "industry", a.getIndustry(),
                "status", a.getStatus(), "submittedAt", a.getSubmittedAt())).toList();
    }

    @Transactional
    public Map<String, Object> detail(String adminEmail, Long id) {
        User admin = requireAdmin(adminEmail);
        OrganizerApplication application = find(id);
        audit.record(id, admin.getId(), "VIEWED", null);
        Map<String, Object> result = view(application);
        List<OrganizerAuditLog> logs = auditLogs.findByApplicationIdOrderByIdDesc(id);
        List<OrganizerNote> written = notes.findByApplicationIdOrderByIdDesc(id);
        Set<Long> actorIds = new HashSet<>();
        logs.forEach(l -> { if (l.getActorUserId() != null) actorIds.add(l.getActorUserId()); });
        written.forEach(n -> actorIds.add(n.getAuthorUserId()));
        if (application.getReviewedBy() != null) actorIds.add(application.getReviewedBy());
        Map<Long, String> names = new HashMap<>();
        users.findAllById(actorIds).forEach(u -> names.put(u.getId(), u.getName()));

        result.put("reviewedByName", names.get(application.getReviewedBy()));
        result.put("audit", logs.stream().map(l -> entry(l.getId(), l.getAction(), l.getDetail(),
                l.getActorUserId() == null ? "System" : who(names, l.getActorUserId()), l.getCreatedAt())).toList());
        result.put("notes", written.stream().map(n -> entry(n.getId(), n.getDecision(), n.getBody(),
                who(names, n.getAuthorUserId()), n.getCreatedAt())).toList());
        return result;
    }

    @Transactional
    public void addNote(String adminEmail, Long id, String body) {
        User admin = requireAdmin(adminEmail);
        find(id);
        notes.save(new OrganizerNote(id, admin.getId(), null, body.trim()));
        audit.record(id, admin.getId(), "NOTE_ADDED", null);
    }

    @Transactional
    public OrganizerDocument adminDocument(String adminEmail, Long id, Long documentId) {
        User admin = requireAdmin(adminEmail);
        OrganizerDocument document = documents.findByIdAndApplicationId(documentId, id).orElseThrow(this::notFound);
        audit.record(id, admin.getId(), "DOCUMENT_DOWNLOADED", "document " + documentId);
        return document;
    }

    @Transactional
    public OrganizerApplication decide(String adminEmail, Long id, ApplicationStatus to, String note) {
        User admin = requireAdmin(adminEmail);
        OrganizerApplication application = find(id);
        if (application.getUserId().equals(admin.getId())) {
            throw new OrganizerException(403, "OWN_APPLICATION", "You cannot review your own application.");
        }
        if (!OrganizerRules.canDecide(application.getStatus(), to)) {
            throw new OrganizerException(409, "INVALID_TRANSITION", "This status change is not allowed. Refresh and try again.");
        }
        String clean = note == null || note.isBlank() ? null : note.trim();
        if (OrganizerRules.needsNote(to) && clean == null) {
            throw new OrganizerException(400, "NOTE_REQUIRED", "Add a note explaining this decision.");
        }
        if (clean != null && clean.length() > 1000) {
            throw new OrganizerException(400, "NOTE_TOO_LONG", "The note must be 1000 characters or fewer.");
        }
        if (to == ApplicationStatus.APPROVED && documents.findByApplicationIdOrderById(id).isEmpty()) {
            throw new OrganizerException(409, "NO_DOCUMENTS", "There are no documents to verify. Request a resubmission.");
        }
        String from = application.getStatus().name();
        application.setStatus(to);
        application.setReviewNote(clean);
        application.setReviewedBy(admin.getId());
        application.setDecidedAt(Instant.now());
        if (clean != null) notes.save(new OrganizerNote(id, admin.getId(), to.name(), clean));
        audit.record(id, admin.getId(), "STATUS_CHANGED", from + " -> " + to);
        return applications.saveAndFlush(application);
    }

    /**
     * Admin removes an organizer application with its documents and internal notes. The person's login account and
     * any past assessments stay; they simply lose organizer access. The audit trail is kept. Refused while the
     * organizer still has a scheduled or live assessment, because candidates depend on it.
     */
    @Transactional
    public void adminDelete(String adminEmail, Long id) {
        User admin = requireAdmin(adminEmail);
        OrganizerApplication application = find(id);
        if (application.getUserId().equals(admin.getId())) {
            throw new OrganizerException(403, "OWN_APPLICATION", "You cannot delete your own application.");
        }
        if (assessments.existsByOwnerIdAndLifecycleAndEndsAtAfter(application.getUserId(), "PUBLISHED", Instant.now())) {
            throw new OrganizerException(409, "HAS_ACTIVE_ASSESSMENTS",
                    "This organizer has a scheduled or live assessment. Cancel it or wait until it ends first.");
        }
        String what = application.getOrganizationName() + " / " + application.getEmail();
        audit.record(id, admin.getId(), "DELETED", what.length() > 200 ? what.substring(0, 200) : what);
        documents.deleteAllFor(id);
        notes.deleteAllFor(id);
        applications.delete(application);
    }

    // ----- helpers -----

    private static String who(Map<Long, String> names, Long userId) {
        return names.getOrDefault(userId, "User") + " (#" + userId + ")";
    }

    private static Map<String, Object> entry(Long id, String kind, String text, String actor, Instant at) {
        Map<String, Object> m = new HashMap<>();
        m.put("id", id);
        m.put("kind", kind);
        m.put("text", text);
        m.put("actor", actor);
        m.put("createdAt", at);
        return m;
    }

    private User requireAdmin(String email) {
        User user = requireUser(email);
        if (user.getRole() != Role.ADMIN) { // re-checked against the database, not only the token
            throw new OrganizerException(403, "FORBIDDEN", "Admin access is required.");
        }
        return user;
    }

    private OrganizerApplication own(User user) {
        return applications.findByUserId(user.getId()).orElseThrow(this::notFound);
    }

    private OrganizerApplication find(Long id) {
        return applications.findById(id).orElseThrow(this::notFound);
    }

    private OrganizerException notFound() {
        return new OrganizerException(404, "NOT_FOUND", "Not found.");
    }

    private OrganizerDocument read(DocumentType type, MultipartFile file) {
        try {
            byte[] data = file.getBytes();
            String original = Optional.ofNullable(file.getOriginalFilename()).orElse("document");
            String contentType = DocumentValidator.validate(original, data);
            String safe = original.replaceAll(".*[/\\\\]", "").replaceAll("[^\\p{L}\\p{N}._ -]", "_");
            OrganizerDocument document = new OrganizerDocument();
            document.setType(type);
            document.setOriginalName(safe.length() > 150 ? safe.substring(safe.length() - 150) : safe);
            document.setContentType(contentType);
            document.setSizeBytes(data.length);
            document.setContent(data);
            document.setUploadedAt(Instant.now());
            return document;
        } catch (IllegalArgumentException e) {
            throw new OrganizerException(400, "INVALID_FILE", type.name().replace('_', ' ') + ": " + e.getMessage());
        } catch (IOException e) {
            throw new OrganizerException(400, "INVALID_FILE", "The file could not be read.");
        }
    }

    private Map<String, Object> view(OrganizerApplication a) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", a.getId());
        m.put("fullName", a.getFullName());
        m.put("email", a.getEmail());
        m.put("mobile", a.getMobile());
        m.put("designation", a.getDesignation());
        m.put("profile", a.getProfile());
        m.put("organizationName", a.getOrganizationName());
        m.put("industry", a.getIndustry());
        m.put("organizationType", a.getOrganizationType());
        m.put("website", a.getWebsite());
        m.put("officialEmail", a.getOfficialEmail());
        m.put("address", a.getAddress());
        m.put("applicantRole", a.getApplicantRole());
        m.put("status", a.getStatus());
        m.put("reviewNote", a.getReviewNote());
        m.put("submittedAt", a.getSubmittedAt());
        m.put("decidedAt", a.getDecidedAt());
        m.put("documents", documents.findByApplicationIdOrderById(a.getId()));
        return m;
    }
}
