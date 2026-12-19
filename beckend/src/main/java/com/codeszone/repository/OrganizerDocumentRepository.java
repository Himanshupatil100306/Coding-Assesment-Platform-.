package com.codeszone.repository;

import com.codeszone.entity.DocumentType;
import com.codeszone.entity.OrganizerDocument;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface OrganizerDocumentRepository extends JpaRepository<OrganizerDocument, Long> {

    /** Metadata only, so listing never loads file contents. */
    interface Info {
        Long getId();

        DocumentType getType();

        String getOriginalName();

        long getSizeBytes();

        Instant getUploadedAt();
    }

    List<Info> findByApplicationIdOrderById(Long applicationId);

    Optional<OrganizerDocument> findByIdAndApplicationId(Long id, Long applicationId);

    @Modifying
    @Query("delete from OrganizerDocument d where d.applicationId = :applicationId")
    int deleteAllFor(@Param("applicationId") Long applicationId);

    @Modifying
    @Query("delete from OrganizerDocument d where d.applicationId = :applicationId and d.type = :type")
    int deleteByType(@Param("applicationId") Long applicationId, @Param("type") DocumentType type);
}
