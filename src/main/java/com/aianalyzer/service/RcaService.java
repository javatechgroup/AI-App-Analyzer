package com.aianalyzer.service;

import com.aianalyzer.bridge.RunExecutionCommand.SelectedTestItem;
import com.aianalyzer.bridge.RunFixCommand;
import com.aianalyzer.bridge.RunRcaCommand;
import com.aianalyzer.bridge.RunRcaCommand.FailedTestItem;
import com.aianalyzer.domain.ApprovalStatus;
import com.aianalyzer.domain.Project;
import com.aianalyzer.domain.RcaPlan;
import com.aianalyzer.domain.RunEvent;
import com.aianalyzer.domain.RunStatus;
import com.aianalyzer.domain.RunType;
import com.aianalyzer.domain.TestCase;
import com.aianalyzer.domain.TestCaseStatus;
import com.aianalyzer.domain.TestRun;
import com.aianalyzer.dto.RcaDto.RejectRcaRequest;
import com.aianalyzer.dto.RcaDto.RequestRcaRequest;
import com.aianalyzer.exception.BadRequestException;
import com.aianalyzer.exception.NotFoundException;
import com.aianalyzer.repository.ProjectRepository;
import com.aianalyzer.repository.RcaPlanRepository;
import com.aianalyzer.repository.RunEventRepository;
import com.aianalyzer.repository.TestCaseRepository;
import com.aianalyzer.repository.TestRunRepository;
import com.aianalyzer.security.AuthenticatedUser;
import com.aianalyzer.security.CallbackTokenService;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class RcaService {

    private static final Logger log = LoggerFactory.getLogger(RcaService.class);

    private final TestRunRepository testRunRepository;
    private final ProjectRepository projectRepository;
    private final TestCaseRepository testCaseRepository;
    private final RcaPlanRepository rcaPlanRepository;
    private final RunEventRepository runEventRepository;
    private final CallbackTokenService callbackTokenService;
    private final ObjectMapper objectMapper;

    public RcaService(
            TestRunRepository testRunRepository,
            ProjectRepository projectRepository,
            TestCaseRepository testCaseRepository,
            RcaPlanRepository rcaPlanRepository,
            RunEventRepository runEventRepository,
            CallbackTokenService callbackTokenService,
            ObjectMapper objectMapper
    ) {
        this.testRunRepository = testRunRepository;
        this.projectRepository = projectRepository;
        this.testCaseRepository = testCaseRepository;
        this.rcaPlanRepository = rcaPlanRepository;
        this.runEventRepository = runEventRepository;
        this.callbackTokenService = callbackTokenService;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public RunRcaCommand prepareRcaRequest(
            AuthenticatedUser currentUser,
            Long runId,
            RequestRcaRequest request,
            String callbackBaseUrl
    ) {
        TestRun run = testRunRepository.findById(runId)
                .orElseThrow(() -> new NotFoundException("Test run not found: " + runId));

        String extraGuidance = request != null ? request.extraGuidance() : null;
        List<Long> requestedIds = request != null ? request.testCaseIds() : null;
        List<TestCase> allCases = testCaseRepository.findByRunIdOrderByIdAsc(runId);
        List<FailedTestItem> targetItems = selectTargetCases(run, allCases, requestedIds);
        if (targetItems.isEmpty()) {
            throw new BadRequestException("No eligible test cases found to analyze for RCA");
        }

        String rawToken = callbackTokenService.generateRawToken();
        run.setCallbackTokenHash(callbackTokenService.hashToken(rawToken));
        run.setStatus(RunStatus.ANALYZING);
        testRunRepository.save(run);

        runEventRepository.save(new RunEvent(
                runId,
                "RCA_REQUESTED",
                "IN_PROGRESS",
                currentUser.name() + " requested Root Cause Analysis on " + targetItems.size() + " test case(s)"
        ));

        return new RunRcaCommand(
                runId,
                run.getJiraId(),
                run.getJiraTitle(),
                run.getLocalRepoPath(),
                callbackBaseUrl,
                rawToken,
                currentUser.id(),
                extraGuidance,
                targetItems
        );
    }

    @Transactional
    public RunFixCommand approvePlanAndCreateReverifyRun(
            AuthenticatedUser actor,
            Long planId,
            String callbackBaseUrl
    ) {
        RcaPlan plan = rcaPlanRepository.findById(planId)
                .orElseThrow(() -> new NotFoundException("RCA plan not found: " + planId));
        if (plan.getApprovalStatus() != ApprovalStatus.PENDING) {
            throw new BadRequestException("RCA plan is already " + plan.getApprovalStatus());
        }

        TestRun originalRun = testRunRepository.findById(plan.getRunId())
                .orElseThrow(() -> new NotFoundException("Original run not found: " + plan.getRunId()));
        Project project = projectRepository.findById(originalRun.getProjectId())
                .orElseThrow(() -> new NotFoundException("Project not found: " + originalRun.getProjectId()));

        plan.setApprovalStatus(ApprovalStatus.APPROVED);
        plan.setApprovedBy(actor.id());
        plan.setApprovedAt(Instant.now());
        plan.setExecutedAt(Instant.now());
        rcaPlanRepository.save(plan);

        boolean hasRemainingPending = rcaPlanRepository.findByRunIdOrderByIdDesc(originalRun.getId()).stream()
                .anyMatch(p -> p.getApprovalStatus() == ApprovalStatus.PENDING);
        originalRun.setStatus(hasRemainingPending ? RunStatus.RCA_PENDING : RunStatus.COMPLETED);
        testRunRepository.save(originalRun);
        runEventRepository.save(new RunEvent(
                originalRun.getId(),
                "FIX_APPROVED",
                "DONE",
                actor.name() + " applied Resolution Plan #" + plan.getId() + " — launching REVERIFY run"
        ));

        String rawToken = callbackTokenService.generateRawToken();
        TestRun reverify = new TestRun();
        reverify.setProjectId(originalRun.getProjectId());
        reverify.setJiraId(originalRun.getJiraId());
        reverify.setJiraTitle(originalRun.getJiraTitle());
        reverify.setJiraDescription(originalRun.getJiraDescription());
        reverify.setJiraAssigneeEmail(originalRun.getJiraAssigneeEmail());
        reverify.setLocalRepoPath(originalRun.getLocalRepoPath());
        reverify.setRunType(RunType.REVERIFY);
        reverify.setParentRunId(originalRun.getId());
        reverify.setStatus(RunStatus.FIXING);
        reverify.setCallbackTokenHash(callbackTokenService.hashToken(rawToken));
        reverify.setTriggeredBy(actor.id());
        TestRun savedReverify = testRunRepository.save(reverify);

        List<TestCase> sourceCases = testCaseRepository.findByRunIdOrderByIdAsc(originalRun.getId());
        List<TestCase> copiedCases = new ArrayList<>();
        List<SelectedTestItem> itemsToReverify = new ArrayList<>();

        for (TestCase src : sourceCases) {
            if (!shouldIncludeInReverify(plan, src, sourceCases)) {
                continue;
            }
            TestCase copy = new TestCase();
            copy.setRunId(savedReverify.getId());
            copy.setCode(src.getCode());
            copy.setCategory(src.getCategory());
            copy.setTitle(src.getTitle());
            copy.setPreconditions(src.getPreconditions());
            copy.setStepsJson(src.getStepsJson());
            copy.setExpectedResult(src.getExpectedResult());
            copy.setSelected(true);
            copy.setStatus(TestCaseStatus.PENDING);
            copiedCases.add(copy);
            itemsToReverify.add(new SelectedTestItem(src.getCode(), src.getCategory(), src.getTitle(), src.getExpectedResult()));
        }
        testCaseRepository.saveAll(copiedCases);
        savedReverify.setTotalCount(copiedCases.size());
        testRunRepository.save(savedReverify);

        runEventRepository.save(new RunEvent(
                savedReverify.getId(),
                "REVERIFY_CREATED",
                "IN_PROGRESS",
                "Linked to Run #" + originalRun.getId() + " — applying local fix (no git commit) and re-verifying " + copiedCases.size() + " test(s)"
        ));

        return new RunFixCommand(
                originalRun.getId(),
                savedReverify.getId(),
                originalRun.getJiraId(),
                originalRun.getJiraTitle(),
                originalRun.getLocalRepoPath(),
                project.getAppBaseUrl(),
                callbackBaseUrl,
                rawToken,
                plan.getRootCauseSummary(),
                plan.getProposedDiff(),
                parseFiles(plan.getAffectedFilesJson()),
                itemsToReverify
        );
    }

    @Transactional
    public Long rejectPlan(AuthenticatedUser user, Long planId, RejectRcaRequest request) {
        RcaPlan plan = rcaPlanRepository.findById(planId)
                .orElseThrow(() -> new NotFoundException("RCA plan not found: " + planId));
        if (plan.getApprovalStatus() != ApprovalStatus.PENDING) {
            throw new BadRequestException("RCA plan is already " + plan.getApprovalStatus());
        }
        plan.setApprovalStatus(ApprovalStatus.REJECTED);
        plan.setApprovedBy(user.id());
        plan.setRejectionReason(request.reason().trim());
        plan.setApprovedAt(Instant.now());
        rcaPlanRepository.save(plan);

        runEventRepository.save(new RunEvent(
                plan.getRunId(),
                "FIX_REJECTED",
                "ERROR",
                user.name() + " rejected Resolution Plan #" + plan.getId() + ": " + request.reason().trim()
        ));
        return plan.getRunId();
    }

    private List<FailedTestItem> selectTargetCases(
            TestRun run,
            List<TestCase> allCases,
            List<Long> requestedCaseIds
    ) {
        Map<String, TestCase> latestFailedReverify = loadLatestFailedReverifyByCode(run.getId());
        if (requestedCaseIds != null && !requestedCaseIds.isEmpty()) {
            Set<Long> filter = Set.copyOf(requestedCaseIds);
            return allCases.stream()
                    .filter(tc -> filter.contains(tc.getId()))
                    .map(tc -> toFailedItem(tc, latestFailedReverify))
                    .toList();
        }
        List<FailedTestItem> failed = allCases.stream()
                .filter(tc -> tc.getStatus() == TestCaseStatus.FAILED)
                .map(tc -> toFailedItem(tc, latestFailedReverify))
                .toList();
        if (!failed.isEmpty()) {
            return failed;
        }
        return allCases.stream()
                .filter(TestCase::isSelected)
                .map(tc -> toFailedItem(tc, latestFailedReverify))
                .toList();
    }

    private Map<String, TestCase> loadLatestFailedReverifyByCode(Long parentRunId) {
        List<TestRun> children = testRunRepository.findByParentRunIdIn(List.of(parentRunId)).stream()
                .filter(c -> c.getRunType() == RunType.REVERIFY)
                .sorted((a, b) -> Long.compare(b.getId(), a.getId()))
                .toList();
        if (children.isEmpty()) {
            return Map.of();
        }
        List<Long> childIds = children.stream().map(TestRun::getId).toList();
        Map<Long, List<TestCase>> casesByChild = testCaseRepository.findByRunIdIn(childIds).stream()
                .collect(Collectors.groupingBy(TestCase::getRunId));

        Map<String, TestCase> latestByCode = new HashMap<>();
        for (TestRun child : children) {
            for (TestCase ctc : casesByChild.getOrDefault(child.getId(), List.of())) {
                String code = ctc.getCode().trim().toUpperCase();
                latestByCode.putIfAbsent(code, ctc);
            }
        }
        latestByCode.entrySet().removeIf(e -> e.getValue().getStatus() != TestCaseStatus.FAILED);
        return latestByCode;
    }

    private FailedTestItem toFailedItem(TestCase tc, Map<String, TestCase> latestFailedReverify) {
        TestCase latest = latestFailedReverify.get(tc.getCode().trim().toUpperCase());
        String err = latest != null && latest.getErrorMessage() != null && !latest.getErrorMessage().isBlank()
                ? latest.getErrorMessage()
                : tc.getErrorMessage();
        String logPath = latest != null && latest.getLogPath() != null && !latest.getLogPath().isBlank()
                ? latest.getLogPath()
                : tc.getLogPath();
        return new FailedTestItem(tc.getCode(), tc.getCategory(), tc.getTitle(), err, logPath);
    }

    private boolean shouldIncludeInReverify(RcaPlan plan, TestCase src, List<TestCase> sourceCases) {
        if (plan.getTestCaseId() != null) {
            return src.getId().equals(plan.getTestCaseId());
        }
        if (plan.getTestCaseCode() != null && !plan.getTestCaseCode().isBlank()) {
            return src.getCode().equalsIgnoreCase(plan.getTestCaseCode());
        }
        return src.getStatus() == TestCaseStatus.FAILED
                || (sourceCases.stream().noneMatch(c -> c.getStatus() == TestCaseStatus.FAILED) && src.isSelected());
    }

    private List<String> parseFiles(String json) {
        try {
            return objectMapper.readValue(json, new TypeReference<>() {});
        } catch (Exception ex) {
            log.warn("Failed parsing affected files JSON: {}", ex.getMessage(), ex);
            return List.of();
        }
    }
}
