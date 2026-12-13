package com.aianalyzer.repository;

import com.aianalyzer.domain.RunEvent;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RunEventRepository extends JpaRepository<RunEvent, Long> {
    List<RunEvent> findByRunIdOrderByCreatedAtAscIdAsc(Long runId);
}
