package com.aianalyzer.repository;

import com.aianalyzer.domain.TestCase;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TestCaseRepository extends JpaRepository<TestCase, Long> {
    List<TestCase> findByRunIdOrderByIdAsc(Long runId);

    List<TestCase> findByRunIdIn(List<Long> runIds);
}
