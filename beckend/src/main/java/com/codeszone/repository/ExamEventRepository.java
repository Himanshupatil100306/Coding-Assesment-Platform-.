package com.codeszone.repository;

import com.codeszone.entity.ExamEvent;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ExamEventRepository extends JpaRepository<ExamEvent, Long> {
    List<ExamEvent> findByAttemptIdOrderById(Long attemptId);

    List<ExamEvent> findByAttemptIdIn(List<Long> attemptIds);

    long countByAttemptId(Long attemptId);
}
