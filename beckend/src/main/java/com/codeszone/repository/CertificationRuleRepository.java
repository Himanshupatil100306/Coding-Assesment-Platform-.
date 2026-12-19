package com.codeszone.repository;

import com.codeszone.entity.CertificationRule;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CertificationRuleRepository extends JpaRepository<CertificationRule, Long> {
    boolean existsByCode(String code);
}
