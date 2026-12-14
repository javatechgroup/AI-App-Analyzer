package com.aianalyzer.controller;

import com.aianalyzer.dto.PageResponse;
import com.aianalyzer.dto.RunDto.PinRunRequest;
import com.aianalyzer.dto.RunDto.ReverifyFilter;
import com.aianalyzer.dto.RunDto.RunDetailResponse;
import com.aianalyzer.dto.RunDto.RunFilter;
import com.aianalyzer.dto.RunDto.RunSummaryResponse;
import com.aianalyzer.dto.RunDto.StartRunRequest;
import com.aianalyzer.dto.RunDto.UpdateTestSelectionRequest;
import com.aianalyzer.security.AuthenticatedUser;
import com.aianalyzer.service.RunOrchestratorService;
import com.aianalyzer.service.SseEmitterRegistry;
import com.aianalyzer.service.TestRunQueryService;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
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
    private final SseEmitterRegistry sseEmitterRegistry;

    public TestRunController(
            TestRunQueryService testRunQueryService,
            RunOrchestratorService runOrchestratorService,
            SseEmitterRegistry sseEmitterRegistry
    ) {
        this.testRunQueryService = testRunQueryService;
        this.runOrchestratorService = runOrchestratorService;
        this.sseEmitterRegistry = sseEmitterRegistry;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public RunDetailResponse startRun(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @Valid @RequestBody StartRunRequest request
    ) {
        return runOrchestratorService.initiateRun(currentUser, request);
    }

    @GetMapping
    public PageResponse<RunSummaryResponse> listRuns(
            @ModelAttribute RunFilter filter,
            @PageableDefault(size = 50, sort = "startedAt", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        return PageResponse.from(testRunQueryService.listRuns(filter, pageable));
    }

    @GetMapping("/{runId}")
    public RunDetailResponse getRunDetail(@PathVariable Long runId) {
        return testRunQueryService.getRunDetail(runId);
    }

    @GetMapping("/{runId}/reverify-runs")
    public PageResponse<RunSummaryResponse> listReverifyRuns(
            @PathVariable Long runId,
            @ModelAttribute ReverifyFilter filter,
            @PageableDefault(size = 20, sort = "startedAt", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        return PageResponse.from(testRunQueryService.listReverifyRuns(runId, filter, pageable));
    }

    @GetMapping("/{runId}/attempts")
    public PageResponse<RunSummaryResponse> listRunAttempts(
            @PathVariable Long runId,
            @PageableDefault(size = 20, sort = "id", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        return PageResponse.from(testRunQueryService.listRunAttempts(runId, pageable));
    }

    @GetMapping(value = "/{runId}/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter streamRunProgress(@PathVariable Long runId, HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-cache, no-transform");
        response.setHeader("X-Accel-Buffering", "no");
        return sseEmitterRegistry.subscribe(runId);
    }

    @PutMapping("/{runId}/test-cases/selection")
    public RunDetailResponse updateTestSelection(
            @PathVariable Long runId,
            @Valid @RequestBody UpdateTestSelectionRequest request
    ) {
        return runOrchestratorService.updateTestSelection(runId, request);
    }

    @PostMapping("/{runId}/execute")
    public RunDetailResponse executeSelectedTests(@PathVariable Long runId) {
        return runOrchestratorService.executeSelectedTests(runId);
    }

    @PatchMapping("/{runId}/pin")
    public RunDetailResponse pinRun(
            @PathVariable Long runId,
            @RequestBody PinRunRequest request
    ) {
        return runOrchestratorService.setPinned(runId, request);
    }

    @PostMapping("/{runId}/test-cases/{testCaseId}/reverify")
    public RunDetailResponse reverifyTestCase(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable Long runId,
            @PathVariable Long testCaseId
    ) {
        return runOrchestratorService.reverifyTestCase(currentUser, runId, testCaseId);
    }
}
