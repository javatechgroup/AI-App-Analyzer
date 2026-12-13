package com.aianalyzer.repository;

import com.aianalyzer.domain.RcaPlan;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RcaPlanRepository extends JpaRepository<RcaPlan, Long> {
    List<RcaPlan> findByRunIdOrderByIdDesc(Long runId);

    List<RcaPlan> findByRunIdIn(List<Long> runIds);
}
