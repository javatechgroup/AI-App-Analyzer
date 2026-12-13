package com.aianalyzer.controller;

import com.aianalyzer.dto.CallbackDto.ProgressCallbackRequest;
import com.aianalyzer.dto.CallbackDto.RcaBatchCallbackRequest;
import com.aianalyzer.dto.CallbackDto.RcaCallbackRequest;
import com.aianalyzer.dto.CallbackDto.ReportCallbackRequest;
import com.aianalyzer.dto.CallbackDto.TestCaseProgressCallbackRequest;
import com.aianalyzer.dto.CallbackDto.TestCasesCallbackRequest;
import com.aianalyzer.service.AgentCallbackService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/internal/runs/{runId}")
public class InternalAgentCallbackController {

    private final AgentCallbackService agentCallbackService;

    public InternalAgentCallbackController(AgentCallbackService agentCallbackService) {
        this.agentCallbackService = agentCallbackService;
    }

    @PostMapping("/progress")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void reportProgress(
            @PathVariable Long runId,
            @RequestHeader("X-Run-Callback-Token") String callbackToken,
            @Valid @RequestBody ProgressCallbackRequest request
    ) {
        agentCallbackService.verifyRunToken(runId, callbackToken);
        agentCallbackService.recordProgress(runId, request);
    }

    @PostMapping("/test-cases")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void submitTestCases(
            @PathVariable Long runId,
            @RequestHeader("X-Run-Callback-Token") String callbackToken,
            @Valid @RequestBody TestCasesCallbackRequest request
    ) {
        agentCallbackService.verifyRunToken(runId, callbackToken);
        agentCallbackService.recordGeneratedTestCases(runId, request);
    }

    @PostMapping("/test-case-progress")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void reportTestCaseProgress(
            @PathVariable Long runId,
            @RequestHeader("X-Run-Callback-Token") String callbackToken,
            @Valid @RequestBody TestCaseProgressCallbackRequest request
    ) {
        agentCallbackService.verifyRunToken(runId, callbackToken);
        agentCallbackService.recordTestCaseProgress(runId, request);
    }

    @PostMapping("/report")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void submitReport(
            @PathVariable Long runId,
            @RequestHeader("X-Run-Callback-Token") String callbackToken,
            @Valid @RequestBody ReportCallbackRequest request
    ) {
        agentCallbackService.verifyRunToken(runId, callbackToken);
        agentCallbackService.recordReport(runId, request);
    }

    @PostMapping("/rca")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void submitRca(
            @PathVariable Long runId,
            @RequestHeader("X-Run-Callback-Token") String callbackToken,
            @Valid @RequestBody RcaCallbackRequest request
    ) {
        agentCallbackService.verifyRunToken(runId, callbackToken);
        agentCallbackService.recordRcaPlan(runId, request);
    }

    @PostMapping("/rca-plans")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void submitRcaBatch(
            @PathVariable Long runId,
            @RequestHeader("X-Run-Callback-Token") String callbackToken,
            @Valid @RequestBody RcaBatchCallbackRequest request
    ) {
        agentCallbackService.verifyRunToken(runId, callbackToken);
        agentCallbackService.recordRcaPlans(runId, request);
    }
}
