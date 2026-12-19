package com.codeszone.repository;

import com.codeszone.entity.BankQuestion;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface BankQuestionRepository extends JpaRepository<BankQuestion, Long> {
    List<BankQuestion> findByOwnerIdOrderByIdDesc(Long ownerId);

    Optional<BankQuestion> findByPublicIdAndOwnerId(String publicId, Long ownerId);

    boolean existsByPublicId(String publicId);

    long countByOwnerId(Long ownerId);
}
