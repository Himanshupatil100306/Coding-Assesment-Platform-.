package com.codeszone.repository;

import com.codeszone.entity.ProblemEditorial;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.transaction.annotation.Transactional;
import java.util.Optional;

public interface ProblemEditorialRepository extends JpaRepository<ProblemEditorial, Long> {
    Optional<ProblemEditorial> findByProblemId(Long problemId);

    @Transactional
    void deleteByProblemId(Long problemId);
}
