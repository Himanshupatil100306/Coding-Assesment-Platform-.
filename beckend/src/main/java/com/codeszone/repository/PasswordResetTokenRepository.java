package com.codeszone.repository;

import com.codeszone.entity.PasswordResetToken;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;

public interface PasswordResetTokenRepository extends JpaRepository<PasswordResetToken, Long> {
    Optional<PasswordResetToken> findByTokenHash(String tokenHash);

    @Transactional
    @Modifying
    @Query("delete from PasswordResetToken t where t.userId = :userId")
    int deleteForUser(@Param("userId") Long userId);

    // Returns 1 only for the first request that uses this token
    @Transactional
    @Modifying
    @Query("delete from PasswordResetToken t where t.id = :id")
    int consume(@Param("id") Long id);
}
