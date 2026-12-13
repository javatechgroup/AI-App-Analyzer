package com.aianalyzer.repository;

import com.aianalyzer.domain.Department;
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
    Page<TestRun> findByRunType(RunType runType, Pageable pageable);

    Page<TestRun> findByRunTypeAndProjectId(RunType runType, Long projectId, Pageable pageable);

    Page<TestRun> findByRunTypeAndJiraIdIgnoreCase(RunType runType, String jiraId, Pageable pageable);

    List<TestRun> findByParentRunIdIn(List<Long> parentRunIds);

    Page<TestRun> findByParentRunIdAndAssignedToUserId(Long parentRunId, Long assignedToUserId, Pageable pageable);

    @Query("""
            SELECT r FROM TestRun r
            LEFT JOIN User u ON u.id = r.assignedToUserId
            WHERE r.parentRunId = :parentRunId
              AND r.runType = com.aianalyzer.domain.RunType.REVERIFY
              AND (:department IS NULL OR r.assignedDepartment = :department)
              AND (:search IS NULL
                   OR LOWER(COALESCE(u.name, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(u.email, '')) LIKE LOWER(CONCAT('%', :search, '%')))
            """)
    Page<TestRun> findReverifyRunsFiltered(
            @Param("parentRunId") Long parentRunId,
            @Param("department") Department department,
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
              AND r.projectId = :projectId
              AND UPPER(r.jiraId) = UPPER(:jiraId)
              AND r.id < :currentRunId
            ORDER BY r.id DESC
            """)
    List<TestRun> findPreviousInitialRuns(
            @Param("projectId") Long projectId,
            @Param("jiraId") String jiraId,
            @Param("currentRunId") Long currentRunId,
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
            SELECT r.projectId, UPPER(r.jiraId), COUNT(r)
            FROM TestRun r
            WHERE r.runType = com.aianalyzer.domain.RunType.INITIAL
              AND r.projectId IN :projectIds
            GROUP BY r.projectId, UPPER(r.jiraId)
            """)
    List<Object[]> countInitialAttemptsByProjects(@Param("projectIds") List<Long> projectIds);

    @Query("""
            SELECT r FROM TestRun r
            WHERE r.runType = com.aianalyzer.domain.RunType.INITIAL
              AND (r.assignedToUserId = :userId
                   OR r.triggeredBy = :userId
                   OR EXISTS (
                       SELECT 1 FROM RcaPlan p
                       WHERE p.runId = r.id AND p.assignedToUserId = :userId
                   )
                   OR EXISTS (
                       SELECT 1 FROM TestCase tc
                       WHERE tc.runId = r.id AND tc.assignedToUserId = :userId
                   )
                   OR EXISTS (
                       SELECT 1 FROM TestRun c
                       WHERE c.parentRunId = r.id AND c.assignedToUserId = :userId
                   ))
              AND (:projectId IS NULL OR r.projectId = :projectId)
              AND (:jiraId IS NULL OR LOWER(r.jiraId) = LOWER(:jiraId))
            """)
    Page<TestRun> findAssignedInitialRunsFiltered(
            @Param("userId") Long userId,
            @Param("projectId") Long projectId,
            @Param("jiraId") String jiraId,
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
                    AND (r2.assignedToUserId = :userId
                         OR r2.triggeredBy = :userId
                         OR EXISTS (SELECT 1 FROM RcaPlan p2 WHERE p2.runId = r2.id AND p2.assignedToUserId = :userId)
                         OR EXISTS (SELECT 1 FROM TestCase tc2 WHERE tc2.runId = r2.id AND tc2.assignedToUserId = :userId)
                         OR EXISTS (SELECT 1 FROM TestRun c2 WHERE c2.parentRunId = r2.id AND c2.assignedToUserId = :userId))
              )
              AND (:projectId IS NULL OR r.projectId = :projectId)
              AND (:jiraId IS NULL OR LOWER(r.jiraId) = LOWER(:jiraId))
              AND (:status IS NULL OR r.status = :status)
            """)
    Page<TestRun> findLatestAssignedInitialRunsFiltered(
            @Param("userId") Long userId,
            @Param("projectId") Long projectId,
            @Param("jiraId") String jiraId,
            @Param("status") RunStatus status,
            Pageable pageable
    );
}
