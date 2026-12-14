package com.aianalyzer.service;

import com.aianalyzer.bridge.AgentCallbackSink;
import com.aianalyzer.domain.ApprovalStatus;
import com.aianalyzer.domain.RcaPlan;
import com.aianalyzer.domain.RunEvent;
import com.aianalyzer.domain.RunStatus;
import com.aianalyzer.domain.TestCase;
import com.aianalyzer.domain.TestCaseStatus;
import com.aianalyzer.domain.TestRun;
import com.aianalyzer.dto.CallbackDto.ExecutionResultItem;
import com.aianalyzer.dto.CallbackDto.GeneratedTestCaseItem;
import com.aianalyzer.dto.CallbackDto.ProgressCallbackRequest;
import com.aianalyzer.dto.CallbackDto.RcaBatchCallbackRequest;
import com.aianalyzer.dto.CallbackDto.RcaCallbackRequest;
import com.aianalyzer.dto.CallbackDto.ReportCallbackRequest;
import com.aianalyzer.dto.CallbackDto.TestCaseProgressCallbackRequest;
import com.aianalyzer.dto.CallbackDto.TestCasesCallbackRequest;
import com.aianalyzer.exception.ForbiddenException;
import com.aianalyzer.exception.NotFoundException;
import com.aianalyzer.repository.RcaPlanRepository;
import com.aianalyzer.repository.RunEventRepository;
import com.aianalyzer.repository.TestCaseRepository;
import com.aianalyzer.repository.TestRunRepository;
import com.aianalyzer.security.CallbackTokenService;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AgentCallbackService implements AgentCallbackSink {

    private static final Logger log = LoggerFactory.getLogger(AgentCallbackService.class);

    private final TestRunRepository testRunRepository;
    private final RunEventRepository runEventRepository;
    private final TestCaseRepository testCaseRepository;
    private final RcaPlanRepository rcaPlanRepository;
    private final CallbackTokenService callbackTokenService;
    private final SseEmitterRegistry sseEmitterRegistry;
    private final ObjectMapper objectMapper;

    public AgentCallbackService(
            TestRunRepository testRunRepository,
            RunEventRepository runEventRepository,
            TestCaseRepository testCaseRepository,
            RcaPlanRepository rcaPlanRepository,
            CallbackTokenService callbackTokenService,
            SseEmitterRegistry sseEmitterRegistry,
            ObjectMapper objectMapper
    ) {
        this.testRunRepository = testRunRepository;
        this.runEventRepository = runEventRepository;
        this.testCaseRepository = testCaseRepository;
        this.rcaPlanRepository = rcaPlanRepository;
        this.callbackTokenService = callbackTokenService;
        this.sseEmitterRegistry = sseEmitterRegistry;
        this.objectMapper = objectMapper;
    }

    @Transactional(readOnly = true)
    public void verifyRunToken(Long runId, String rawToken) {
        TestRun run = testRunRepository.findById(runId)
                .orElseThrow(() -> new NotFoundException("Test run not found: " + runId));
        if (!callbackTokenService.matches(rawToken, run.getCallbackTokenHash())) {
            throw new ForbiddenException("Invalid callback token for run " + runId);
        }
    }

    @Override
    @Transactional
    public void recordProgress(Long runId, ProgressCallbackRequest request) {
        TestRun run = testRunRepository.findById(runId)
                .orElseThrow(() -> new NotFoundException("Test run not found: " + runId));

        if (request.runStatus() != null && !request.runStatus().isBlank()) {
            try {
                run.setStatus(RunStatus.valueOf(request.runStatus().trim().toUpperCase()));
                testRunRepository.save(run);
            } catch (IllegalArgumentException ex) {
                log.warn("Ignoring unknown runStatus '{}' in progress callback for run {}", request.runStatus(), runId);
            }
        }

        RunEvent savedEvent = runEventRepository.save(
                new RunEvent(runId, request.stage().trim(), request.status().trim(), request.message().trim())
        );

        sseEmitterRegistry.publish(runId, "progress", Map.of(
                "id", savedEvent.getId(),
                "stage", savedEvent.getStage(),
                "status", savedEvent.getStatus(),
                "message", savedEvent.getMessage(),
                "runStatus", run.getStatus().name(),
                "createdAt", savedEvent.getCreatedAt().toString()
        ));
    }

    @Override
    @Transactional
    public void recordGeneratedTestCases(Long runId, TestCasesCallbackRequest request) {
        TestRun run = testRunRepository.findById(runId)
                .orElseThrow(() -> new NotFoundException("Test run not found: " + runId));

        List<TestCase> existing = testCaseRepository.findByRunIdOrderByIdAsc(runId);
        if (!existing.isEmpty()) {
            testCaseRepository.deleteAll(existing);
        }

        List<TestCase> entities = new ArrayList<>(request.testCases().size());
        for (GeneratedTestCaseItem item : request.testCases()) {
            TestCase entity = new TestCase();
            entity.setRunId(runId);
            entity.setCode(item.code().trim());
            entity.setCategory(item.category());
            entity.setTitle(item.title().trim());
            entity.setPreconditions(item.preconditions());
            entity.setStepsJson(serializeStrings(item.steps()));
            entity.setExpectedResult(item.expectedResult().trim());
            entity.setSelected(true);
            entity.setStatus(TestCaseStatus.PENDING);
            entities.add(entity);
        }
        testCaseRepository.saveAll(entities);

        run.setStatus(RunStatus.AWAITING_SELECTION);
        run.setTotalCount(request.testCases().size());
        testRunRepository.save(run);

        RunEvent event = runEventRepository.save(new RunEvent(
                runId,
                "TEST_CASES_READY",
                "DONE",
                "Generated " + request.testCases().size() + " test cases across Backend, Frontend, and Security"
        ));

        sseEmitterRegistry.publish(runId, "test-cases-ready", Map.of(
                "runId", runId,
                "count", request.testCases().size(),
                "runStatus", run.getStatus().name(),
                "event", Map.of(
                        "id", event.getId(),
                        "stage", event.getStage(),
                        "status", event.getStatus(),
                        "message", event.getMessage(),
                        "createdAt", event.getCreatedAt().toString()
                )
        ));
    }

    @Override
    @Transactional
    public void recordTestCaseProgress(Long runId, TestCaseProgressCallbackRequest request) {
        List<TestCase> cases = testCaseRepository.findByRunIdOrderByIdAsc(runId);
        cases.stream()
                .filter(tc -> tc.getCode().equalsIgnoreCase(request.code().trim()))
                .findFirst()
                .ifPresent(tc -> {
                    tc.setStatus(request.status());
                    testCaseRepository.save(tc);
                });

        if (request.message() != null && !request.message().isBlank()) {
            runEventRepository.save(new RunEvent(
                    runId,
                    "TEST_" + request.code().trim().toUpperCase(),
                    request.status().name(),
                    request.message().trim()
            ));
        }

        sseEmitterRegistry.publish(runId, "progress", Map.of(
                "runId", runId,
                "testCaseCode", request.code().trim(),
                "testCaseStatus", request.status().name()
        ));
    }

    @Override
    @Transactional
    public void recordReport(Long runId, ReportCallbackRequest request) {
        TestRun run = testRunRepository.findById(runId)
                .orElseThrow(() -> new NotFoundException("Test run not found: " + runId));

        List<TestCase> cases = testCaseRepository.findByRunIdOrderByIdAsc(runId);
        Map<String, TestCase> byCode = cases.stream()
                .collect(Collectors.toMap(tc -> tc.getCode().toUpperCase(), Function.identity(), (a, b) -> a));

        for (ExecutionResultItem item : request.results()) {
            TestCase tc = byCode.get(item.code().trim().toUpperCase());
            if (tc != null) {
                tc.setStatus(item.status());
                tc.setDurationMs(item.durationMs());
                tc.setErrorMessage(item.errorMessage());
                tc.setLogPath(item.logPath());
                tc.setScreenshotPath(item.screenshotPath());
                tc.setVideoPath(item.videoPath());
                tc.setTracePath(item.tracePath());
            }
        }

        int passed = 0;
        int failed = 0;
        int skipped = 0;
        for (TestCase tc : cases) {
            if (!tc.isSelected() && tc.getStatus() == TestCaseStatus.PENDING) {
                tc.setStatus(TestCaseStatus.SKIPPED);
            }
            switch (tc.getStatus()) {
                case PASSED -> passed++;
                case FAILED -> failed++;
                case SKIPPED -> skipped++;
                default -> {
                    // keep pending/running unchanged
                }
            }
        }
        testCaseRepository.saveAll(cases);

        run.setAiSummary(request.aiSummary().trim());
        run.setTotalCount(cases.size());
        run.setPassedCount(passed);
        run.setFailedCount(failed);
        run.setSkippedCount(skipped);
        run.setFinishedAt(Instant.now());
        run.setStatus(failed > 0 ? RunStatus.REPORT_READY : RunStatus.COMPLETED);
        testRunRepository.save(run);

        RunEvent event = runEventRepository.save(new RunEvent(
                runId,
                "REPORT_READY",
                "DONE",
                String.format("Execution report ready: %d passed, %d failed, %d skipped", passed, failed, skipped)
        ));

        sseEmitterRegistry.publish(runId, "report-ready", Map.of(
                "runId", runId,
                "passed", passed,
                "failed", failed,
                "skipped", skipped,
                "runStatus", run.getStatus().name(),
                "eventId", event.getId()
        ));
    }

    @Override
    @Transactional
    public void recordRcaPlan(Long runId, RcaCallbackRequest request) {
        TestRun run = testRunRepository.findById(runId)
                .orElseThrow(() -> new NotFoundException("Test run not found: " + runId));
        persistAndPublishPlans(run, List.of(request));
    }

    @Override
    @Transactional
    public void recordRcaPlans(Long runId, RcaBatchCallbackRequest request) {
        TestRun run = testRunRepository.findById(runId)
                .orElseThrow(() -> new NotFoundException("Test run not found: " + runId));
        persistAndPublishPlans(run, request.plans());
    }

    private void persistAndPublishPlans(TestRun run, List<RcaCallbackRequest> requests) {
        Long runId = run.getId();
        Map<String, TestCase> casesByCode = testCaseRepository.findByRunIdOrderByIdAsc(runId).stream()
                .collect(Collectors.toMap(tc -> tc.getCode().toUpperCase(), Function.identity(), (a, b) -> a));
        Map<String, RcaPlan> existingByCode = indexExistingPlansByCode(runId);

        List<RcaPlan> plansToSave = new ArrayList<>(requests.size());
        for (RcaCallbackRequest req : requests) {
            plansToSave.add(upsertPlanEntity(run, req, casesByCode, existingByCode));
        }
        List<RcaPlan> savedPlans = rcaPlanRepository.saveAll(plansToSave);

        run.setStatus(RunStatus.RCA_PENDING);
        testRunRepository.save(run);

        String message = savedPlans.size() == 1
                ? "RCA & Fix Plan #" + savedPlans.get(0).getId() + " ready to apply"
                : "Updated " + savedPlans.size() + " RCA & Fix Plan(s) ready to apply";

        RunEvent event = runEventRepository.save(new RunEvent(runId, "RCA_READY", "DONE", message));

        sseEmitterRegistry.publish(runId, "rca-ready", Map.of(
                "runId", runId,
                "planId", savedPlans.get(0).getId(),
                "planCount", savedPlans.size(),
                "runStatus", run.getStatus().name(),
                "eventId", event.getId()
        ));
    }

    // Keep one active RcaPlan per testCaseCode so regenerating RCA updates it cleanly instead of duplicating cards.
    private Map<String, RcaPlan> indexExistingPlansByCode(Long runId) {
        return rcaPlanRepository.findByRunIdOrderByIdDesc(runId).stream()
                .collect(Collectors.toMap(
                        p -> p.getTestCaseCode() != null ? p.getTestCaseCode().trim().toUpperCase() : "__RUN__",
                        Function.identity(),
                        (newest, older) -> newest
                ));
    }

    private RcaPlan upsertPlanEntity(
            TestRun run,
            RcaCallbackRequest req,
            Map<String, TestCase> casesByCode,
            Map<String, RcaPlan> existingByCode
    ) {
        String codeKey = req.testCaseCode() != null && !req.testCaseCode().isBlank()
                ? req.testCaseCode().trim().toUpperCase()
                : null;
        TestCase linkedCase = codeKey != null ? casesByCode.get(codeKey) : null;
        RcaPlan existing = existingByCode.get(codeKey != null ? codeKey : "__RUN__");

        RcaPlan plan = existing != null ? existing : new RcaPlan();
        plan.setRunId(run.getId());
        plan.setRequestedBy(req.requestedByUserId() != null ? req.requestedByUserId() : run.getTriggeredBy());
        plan.setRootCauseSummary(req.rootCauseSummary().trim());
        plan.setIssueCategory(req.issueCategory());
        plan.setAffectedFilesJson(serializeStrings(req.affectedFiles()));
        plan.setProposedDiff(req.proposedDiff());
        plan.setApprovalStatus(ApprovalStatus.PENDING);
        plan.setApprovedBy(null);
        plan.setApprovedAt(null);
        plan.setExecutedAt(null);
        plan.setRejectionReason(null);

        if (linkedCase != null) {
            plan.setTestCaseId(linkedCase.getId());
            plan.setTestCaseCode(linkedCase.getCode());
        } else if (codeKey != null) {
            plan.setTestCaseCode(codeKey);
        }
        return plan;
    }

    private String serializeStrings(List<String> items) {
        try {
            return objectMapper.writeValueAsString(items);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Unable to serialize list to JSON", ex);
        }
    }
}
