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
import com.aianalyzer.exception.ForbiddenException;
import com.aianalyzer.exception.NotFoundException;
import com.aianalyzer.repository.ProjectRepository;
import com.aianalyzer.repository.RcaPlanRepository;
import com.aianalyzer.repository.RunEventRepository;
import com.aianalyzer.repository.TestCaseRepository;
import com.aianalyzer.repository.TestRunRepository;
import com.aianalyzer.repository.UserRepository;
import com.aianalyzer.security.AuthenticatedUser;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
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
    public Page<RunSummaryResponse> listRuns(
            RunFilter filter,
            AuthenticatedUser currentUser,
            Pageable pageable
    ) {
        String normalizedJira = filter.jiraId() != null && !filter.jiraId().isBlank()
                ? filter.jiraId().trim()
                : null;
        boolean engineerOnly = currentUser.role().isEngineer();
        Page<TestRun> runs;
        if (engineerOnly || Boolean.TRUE.equals(filter.assignedToMe())) {
            runs = testRunRepository.findLatestAssignedInitialRunsFiltered(
                    currentUser.id(), filter.projectId(), normalizedJira, filter.status(), pageable
            );
        } else {
            runs = testRunRepository.findLatestInitialRunsFiltered(
                    filter.projectId(), normalizedJira, filter.status(), pageable
            );
        }

        Map<Long, String> projectNames = projectRepository.findAll().stream()
                .collect(Collectors.toMap(Project::getId, Project::getName));
        Map<Long, User> usersById = userRepository.findAll().stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));
        Map<Long, RunFixRollup> rollupsByRunId = buildRollupMap(runs.getContent(), currentUser);
        Map<String, Integer> attemptCounts = buildAttemptCountMap(runs.getContent());

        return runs.map(run -> toSummary(
                run,
                projectNames.getOrDefault(run.getProjectId(), "Unknown Project"),
                usersById.get(run.getAssignedToUserId()),
                usersById.get(run.getClosedByUserId()),
                new StoryStats(
                        attemptCounts.getOrDefault(storyKey(run.getProjectId(), run.getJiraId()), 1),
                        rollupsByRunId.getOrDefault(run.getId(), emptyRollup())
                )
        ));
    }

    /**
     * Lists all INITIAL run attempts sharing the same project and Jira story ID, newest first.
     */
    @Transactional(readOnly = true)
    public Page<RunSummaryResponse> listRunAttempts(
            Long runId,
            AuthenticatedUser currentUser,
            Pageable pageable
    ) {
        TestRun anchor = testRunRepository.findById(runId)
                .orElseThrow(() -> new NotFoundException("Test run not found: " + runId));
        Page<TestRun> page = currentUser.role().isEngineer()
                ? testRunRepository.findAssignedInitialRunsFiltered(
                        currentUser.id(), anchor.getProjectId(), anchor.getJiraId(), pageable
                )
                : testRunRepository.findByRunTypeAndProjectIdAndJiraIdIgnoreCase(
                        RunType.INITIAL, anchor.getProjectId(), anchor.getJiraId(), pageable
                );

        String projectName = projectRepository.findById(anchor.getProjectId())
                .map(Project::getName)
                .orElse("Unknown Project");
        Map<Long, User> usersById = userRepository.findAll().stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));
        Map<Long, RunFixRollup> rollups = buildRollupMap(page.getContent(), currentUser);
        int totalAttempts = (int) page.getTotalElements();

        return page.map(attempt -> toSummary(
                attempt,
                projectName,
                usersById.get(attempt.getAssignedToUserId()),
                usersById.get(attempt.getClosedByUserId()),
                new StoryStats(
                        totalAttempts,
                        rollups.getOrDefault(attempt.getId(), emptyRollup())
                )
        ));
    }

    /**
     * Lists paginated REVERIFY runs for a parent run, scoped strictly for Engineers.
     */
    @Transactional(readOnly = true)
    public Page<RunSummaryResponse> listReverifyRuns(
            Long parentRunId,
            ReverifyFilter filter,
            AuthenticatedUser currentUser,
            Pageable pageable
    ) {
        TestRun parent = testRunRepository.findById(parentRunId)
                .orElseThrow(() -> new NotFoundException("Test run not found: " + parentRunId));

        Page<TestRun> page;
        if (currentUser.role().isEngineer()) {
            page = testRunRepository.findByParentRunIdAndAssignedToUserId(parentRunId, currentUser.id(), pageable);
        } else {
            String search = filter != null && filter.search() != null && !filter.search().isBlank()
                    ? filter.search().trim()
                    : null;
            page = testRunRepository.findReverifyRunsFiltered(
                    parentRunId,
                    filter != null ? filter.department() : null,
                    search,
                    pageable
            );
        }

        String projectName = projectRepository.findById(parent.getProjectId())
                .map(Project::getName)
                .orElse("Unknown Project");
        Map<Long, User> usersById = userRepository.findAll().stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));

        return page.map(child -> toSummary(
                child,
                projectName,
                usersById.get(child.getAssignedToUserId()),
                usersById.get(child.getClosedByUserId()),
                new StoryStats(1, emptyRollup())
        ));
    }

    @Transactional(readOnly = true)
    public RunDetailResponse getRunDetail(Long runId) {
        return loadRunDetail(runId, null);
    }

    @Transactional(readOnly = true)
    public RunDetailResponse getRunDetail(Long runId, AuthenticatedUser currentUser) {
        return loadRunDetail(runId, currentUser);
    }

    public RunDetailResponse buildDetail(TestRun run, String projectName) {
        return buildDetail(run, projectName, null);
    }

    private RunDetailResponse loadRunDetail(Long runId, AuthenticatedUser currentUser) {
        TestRun run = testRunRepository.findById(runId)
                .orElseThrow(() -> new NotFoundException("Test run not found: " + runId));
        Project project = projectRepository.findById(run.getProjectId())
                .orElseThrow(() -> new NotFoundException("Project not found: " + run.getProjectId()));
        return buildDetail(run, project.getName(), currentUser);
    }

    public RunDetailResponse buildDetail(TestRun run, String projectName, AuthenticatedUser currentUser) {
        List<RunEventResponse> events = runEventRepository.findByRunIdOrderByCreatedAtAscIdAsc(run.getId()).stream()
                .map(e -> new RunEventResponse(e.getId(), e.getStage(), e.getStatus(), e.getMessage(), e.getCreatedAt()))
                .toList();
        List<TestCase> allCases = testCaseRepository.findByRunIdOrderByIdAsc(run.getId());
        Map<Long, TestCategory> categoryByCaseId = allCases.stream()
                .collect(Collectors.toMap(TestCase::getId, TestCase::getCategory, (a, b) -> a));
        Map<Long, User> usersById = userRepository.findAll().stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));
        Map<Long, String> userNames = usersById.values().stream()
                .collect(Collectors.toMap(User::getId, User::getName));
        List<RcaPlan> allPlans = rcaPlanRepository.findByRunIdOrderByIdDesc(run.getId());

        ScopedData scoped = scopeForUser(run, currentUser, allCases, allPlans);
        List<TestCaseResponse> testCases = scoped.cases().stream()
                .map(tc -> toTestCaseResponse(tc, userNames))
                .toList();
        List<RcaPlanResponse> rcaPlans = scoped.plans().stream()
                .map(plan -> toRcaPlanResponse(plan, userNames, categoryByCaseId))
                .toList();
        User assignee = run.getAssignedToUserId() != null ? usersById.get(run.getAssignedToUserId()) : null;
        User closedBy = run.getClosedByUserId() != null ? usersById.get(run.getClosedByUserId()) : null;
        RunFixRollup fixRollup = run.getRunType() == RunType.INITIAL
                ? buildRollupMap(List.of(run), currentUser).getOrDefault(run.getId(), emptyRollup())
                : emptyRollup();
        int attemptCount = run.getRunType() == RunType.INITIAL
                ? buildAttemptCountMap(List.of(run)).getOrDefault(storyKey(run.getProjectId(), run.getJiraId()), 1)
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
                run.getAssignedToUserId(),
                assignee != null ? assignee.getName() : null,
                assignee != null ? assignee.getEmail() : null,
                run.getAssignedDepartment(),
                run.isPinned(),
                run.getTriggeredBy(),
                run.getStartedAt(),
                run.getFinishedAt(),
                run.getClosedByUserId(),
                closedBy != null ? closedBy.getName() : null,
                run.getClosedAt(),
                run.getCloseNote(),
                attemptCount,
                fixRollup,
                events,
                testCases,
                rcaPlans
        );
    }

    private ScopedData scopeForUser(
            TestRun run,
            AuthenticatedUser currentUser,
            List<TestCase> allCases,
            List<RcaPlan> allPlans
    ) {
        if (currentUser == null || !currentUser.role().isEngineer()) {
            return new ScopedData(allCases, allPlans);
        }
        List<RcaPlan> myPlans = allPlans.stream()
                .filter(p -> currentUser.id().equals(p.getAssignedToUserId()))
                .toList();
        List<TestCase> directCases = allCases.stream()
                .filter(tc -> currentUser.id().equals(tc.getAssignedToUserId()))
                .toList();
        boolean hasAccess = !myPlans.isEmpty()
                || !directCases.isEmpty()
                || currentUser.id().equals(run.getAssignedToUserId())
                || currentUser.id().equals(run.getTriggeredBy());
        if (!hasAccess) {
            throw new ForbiddenException("You can only view runs or bugs assigned to you");
        }
        if (run.getRunType() == RunType.REVERIFY) {
            return new ScopedData(allCases, allPlans);
        }
        if (!myPlans.isEmpty() || !directCases.isEmpty()) {
            return new ScopedData(mergeScopedCases(allCases, myPlans, directCases), myPlans);
        }
        List<RcaPlan> legacyPlans = allPlans.stream()
                .filter(p -> p.getAssignedToUserId() == null || currentUser.id().equals(p.getAssignedToUserId()))
                .toList();
        List<TestCase> failedCases = allCases.stream()
                .filter(tc -> tc.getStatus() == TestCaseStatus.FAILED)
                .toList();
        return new ScopedData(failedCases, legacyPlans);
    }

    private List<TestCase> mergeScopedCases(List<TestCase> allCases, List<RcaPlan> plans, List<TestCase> directCases) {
        Set<Long> myCaseIds = plans.stream()
                .map(RcaPlan::getTestCaseId)
                .filter(java.util.Objects::nonNull)
                .collect(Collectors.toSet());
        directCases.forEach(tc -> myCaseIds.add(tc.getId()));
        Set<String> myCaseCodes = plans.stream()
                .map(RcaPlan::getTestCaseCode)
                .filter(c -> c != null && !c.isBlank())
                .map(String::toUpperCase)
                .collect(Collectors.toSet());
        return allCases.stream()
                .filter(tc -> myCaseIds.contains(tc.getId()) || myCaseCodes.contains(tc.getCode().toUpperCase()))
                .toList();
    }

    private record ScopedData(List<TestCase> cases, List<RcaPlan> plans) {
    }

    private RcaPlanResponse toRcaPlanResponse(
            RcaPlan plan,
            Map<Long, String> userNames,
            Map<Long, TestCategory> categoryByCaseId
    ) {
        String requester = userNames.getOrDefault(plan.getRequestedBy(), "User #" + plan.getRequestedBy());
        String assignee = plan.getAssignedToUserId() == null
                ? null
                : userNames.getOrDefault(plan.getAssignedToUserId(), "User #" + plan.getAssignedToUserId());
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
                plan.getAssignedToUserId(),
                assignee,
                plan.getAssignedDepartment(),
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

    private TestCaseResponse toTestCaseResponse(TestCase tc, Map<Long, String> userNames) {
        String assignee = tc.getAssignedToUserId() == null
                ? null
                : userNames.getOrDefault(tc.getAssignedToUserId(), "User #" + tc.getAssignedToUserId());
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
                tc.getAssignedToUserId(),
                assignee,
                tc.getAssignedDepartment()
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

    private Map<Long, RunFixRollup> buildRollupMap(List<TestRun> runs, AuthenticatedUser currentUser) {
        Map<Long, RunFixRollup> result = new HashMap<>();
        if (runs.isEmpty()) {
            return result;
        }
        List<Long> runIds = runs.stream().map(TestRun::getId).toList();
        boolean engineerOnly = currentUser != null && currentUser.role().isEngineer();
        List<TestRun> allChildren = testRunRepository.findByParentRunIdIn(runIds).stream()
                .filter(c -> c.getRunType() == RunType.REVERIFY)
                .filter(c -> !engineerOnly || currentUser.id().equals(c.getAssignedToUserId()))
                .toList();
        Map<Long, List<TestRun>> childrenByParent = allChildren.stream()
                .collect(Collectors.groupingBy(TestRun::getParentRunId));
        Map<Long, List<RcaPlan>> plansByRun = rcaPlanRepository.findByRunIdIn(runIds).stream()
                .filter(p -> !engineerOnly || currentUser.id().equals(p.getAssignedToUserId()))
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

        Set<String> failedCodes = parentCases.stream()
                .filter(tc -> tc.getStatus() == TestCaseStatus.FAILED)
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

        int fixedFailedCases;
        int openFailedCases;
        if (!failedCodes.isEmpty()) {
            fixedFailedCases = (int) failedCodes.stream()
                    .filter(code -> latestReverifyByCode.get(code) == TestCaseStatus.PASSED)
                    .count();
            openFailedCases = Math.max(0, failedCodes.size() - fixedFailedCases);
        } else if (parentRun.getFailedCount() > 0) {
            fixedFailedCases = Math.min(parentRun.getFailedCount(), passed);
            openFailedCases = Math.max(0, parentRun.getFailedCount() - fixedFailedCases);
        } else {
            fixedFailedCases = 0;
            openFailedCases = 0;
        }

        return new RunFixRollup(children.size(), passed, failed, pending, fixedFailedCases, openFailedCases);
    }

    private Map<String, Integer> buildAttemptCountMap(List<TestRun> runs) {
        Map<String, Integer> counts = new HashMap<>();
        List<Long> projectIds = runs.stream().map(TestRun::getProjectId).distinct().toList();
        if (projectIds.isEmpty()) {
            return counts;
        }
        for (Object[] row : testRunRepository.countInitialAttemptsByProjects(projectIds)) {
            Long projectId = ((Number) row[0]).longValue();
            String jiraUpper = String.valueOf(row[1]);
            int cnt = ((Number) row[2]).intValue();
            counts.put(projectId + "::" + jiraUpper, cnt);
        }
        return counts;
    }

    private String storyKey(Long projectId, String jiraId) {
        return projectId + "::" + (jiraId != null ? jiraId.trim().toUpperCase() : "");
    }

    private record StoryStats(int attemptCount, RunFixRollup fixRollup) {
    }

    private RunSummaryResponse toSummary(
            TestRun run,
            String projectName,
            User assignee,
            User closedBy,
            StoryStats stats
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
                run.getAssignedToUserId(),
                assignee != null ? assignee.getName() : null,
                assignee != null ? assignee.getEmail() : null,
                run.getAssignedDepartment(),
                run.isPinned(),
                run.getTriggeredBy(),
                run.getStartedAt(),
                run.getFinishedAt(),
                run.getClosedByUserId(),
                closedBy != null ? closedBy.getName() : null,
                run.getClosedAt(),
                run.getCloseNote(),
                stats.attemptCount(),
                stats.fixRollup()
        );
    }
}
