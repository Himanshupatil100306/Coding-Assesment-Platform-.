package com.codeszone.repository;

import com.codeszone.entity.OrganizerNote;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface OrganizerNoteRepository extends JpaRepository<OrganizerNote, Long> {
    List<OrganizerNote> findByApplicationIdOrderByIdDesc(Long applicationId);

    @Modifying
    @Query("delete from OrganizerNote n where n.applicationId = :applicationId")
    int deleteAllFor(@Param("applicationId") Long applicationId);
}
