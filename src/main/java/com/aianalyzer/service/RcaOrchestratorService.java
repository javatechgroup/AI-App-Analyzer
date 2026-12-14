package com.aianalyzer.service;

import com.aianalyzer.bridge.AgentBridge;
import com.aianalyzer.bridge.RunFixCommand;
import com.aianalyzer.bridge.RunRcaCommand;
import com.aianalyzer.config.AppProperties;
import com.aianalyzer.dto.RcaDto.RejectRcaRequest;
import com.aianalyzer.dto.RcaDto.RequestRcaRequest;
import com.aianalyzer.dto.RunDto.RunDetailResponse;
import com.aianalyzer.security.AuthenticatedUser;
import org.springframework.stereotype.Service;

@Service
public class RcaOrchestratorService {

    private final RcaService rcaService;
    private final TestRunQueryService testRunQueryService;
    private final AgentBridge agentBridge;
    private final AppProperties appProperties;

    public RcaOrchestratorService(
            RcaService rcaService,
            TestRunQueryService testRunQueryService,
            AgentBridge agentBridge,
            AppProperties appProperties
    ) {
        this.rcaService = rcaService;
        this.testRunQueryService = testRunQueryService;
        this.agentBridge = agentBridge;
        this.appProperties = appProperties;
    }

    public RunDetailResponse requestRca(AuthenticatedUser user, Long runId, RequestRcaRequest request) {
        RunRcaCommand command = rcaService.prepareRcaRequest(user, runId, request, callbackBaseUrl());
        agentBridge.requestRca(command);
        return testRunQueryService.getRunDetail(runId);
    }

    public RunDetailResponse approveAndExecute(AuthenticatedUser user, Long planId) {
        RunFixCommand command = rcaService.approvePlanAndCreateReverifyRun(user, planId, callbackBaseUrl());
        agentBridge.applyApprovedFixAndReverify(command);
        return testRunQueryService.getRunDetail(command.reverifyRunId());
    }

    public RunDetailResponse rejectPlan(AuthenticatedUser user, Long planId, RejectRcaRequest request) {
        Long runId = rcaService.rejectPlan(user, planId, request);
        return testRunQueryService.getRunDetail(runId);
    }

    private String callbackBaseUrl() {
        return appProperties.agentBridge() != null && appProperties.agentBridge().callbackBaseUrl() != null
                ? appProperties.agentBridge().callbackBaseUrl()
                : "http://localhost:8080";
    }
}
