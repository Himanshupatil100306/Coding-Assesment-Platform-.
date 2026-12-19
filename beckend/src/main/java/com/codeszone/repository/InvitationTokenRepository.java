package com.codeszone.repository;

import com.codeszone.entity.InvitationToken;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;

public interface InvitationTokenRepository extends JpaRepository<InvitationToken, Long> {
    Optional<InvitationToken> findByTokenHash(String tokenHash);

    @Transactional
    @Modifying
    @Query("delete from InvitationToken t where t.invitationId = :invitationId")
    int deleteAllFor(@Param("invitationId") Long invitationId);
}
