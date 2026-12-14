package com.aianalyzer.dto;

import com.aianalyzer.domain.ApprovalStatus;
import com.aianalyzer.domain.IssueCategory;
import com.aianalyzer.domain.RunStatus;
import com.aianalyzer.domain.RunType;
import com.aianalyzer.domain.TestCaseStatus;
import com.aianalyzer.domain.TestCategory;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

public final class RunDto {

    private RunDto() {
    }

    public record StartRunRequest(
            @NotNull Long projectId,
            @NotBlank @Size(max = 40) String jiraId,
            @Size(max = 500) String localRepoPathOverride,
            @Size(max = 500) String customJiraTitle,
            String customJiraDescription
    ) {
    }

    public record RunFilter(
            Long projectId,
            String jiraId,
            RunStatus status
    ) {
    }

    public record ReverifyFilter(
            String search
    ) {
    }

    public record RunFixRollup(
            int totalReverifies,
            int passedReverifies,
            int failedReverifies,
            int pendingRcaPlans,
            int fixedFailedCases,
            int openFailedCases
    ) {
    }

    public record RunEventResponse(
            Long id,
            String stage,
            String status,
            String message,
            Instant createdAt
    ) {
    }

    public record TestCaseResponse(
            Long id,
            String code,
            TestCategory category,
            String title,
            String preconditions,
            List<String> steps,
            String expectedResult,
            boolean selected,
            TestCaseStatus status,
            Long durationMs,
            String errorMessage,
            String logPath,
            String screenshotPath,
            String videoPath,
            String tracePath,
            Long reverifyRunId,
            TestCaseStatus reverifyStatus,
            String reverifiedByName,
            Instant reverifiedAt,
            String reverifyErrorMessage,
            String reverifyLogPath,
            String reverifyScreenshotPath,
            String reverifyVideoPath,
            Long reverifyDurationMs
    ) {
    }

    public record UpdateTestSelectionRequest(
            @NotEmpty List<Long> selectedTestCaseIds
    ) {
    }

    public record PinRunRequest(
            boolean pinned
    ) {
    }

    public record RcaPlanResponse(
            Long id,
            Long runId,
            Long testCaseId,
            String testCaseCode,
            TestCategory testCategory,
            Long requestedBy,
            String requestedByName,
            String rootCauseSummary,
            IssueCategory issueCategory,
            String proposedDiff,
            List<String> affectedFiles,
            ApprovalStatus approvalStatus,
            Long approvedBy,
            String approvedByName,
            String rejectionReason,
            Instant approvedAt,
            Instant executedAt
    ) {
    }

    public record RunSummaryResponse(
            Long id,
            Long projectId,
            String projectName,
            String jiraId,
            String jiraTitle,
            String localRepoPath,
            RunType runType,
            Long parentRunId,
            RunStatus status,
            int totalCount,
            int passedCount,
            int failedCount,
            int skippedCount,
            boolean pinned,
            Long triggeredBy,
            String triggeredByName,
            Instant startedAt,
            Instant finishedAt,
            int attemptCount,
            RunFixRollup fixRollup
    ) {
    }

    public record RunDetailResponse(
            Long id,
            Long projectId,
            String projectName,
            String jiraId,
            String jiraTitle,
            String jiraDescription,
            String jiraAssigneeEmail,
            String localRepoPath,
            RunType runType,
            Long parentRunId,
            RunStatus status,
            String aiSummary,
            int totalCount,
            int passedCount,
            int failedCount,
            int skippedCount,
            boolean pinned,
            Long triggeredBy,
            String triggeredByName,
            Instant startedAt,
            Instant finishedAt,
            int attemptCount,
            RunFixRollup fixRollup,
            List<RunEventResponse> events,
            List<TestCaseResponse> testCases,
            List<RcaPlanResponse> rcaPlans
    ) {
    }
}
