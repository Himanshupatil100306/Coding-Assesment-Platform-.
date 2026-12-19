package com.codeszone.repository;

import com.codeszone.entity.PracticeCertificate;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PracticeCertificateRepository extends JpaRepository<PracticeCertificate, String> {
    List<PracticeCertificate> findByUserIdOrderByIssuedAtDesc(Long userId);
}
