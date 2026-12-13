package com.aianalyzer.controller;

import com.aianalyzer.dto.RunDto.AssignRunRequest;
import com.aianalyzer.dto.RunDto.CloseRunRequest;
import com.aianalyzer.dto.RunDto.PinRunRequest;
import com.aianalyzer.dto.RunDto.ReverifyFilter;
import com.aianalyzer.dto.RunDto.RunDetailResponse;
import com.aianalyzer.dto.RunDto.RunFilter;
import com.aianalyzer.dto.RunDto.RunSummaryResponse;
import com.aianalyzer.dto.RunDto.StartRunRequest;
import com.aianalyzer.dto.RunDto.UpdateTestSelectionRequest;
import com.aianalyzer.dto.UserDto.UserResponse;
import com.aianalyzer.security.AuthenticatedUser;
import com.aianalyzer.service.RunOrchestratorService;
import com.aianalyzer.service.SseEmitterRegistry;
import com.aianalyzer.service.TestRunQueryService;
import com.aianalyzer.service.UserHierarchyService;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@RestController
@RequestMapping("/api/runs")
public class TestRunController {

    private final TestRunQueryService testRunQueryService;
    private final RunOrchestratorService runOrchestratorService;
    private final UserHierarchyService userHierarchyService;
    private final SseEmitterRegistry sseEmitterRegistry;

    public TestRunController(
            TestRunQueryService testRunQueryService,
            RunOrchestratorService runOrchestratorService,
            UserHierarchyService userHierarchyService,
            SseEmitterRegistry sseEmitterRegistry
    ) {
        this.testRunQueryService = testRunQueryService;
        this.runOrchestratorService = runOrchestratorService;
        this.userHierarchyService = userHierarchyService;
        this.sseEmitterRegistry = sseEmitterRegistry;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('MANAGER', 'QA_TESTER', 'UI_DEVELOPER', 'BACKEND_DEVELOPER', 'SECURITY_ENGINEER')")
    public RunDetailResponse startRun(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @Valid @RequestBody StartRunRequest request
    ) {
        return runOrchestratorService.initiateRun(currentUser, request);
    }

    @GetMapping
    public Page<RunSummaryResponse> listRuns(
            @ModelAttribute RunFilter filter,
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PageableDefault(size = 50, sort = "startedAt", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        return testRunQueryService.listRuns(filter, currentUser, pageable);
    }

    @GetMapping("/{runId}")
    public RunDetailResponse getRunDetail(
            @PathVariable Long runId,
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        return testRunQueryService.getRunDetail(runId, currentUser);
    }

    @GetMapping("/{runId}/reverify-runs")
    public Page<RunSummaryResponse> listReverifyRuns(
            @PathVariable Long runId,
            @ModelAttribute ReverifyFilter filter,
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PageableDefault(size = 20, sort = "startedAt", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        return testRunQueryService.listReverifyRuns(runId, filter, currentUser, pageable);
    }

    @GetMapping("/{runId}/attempts")
    public Page<RunSummaryResponse> listRunAttempts(
            @PathVariable Long runId,
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PageableDefault(size = 20, sort = "id", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        return testRunQueryService.listRunAttempts(runId, currentUser, pageable);
    }

    @GetMapping(value = "/{runId}/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter streamRunProgress(@PathVariable Long runId, HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-cache, no-transform");
        response.setHeader("X-Accel-Buffering", "no");
        return sseEmitterRegistry.subscribe(runId);
    }

    @PutMapping("/{runId}/test-cases/selection")
    @PreAuthorize("hasAnyRole('MANAGER', 'QA_TESTER', 'UI_DEVELOPER', 'BACKEND_DEVELOPER', 'SECURITY_ENGINEER')")
    public RunDetailResponse updateTestSelection(
            @PathVariable Long runId,
            @Valid @RequestBody UpdateTestSelectionRequest request
    ) {
        return runOrchestratorService.updateTestSelection(runId, request);
    }

    @PostMapping("/{runId}/execute")
    @PreAuthorize("hasAnyRole('MANAGER', 'QA_TESTER', 'UI_DEVELOPER', 'BACKEND_DEVELOPER', 'SECURITY_ENGINEER')")
    public RunDetailResponse executeSelectedTests(@PathVariable Long runId) {
        return runOrchestratorService.executeSelectedTests(runId);
    }

    @PatchMapping("/{runId}/assign")
    @PreAuthorize("hasAnyRole('MANAGER', 'QA_TESTER', 'UI_DEVELOPER', 'BACKEND_DEVELOPER', 'SECURITY_ENGINEER')")
    public RunDetailResponse assignRun(
            @PathVariable Long runId,
            @RequestBody AssignRunRequest request
    ) {
        return runOrchestratorService.assignRun(runId, request);
    }

    @PatchMapping("/{runId}/pin")
    public RunDetailResponse pinRun(
            @PathVariable Long runId,
            @RequestBody PinRunRequest request
    ) {
        return runOrchestratorService.setPinned(runId, request);
    }

    @PostMapping("/{runId}/close")
    @PreAuthorize("hasAnyRole('MANAGER', 'QA_TESTER')")
    public RunDetailResponse closeRun(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable Long runId,
            @RequestBody(required = false) CloseRunRequest request
    ) {
        return runOrchestratorService.closeRun(currentUser, runId, request);
    }

    @PostMapping("/{runId}/reopen")
    @PreAuthorize("hasAnyRole('MANAGER', 'QA_TESTER')")
    public RunDetailResponse reopenRun(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable Long runId
    ) {
        return runOrchestratorService.reopenRun(currentUser, runId);
    }

    @GetMapping("/assignable-users")
    public Page<UserResponse> listAssignableUsers(
            @PageableDefault(size = 100, sort = "name", direction = Sort.Direction.ASC) Pageable pageable
    ) {
        return userHierarchyService.listActiveUsers(pageable);
    }
}
