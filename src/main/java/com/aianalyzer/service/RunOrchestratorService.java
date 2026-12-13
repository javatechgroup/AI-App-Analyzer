package com.aianalyzer.service;

import com.aianalyzer.bridge.AgentBridge;
import com.aianalyzer.bridge.RunAnalysisCommand;
import com.aianalyzer.config.AppProperties;
import com.aianalyzer.domain.ApprovalStatus;
import com.aianalyzer.dto.RunDto.AssignRunRequest;
import com.aianalyzer.dto.RunDto.CloseRunRequest;
import com.aianalyzer.dto.RunDto.PinRunRequest;
import com.aianalyzer.dto.RunDto.RunDetailResponse;
import com.aianalyzer.dto.RunDto.StartRunRequest;
import com.aianalyzer.dto.RunDto.UpdateTestSelectionRequest;
import com.aianalyzer.security.AuthenticatedUser;
import com.aianalyzer.service.TestRunService.CreatedRunHandle;
import com.aianalyzer.service.TestRunService.PreparedExecutionHandle;
import org.springframework.stereotype.Service;

@Service
public class RunOrchestratorService {

    private final TestRunService testRunService;
    private final TestRunQueryService testRunQueryService;
    private final AgentCallbackService agentCallbackService;
    private final AgentBridge agentBridge;
    private final AppProperties appProperties;

    public RunOrchestratorService(
            TestRunService testRunService,
            TestRunQueryService testRunQueryService,
            AgentCallbackService agentCallbackService,
            AgentBridge agentBridge,
            AppProperties appProperties
    ) {
        this.testRunService = testRunService;
        this.testRunQueryService = testRunQueryService;
        this.agentCallbackService = agentCallbackService;
        this.agentBridge = agentBridge;
        this.appProperties = appProperties;
    }

    public RunDetailResponse initiateRun(AuthenticatedUser currentUser, StartRunRequest request) {
        CreatedRunHandle created = testRunService.createRunRecord(currentUser, request);
        String callbackBase = appProperties.agentBridge() != null && appProperties.agentBridge().callbackBaseUrl() != null
                ? appProperties.agentBridge().callbackBaseUrl()
                : "http://localhost:8080";
        RunAnalysisCommand command = new RunAnalysisCommand(
                created.runId(),
                created.jiraId(),
                created.jiraTitle(),
                created.jiraDescription(),
                created.localRepoPath(),
                created.appBaseUrl(),
                callbackBase,
                created.rawCallbackToken()
        );
        agentBridge.startAnalysis(command);
        return testRunQueryService.getRunDetail(created.runId());
    }

    public RunDetailResponse updateTestSelection(Long runId, UpdateTestSelectionRequest request) {
        testRunService.updateTestSelection(runId, request);
        return testRunQueryService.getRunDetail(runId);
    }

    public RunDetailResponse executeSelectedTests(Long runId) {
        String callbackBase = appProperties.agentBridge() != null && appProperties.agentBridge().callbackBaseUrl() != null
                ? appProperties.agentBridge().callbackBaseUrl()
                : "http://localhost:8080";
        PreparedExecutionHandle prepared = testRunService.prepareExecution(runId, callbackBase);
        agentCallbackService.recordProgress(runId, prepared.initialProgress());
        agentBridge.executeSelectedTests(prepared.command());
        return testRunQueryService.getRunDetail(runId);
    }

    public RunDetailResponse assignRun(Long runId, AssignRunRequest request) {
        testRunService.assignRun(runId, request);
        return testRunQueryService.getRunDetail(runId);
    }

    public RunDetailResponse setPinned(Long runId, PinRunRequest request) {
        testRunService.setPinned(runId, request);
        return testRunQueryService.getRunDetail(runId);
    }

    public RunDetailResponse closeRun(AuthenticatedUser currentUser, Long runId, CloseRunRequest request) {
        RunDetailResponse detail = testRunQueryService.getRunDetail(runId);
        testRunService.closeRun(currentUser, runId, request, detail.fixRollup().openFailedCases());
        return testRunQueryService.getRunDetail(runId);
    }

    public RunDetailResponse reopenRun(AuthenticatedUser currentUser, Long runId) {
        RunDetailResponse detail = testRunQueryService.getRunDetail(runId);
        boolean hasPendingRca = detail.rcaPlans().stream()
                .anyMatch(p -> p.approvalStatus() == ApprovalStatus.PENDING);
        testRunService.reopenRun(currentUser, runId, hasPendingRca);
        return testRunQueryService.getRunDetail(runId);
    }
}
