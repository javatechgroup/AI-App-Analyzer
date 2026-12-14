package com.aianalyzer.repository;

import com.aianalyzer.domain.RunStatus;
import com.aianalyzer.domain.RunType;
import com.aianalyzer.domain.TestRun;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TestRunRepository extends JpaRepository<TestRun, Long> {
    List<TestRun> findByParentRunIdIn(List<Long> parentRunIds);

    @Query("""
            SELECT r FROM TestRun r
            LEFT JOIN User u ON u.id = r.triggeredBy
            WHERE r.parentRunId = :parentRunId
              AND r.runType = com.aianalyzer.domain.RunType.REVERIFY
              AND (:search IS NULL
                   OR LOWER(COALESCE(u.name, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(u.email, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR EXISTS (
                       SELECT 1 FROM TestCase tc
                       WHERE tc.runId = r.id AND LOWER(tc.code) LIKE LOWER(CONCAT('%', :search, '%'))
                   ))
            """)
    Page<TestRun> findReverifyRunsFiltered(
            @Param("parentRunId") Long parentRunId,
            @Param("search") String search,
            Pageable pageable
    );

    Page<TestRun> findByRunTypeAndProjectIdAndJiraIdIgnoreCase(
            RunType runType,
            Long projectId,
            String jiraId,
            Pageable pageable
    );

    @Query("""
            SELECT r FROM TestRun r
            WHERE r.runType = com.aianalyzer.domain.RunType.INITIAL
              AND r.id = (
                  SELECT MAX(r2.id) FROM TestRun r2
                  WHERE r2.runType = com.aianalyzer.domain.RunType.INITIAL
                    AND r2.projectId = r.projectId
                    AND UPPER(r2.jiraId) = UPPER(r.jiraId)
              )
              AND (:projectId IS NULL OR r.projectId = :projectId)
              AND (:jiraId IS NULL OR LOWER(r.jiraId) = LOWER(:jiraId))
              AND (:status IS NULL OR r.status = :status)
            """)
    Page<TestRun> findLatestInitialRunsFiltered(
            @Param("projectId") Long projectId,
            @Param("jiraId") String jiraId,
            @Param("status") RunStatus status,
            Pageable pageable
    );

    @Query("""
            SELECT r.id, r.projectId, UPPER(r.jiraId)
            FROM TestRun r
            WHERE r.runType = com.aianalyzer.domain.RunType.INITIAL
              AND r.projectId IN :projectIds
            ORDER BY r.id ASC
            """)
    List<Object[]> findInitialRunStatesByProjects(@Param("projectIds") List<Long> projectIds);
}
