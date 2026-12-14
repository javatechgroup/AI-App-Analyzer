package com.aianalyzer.controller;

import com.aianalyzer.dto.RcaDto.RejectRcaRequest;
import com.aianalyzer.dto.RcaDto.RequestRcaRequest;
import com.aianalyzer.dto.RunDto.RunDetailResponse;
import com.aianalyzer.security.AuthenticatedUser;
import com.aianalyzer.service.RcaOrchestratorService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class RcaController {

    private final RcaOrchestratorService rcaOrchestratorService;

    public RcaController(RcaOrchestratorService rcaOrchestratorService) {
        this.rcaOrchestratorService = rcaOrchestratorService;
    }

    @PostMapping("/runs/{runId}/rca/request")
    public RunDetailResponse requestRca(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable Long runId,
            @Valid @RequestBody(required = false) RequestRcaRequest request
    ) {
        return rcaOrchestratorService.requestRca(currentUser, runId, request);
    }

    @PostMapping("/rca/{planId}/approve")
    public RunDetailResponse approvePlan(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable Long planId
    ) {
        return rcaOrchestratorService.approveAndExecute(currentUser, planId);
    }

    @PostMapping("/rca/{planId}/reject")
    public RunDetailResponse rejectPlan(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable Long planId,
            @Valid @RequestBody RejectRcaRequest request
    ) {
        return rcaOrchestratorService.rejectPlan(currentUser, planId, request);
    }
}
