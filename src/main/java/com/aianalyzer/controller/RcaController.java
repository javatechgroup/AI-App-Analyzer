package com.aianalyzer.controller;

import com.aianalyzer.dto.RcaDto.AssignRcaPlanRequest;
import com.aianalyzer.dto.RcaDto.AssignTestCaseRequest;
import com.aianalyzer.dto.RcaDto.RejectRcaRequest;
import com.aianalyzer.dto.RcaDto.RequestRcaRequest;
import com.aianalyzer.dto.RunDto.RunDetailResponse;
import com.aianalyzer.security.AuthenticatedUser;
import com.aianalyzer.service.RcaOrchestratorService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PatchMapping;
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
    @PreAuthorize("hasAnyRole('MANAGER', 'QA_TESTER', 'UI_DEVELOPER', 'BACKEND_DEVELOPER', 'SECURITY_ENGINEER')")
    public RunDetailResponse requestRca(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable Long runId,
            @Valid @RequestBody(required = false) RequestRcaRequest request
    ) {
        return rcaOrchestratorService.requestRca(currentUser, runId, request);
    }

    @PostMapping("/rca/{planId}/approve")
    @PreAuthorize("hasAnyRole('UI_DEVELOPER', 'BACKEND_DEVELOPER', 'SECURITY_ENGINEER')")
    public RunDetailResponse approvePlan(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable Long planId
    ) {
        return rcaOrchestratorService.approveAndExecute(currentUser, planId);
    }

    @PostMapping("/rca/{planId}/reject")
    @PreAuthorize("hasAnyRole('MANAGER', 'UI_DEVELOPER', 'BACKEND_DEVELOPER', 'SECURITY_ENGINEER')")
    public RunDetailResponse rejectPlan(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable Long planId,
            @Valid @RequestBody RejectRcaRequest request
    ) {
        return rcaOrchestratorService.rejectPlan(currentUser, planId, request);
    }

    @PatchMapping("/runs/{runId}/rca/{planId}/assign")
    @PreAuthorize("hasAnyRole('MANAGER', 'QA_TESTER', 'UI_DEVELOPER', 'BACKEND_DEVELOPER', 'SECURITY_ENGINEER')")
    public RunDetailResponse assignPlan(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable Long runId,
            @PathVariable Long planId,
            @RequestBody AssignRcaPlanRequest request
    ) {
        return rcaOrchestratorService.assignPlan(currentUser, runId, planId, request);
    }

    @PatchMapping("/runs/{runId}/test-cases/{testCaseId}/assign")
    @PreAuthorize("hasAnyRole('MANAGER', 'QA_TESTER', 'UI_DEVELOPER', 'BACKEND_DEVELOPER', 'SECURITY_ENGINEER')")
    public RunDetailResponse assignTestCase(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable Long runId,
            @PathVariable Long testCaseId,
            @RequestBody AssignTestCaseRequest request
    ) {
        return rcaOrchestratorService.assignTestCase(currentUser, runId, testCaseId, request);
    }

    @PostMapping("/runs/{runId}/rca/auto-assign")
    @PreAuthorize("hasAnyRole('MANAGER', 'QA_TESTER')")
    public RunDetailResponse autoAssignPlans(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable Long runId
    ) {
        return rcaOrchestratorService.autoRoutePlans(currentUser, runId);
    }
}
