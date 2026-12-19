package com.codeszone.repository;

import com.codeszone.entity.ProblemHint;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;

public interface ProblemHintRepository extends JpaRepository<ProblemHint, Long> {
    List<ProblemHint> findByProblemIdOrderByIdAsc(Long problemId);

    @Transactional
    void deleteByProblemId(Long problemId);
}
