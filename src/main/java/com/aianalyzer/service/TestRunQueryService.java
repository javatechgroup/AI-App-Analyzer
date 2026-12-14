package com.aianalyzer.service;

import com.aianalyzer.domain.ApprovalStatus;
import com.aianalyzer.domain.Project;
import com.aianalyzer.domain.RcaPlan;
import com.aianalyzer.domain.RunStatus;
import com.aianalyzer.domain.RunType;
import com.aianalyzer.domain.TestCase;
import com.aianalyzer.domain.TestCaseStatus;
import com.aianalyzer.domain.TestCategory;
import com.aianalyzer.domain.TestRun;
import com.aianalyzer.domain.User;
import com.aianalyzer.dto.RunDto.RcaPlanResponse;
import com.aianalyzer.dto.RunDto.ReverifyFilter;
import com.aianalyzer.dto.RunDto.RunDetailResponse;
import com.aianalyzer.dto.RunDto.RunEventResponse;
import com.aianalyzer.dto.RunDto.RunFilter;
import com.aianalyzer.dto.RunDto.RunFixRollup;
import com.aianalyzer.dto.RunDto.RunSummaryResponse;
import com.aianalyzer.dto.RunDto.TestCaseResponse;
import com.aianalyzer.exception.NotFoundException;
import com.aianalyzer.repository.ProjectRepository;
import com.aianalyzer.repository.RcaPlanRepository;
import com.aianalyzer.repository.RunEventRepository;
import com.aianalyzer.repository.TestCaseRepository;
import com.aianalyzer.repository.TestRunRepository;
import com.aianalyzer.repository.UserRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TestRunQueryService {

    private static final Logger log = LoggerFactory.getLogger(TestRunQueryService.class);

    private final TestRunRepository testRunRepository;
    private final ProjectRepository projectRepository;
    private final RunEventRepository runEventRepository;
    private final TestCaseRepository testCaseRepository;
    private final RcaPlanRepository rcaPlanRepository;
    private final UserRepository userRepository;
    private final ObjectMapper objectMapper;

    public TestRunQueryService(
            TestRunRepository testRunRepository,
            ProjectRepository projectRepository,
            RunEventRepository runEventRepository,
            TestCaseRepository testCaseRepository,
            RcaPlanRepository rcaPlanRepository,
            UserRepository userRepository,
            ObjectMapper objectMapper
    ) {
        this.testRunRepository = testRunRepository;
        this.projectRepository = projectRepository;
        this.runEventRepository = runEventRepository;
        this.testCaseRepository = testCaseRepository;
        this.rcaPlanRepository = rcaPlanRepository;
        this.userRepository = userRepository;
        this.objectMapper = objectMapper;
    }

    @Transactional(readOnly = true)
    public Page<RunSummaryResponse> listRuns(RunFilter filter, Pageable pageable) {
        String normalizedJira = filter != null && filter.jiraId() != null && !filter.jiraId().isBlank()
                ? filter.jiraId().trim()
                : null;
        Page<TestRun> runs = testRunRepository.findLatestInitialRunsFiltered(
                filter != null ? filter.projectId() : null,
                normalizedJira,
                filter != null ? filter.status() : null,
                pageable
        );

        Map<Long, String> projectNames = projectRepository.findAll().stream()
                .collect(Collectors.toMap(Project::getId, Project::getName));
        Map<Long, String> userNames = loadUserNames();
        Map<Long, RunFixRollup> rollupsByRunId = buildRollupMap(runs.getContent());
        Map<Long, Integer> attemptCounts = buildAttemptCountMap(runs.getContent());

        return runs.map(run -> toSummary(
                run,
                projectNames.getOrDefault(run.getProjectId(), "Unknown Project"),
                userNames.get(run.getTriggeredBy()),
                attemptCounts.getOrDefault(run.getId(), 1),
                rollupsByRunId.getOrDefault(run.getId(), emptyRollup())
        ));
    }

    @Transactional(readOnly = true)
    public Page<RunSummaryResponse> listRunAttempts(Long runId, Pageable pageable) {
        TestRun anchor = testRunRepository.findById(runId)
                .orElseThrow(() -> new NotFoundException("Test run not found: " + runId));
        Page<TestRun> page = testRunRepository.findByRunTypeAndProjectIdAndJiraIdIgnoreCase(
                RunType.INITIAL, anchor.getProjectId(), anchor.getJiraId(), pageable
        );

        String projectName = projectRepository.findById(anchor.getProjectId())
                .map(Project::getName)
                .orElse("Unknown Project");
        Map<Long, String> userNames = loadUserNames();
        Map<Long, RunFixRollup> rollups = buildRollupMap(page.getContent());
        int totalAttempts = (int) page.getTotalElements();

        return page.map(attempt -> toSummary(
                attempt,
                projectName,
                userNames.get(attempt.getTriggeredBy()),
                totalAttempts,
                rollups.getOrDefault(attempt.getId(), emptyRollup())
        ));
    }

    @Transactional(readOnly = true)
    public Page<RunSummaryResponse> listReverifyRuns(Long parentRunId, ReverifyFilter filter, Pageable pageable) {
        TestRun parent = testRunRepository.findById(parentRunId)
                .orElseThrow(() -> new NotFoundException("Test run not found: " + parentRunId));

        String search = filter != null && filter.search() != null && !filter.search().isBlank()
                ? filter.search().trim()
                : null;
        Page<TestRun> page = testRunRepository.findReverifyRunsFiltered(parentRunId, search, pageable);

        String projectName = projectRepository.findById(parent.getProjectId())
                .map(Project::getName)
                .orElse("Unknown Project");
        Map<Long, String> userNames = loadUserNames();

        return page.map(child -> toSummary(
                child,
                projectName,
                userNames.get(child.getTriggeredBy()),
                1,
                emptyRollup()
        ));
    }

    @Transactional(readOnly = true)
    public RunDetailResponse getRunDetail(Long runId) {
        TestRun run = testRunRepository.findById(runId)
                .orElseThrow(() -> new NotFoundException("Test run not found: " + runId));
        Project project = projectRepository.findById(run.getProjectId())
                .orElseThrow(() -> new NotFoundException("Project not found: " + run.getProjectId()));
        return buildDetail(run, project.getName());
    }

    public RunDetailResponse buildDetail(TestRun run, String projectName) {
        List<RunEventResponse> events = runEventRepository.findByRunIdOrderByCreatedAtAscIdAsc(run.getId()).stream()
                .map(e -> new RunEventResponse(e.getId(), e.getStage(), e.getStatus(), e.getMessage(), e.getCreatedAt()))
                .toList();
        List<TestCase> allCases = testCaseRepository.findByRunIdOrderByIdAsc(run.getId());
        Map<Long, TestCategory> categoryByCaseId = allCases.stream()
                .collect(Collectors.toMap(TestCase::getId, TestCase::getCategory, (a, b) -> a));
        Map<Long, String> userNames = loadUserNames();
        List<RcaPlan> allPlans = rcaPlanRepository.findByRunIdOrderByIdDesc(run.getId());

        Map<String, CaseReverifyInfo> reverifyByCode = run.getRunType() == RunType.INITIAL
                ? buildLatestCaseReverifyMap(run.getId(), userNames)
                : Map.of();

        List<TestCaseResponse> testCases = allCases.stream()
                .map(tc -> toTestCaseResponse(tc, reverifyByCode.get(tc.getCode().trim().toUpperCase())))
                .toList();
        List<RcaPlanResponse> rcaPlans = allPlans.stream()
                .map(plan -> toRcaPlanResponse(plan, userNames, categoryByCaseId))
                .toList();

        RunFixRollup fixRollup = run.getRunType() == RunType.INITIAL
                ? buildRollupMap(List.of(run)).getOrDefault(run.getId(), emptyRollup())
                : emptyRollup();
        int attemptCount = run.getRunType() == RunType.INITIAL
                ? buildAttemptCountMap(List.of(run)).getOrDefault(run.getId(), 1)
                : 1;

        return new RunDetailResponse(
                run.getId(),
                run.getProjectId(),
                projectName,
                run.getJiraId(),
                run.getJiraTitle(),
                run.getJiraDescription(),
                run.getJiraAssigneeEmail(),
                run.getLocalRepoPath(),
                run.getRunType(),
                run.getParentRunId(),
                run.getStatus(),
                run.getAiSummary(),
                run.getTotalCount(),
                run.getPassedCount(),
                run.getFailedCount(),
                run.getSkippedCount(),
                run.isPinned(),
                run.getTriggeredBy(),
                userNames.get(run.getTriggeredBy()),
                run.getStartedAt(),
                run.getFinishedAt(),
                attemptCount,
                fixRollup,
                events,
                testCases,
                rcaPlans
        );
    }

    private Map<Long, String> loadUserNames() {
        return userRepository.findAll().stream()
                .collect(Collectors.toMap(User::getId, User::getName, (a, b) -> a));
    }

    private RcaPlanResponse toRcaPlanResponse(
            RcaPlan plan,
            Map<Long, String> userNames,
            Map<Long, TestCategory> categoryByCaseId
    ) {
        String requester = userNames.getOrDefault(plan.getRequestedBy(), "User #" + plan.getRequestedBy());
        String approver = plan.getApprovedBy() == null
                ? null
                : userNames.getOrDefault(plan.getApprovedBy(), "User #" + plan.getApprovedBy());
        TestCategory category = plan.getTestCaseId() != null ? categoryByCaseId.get(plan.getTestCaseId()) : null;
        return new RcaPlanResponse(
                plan.getId(),
                plan.getRunId(),
                plan.getTestCaseId(),
                plan.getTestCaseCode(),
                category,
                plan.getRequestedBy(),
                requester,
                plan.getRootCauseSummary(),
                plan.getIssueCategory(),
                plan.getProposedDiff(),
                parseStringList(plan.getAffectedFilesJson()),
                plan.getApprovalStatus(),
                plan.getApprovedBy(),
                approver,
                plan.getRejectionReason(),
                plan.getApprovedAt(),
                plan.getExecutedAt()
        );
    }

    private record CaseReverifyInfo(
            Long reverifyRunId,
            TestCaseStatus reverifyStatus,
            String reverifiedByName,
            Instant reverifiedAt,
            String reverifyErrorMessage,
            String reverifyLogPath,
            String reverifyScreenshotPath,
            String reverifyVideoPath,
            Long reverifyDurationMs
    ) {
    }

    private Map<String, CaseReverifyInfo> buildLatestCaseReverifyMap(Long parentRunId, Map<Long, String> userNames) {
        List<TestRun> children = testRunRepository.findByParentRunIdIn(List.of(parentRunId)).stream()
                .filter(c -> c.getRunType() == RunType.REVERIFY)
                .sorted((a, b) -> Long.compare(b.getId(), a.getId()))
                .toList();
        if (children.isEmpty()) {
            return Map.of();
        }
        List<Long> childIds = children.stream().map(TestRun::getId).toList();
        Map<Long, List<TestCase>> casesByChildId = testCaseRepository.findByRunIdIn(childIds).stream()
                .collect(Collectors.groupingBy(TestCase::getRunId));

        Map<String, CaseReverifyInfo> byCode = new HashMap<>();
        for (TestRun child : children) {
            boolean childActive = child.getStatus() == RunStatus.QUEUED
                    || child.getStatus() == RunStatus.ANALYZING
                    || child.getStatus() == RunStatus.RUNNING
                    || child.getStatus() == RunStatus.FIXING;
            String actorName = child.getTriggeredBy() != null ? userNames.get(child.getTriggeredBy()) : null;
            Instant when = child.getFinishedAt() != null ? child.getFinishedAt() : child.getStartedAt();

            for (TestCase ctc : casesByChildId.getOrDefault(child.getId(), List.of())) {
                String code = ctc.getCode().trim().toUpperCase();
                TestCaseStatus effectiveStatus = childActive && ctc.getStatus() == TestCaseStatus.PENDING
                        ? TestCaseStatus.RUNNING
                        : ctc.getStatus();
                byCode.putIfAbsent(code, new CaseReverifyInfo(
                        child.getId(),
                        effectiveStatus,
                        actorName,
                        when,
                        ctc.getErrorMessage(),
                        ctc.getLogPath(),
                        ctc.getScreenshotPath(),
                        ctc.getVideoPath(),
                        ctc.getDurationMs()
                ));
            }
        }
        return byCode;
    }

    private TestCaseResponse toTestCaseResponse(TestCase tc, CaseReverifyInfo reverifyInfo) {
        return new TestCaseResponse(
                tc.getId(),
                tc.getCode(),
                tc.getCategory(),
                tc.getTitle(),
                tc.getPreconditions(),
                parseStringList(tc.getStepsJson()),
                tc.getExpectedResult(),
                tc.isSelected(),
                tc.getStatus(),
                tc.getDurationMs(),
                tc.getErrorMessage(),
                tc.getLogPath(),
                tc.getScreenshotPath(),
                tc.getVideoPath(),
                tc.getTracePath(),
                reverifyInfo != null ? reverifyInfo.reverifyRunId() : null,
                reverifyInfo != null ? reverifyInfo.reverifyStatus() : null,
                reverifyInfo != null ? reverifyInfo.reverifiedByName() : null,
                reverifyInfo != null ? reverifyInfo.reverifiedAt() : null,
                reverifyInfo != null ? reverifyInfo.reverifyErrorMessage() : null,
                reverifyInfo != null ? reverifyInfo.reverifyLogPath() : null,
                reverifyInfo != null ? reverifyInfo.reverifyScreenshotPath() : null,
                reverifyInfo != null ? reverifyInfo.reverifyVideoPath() : null,
                reverifyInfo != null ? reverifyInfo.reverifyDurationMs() : null
        );
    }

    private List<String> parseStringList(String rawJson) {
        try {
            return objectMapper.readValue(rawJson, new TypeReference<>() {});
        } catch (JsonProcessingException ex) {
            log.warn("Failed parsing JSON list: {}", ex.getMessage(), ex);
            return List.of();
        }
    }

    private static RunFixRollup emptyRollup() {
        return new RunFixRollup(0, 0, 0, 0, 0, 0);
    }

    private Map<Long, RunFixRollup> buildRollupMap(List<TestRun> runs) {
        Map<Long, RunFixRollup> result = new HashMap<>();
        if (runs.isEmpty()) {
            return result;
        }
        List<Long> runIds = runs.stream().map(TestRun::getId).toList();
        List<TestRun> allChildren = testRunRepository.findByParentRunIdIn(runIds).stream()
                .filter(c -> c.getRunType() == RunType.REVERIFY)
                .toList();
        Map<Long, List<TestRun>> childrenByParent = allChildren.stream()
                .collect(Collectors.groupingBy(TestRun::getParentRunId));
        Map<Long, List<RcaPlan>> plansByRun = rcaPlanRepository.findByRunIdIn(runIds).stream()
                .collect(Collectors.groupingBy(RcaPlan::getRunId));

        List<Long> caseRunIds = new java.util.ArrayList<>(runIds);
        allChildren.forEach(c -> caseRunIds.add(c.getId()));
        Map<Long, List<TestCase>> casesByRunId = testCaseRepository.findByRunIdIn(caseRunIds).stream()
                .collect(Collectors.groupingBy(TestCase::getRunId));

        for (TestRun run : runs) {
            result.put(
                    run.getId(),
                    computeRollup(
                            run,
                            casesByRunId.getOrDefault(run.getId(), List.of()),
                            childrenByParent.getOrDefault(run.getId(), List.of()),
                            plansByRun.getOrDefault(run.getId(), List.of()),
                            casesByRunId
                    )
            );
        }
        return result;
    }

    private RunFixRollup computeRollup(
            TestRun parentRun,
            List<TestCase> parentCases,
            List<TestRun> children,
            List<RcaPlan> plans,
            Map<Long, List<TestCase>> casesByRunId
    ) {
        int passed = 0;
        int failed = 0;
        for (TestRun child : children) {
            if (child.getStatus() == RunStatus.COMPLETED && child.getFailedCount() == 0) {
                passed++;
            } else if (child.getFailedCount() > 0 || child.getStatus() == RunStatus.FAILED || child.getStatus() == RunStatus.REPORT_READY) {
                failed++;
            }
        }
        int pending = (int) plans.stream().filter(p -> p.getApprovalStatus() == ApprovalStatus.PENDING).count();

        List<TestCase> failedParentCases = parentCases.stream()
                .filter(tc -> tc.getStatus() == TestCaseStatus.FAILED)
                .toList();
        Set<String> failedCodes = failedParentCases.stream()
                .map(tc -> tc.getCode().trim().toUpperCase())
                .collect(Collectors.toSet());

        Map<String, TestCaseStatus> latestReverifyByCode = new HashMap<>();
        children.stream()
                .sorted((a, b) -> Long.compare(b.getId(), a.getId()))
                .forEach(child -> {
                    if (child.getStatus() != RunStatus.COMPLETED && child.getStatus() != RunStatus.FAILED && child.getStatus() != RunStatus.REPORT_READY) {
                        return;
                    }
                    for (TestCase ctc : casesByRunId.getOrDefault(child.getId(), List.of())) {
                        String code = ctc.getCode().trim().toUpperCase();
                        latestReverifyByCode.putIfAbsent(code, ctc.getStatus());
                    }
                });

        Set<String> pendingCodes = plans.stream()
                .filter(p -> p.getApprovalStatus() == ApprovalStatus.PENDING)
                .map(RcaPlan::getTestCaseCode)
                .filter(c -> c != null && !c.isBlank())
                .map(c -> c.trim().toUpperCase())
                .collect(Collectors.toSet());

        int fixedFailedCases;
        int openFailedCases;
        if (!failedParentCases.isEmpty()) {
            fixedFailedCases = (int) failedParentCases.stream()
                    .filter(tc -> {
                        String code = tc.getCode().trim().toUpperCase();
                        return !pendingCodes.contains(code)
                                && latestReverifyByCode.get(code) == TestCaseStatus.PASSED;
                    })
                    .count();
            openFailedCases = Math.max(0, failedCodes.size() - fixedFailedCases);
        } else if (parentRun.getFailedCount() > 0) {
            fixedFailedCases = Math.min(parentRun.getFailedCount(), passed);
            openFailedCases = Math.max(0, parentRun.getFailedCount() - fixedFailedCases);
        } else {
            fixedFailedCases = 0;
            openFailedCases = 0;
        }

        return new RunFixRollup(
                children.size(),
                passed,
                failed,
                pending,
                fixedFailedCases,
                openFailedCases
        );
    }

    private Map<Long, Integer> buildAttemptCountMap(List<TestRun> runs) {
        Map<Long, Integer> byRunId = new HashMap<>();
        List<Long> projectIds = runs.stream().map(TestRun::getProjectId).distinct().toList();
        if (projectIds.isEmpty()) {
            return byRunId;
        }
        Map<String, Integer> countByStory = new HashMap<>();
        for (Object[] row : testRunRepository.findInitialRunStatesByProjects(projectIds)) {
            Long id = ((Number) row[0]).longValue();
            Long projectId = ((Number) row[1]).longValue();
            String jiraUpper = String.valueOf(row[2]);
            String key = projectId + "::" + jiraUpper;
            int nextCount = countByStory.getOrDefault(key, 0) + 1;
            countByStory.put(key, nextCount);
        }
        for (TestRun run : runs) {
            String key = run.getProjectId() + "::" + run.getJiraId().trim().toUpperCase();
            byRunId.put(run.getId(), countByStory.getOrDefault(key, 1));
        }
        return byRunId;
    }

    private RunSummaryResponse toSummary(
            TestRun run,
            String projectName,
            String triggeredByName,
            int attemptCount,
            RunFixRollup fixRollup
    ) {
        return new RunSummaryResponse(
                run.getId(),
                run.getProjectId(),
                projectName,
                run.getJiraId(),
                run.getJiraTitle(),
                run.getLocalRepoPath(),
                run.getRunType(),
                run.getParentRunId(),
                run.getStatus(),
                run.getTotalCount(),
                run.getPassedCount(),
                run.getFailedCount(),
                run.getSkippedCount(),
                run.isPinned(),
                run.getTriggeredBy(),
                triggeredByName,
                run.getStartedAt(),
                run.getFinishedAt(),
                attemptCount,
                fixRollup
        );
    }
}
