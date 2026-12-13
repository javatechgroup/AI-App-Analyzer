package com.aianalyzer.dto;

import com.aianalyzer.domain.Department;
import com.aianalyzer.domain.IssueCategory;
import com.aianalyzer.domain.TestCaseStatus;
import com.aianalyzer.domain.TestCategory;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

public final class CallbackDto {

    private CallbackDto() {
    }

    public record ProgressCallbackRequest(
            @NotBlank @Size(max = 40) String stage,
            @NotBlank @Size(max = 20) String status,
            @NotBlank @Size(max = 1000) String message,
            String runStatus
    ) {
    }

    public record TestCaseProgressCallbackRequest(
            @NotBlank @Size(max = 30) String code,
            @NotNull TestCaseStatus status,
            @Size(max = 500) String message
    ) {
    }

    public record GeneratedTestCaseItem(
            @NotBlank @Size(max = 30) String code,
            @NotNull TestCategory category,
            @NotBlank @Size(max = 300) String title,
            String preconditions,
            @NotEmpty List<String> steps,
            @NotBlank String expectedResult
    ) {
    }

    public record TestCasesCallbackRequest(
            @NotEmpty @Valid List<GeneratedTestCaseItem> testCases
    ) {
    }

    public record ExecutionResultItem(
            @NotBlank @Size(max = 30) String code,
            @NotNull TestCaseStatus status,
            Long durationMs,
            String errorMessage,
            String logPath,
            String screenshotPath,
            String videoPath,
            String tracePath
    ) {
    }

    public record ReportCallbackRequest(
            @NotBlank String aiSummary,
            @NotEmpty @Valid List<ExecutionResultItem> results
    ) {
    }

    public record RcaCallbackRequest(
            @NotBlank String rootCauseSummary,
            @NotNull IssueCategory issueCategory,
            @NotEmpty List<String> affectedFiles,
            @NotBlank String proposedDiff,
            Long requestedByUserId,
            @Size(max = 30) String testCaseCode,
            Department assignedDepartment,
            Long assignedToUserId
    ) {
    }

    public record RcaBatchCallbackRequest(
            @NotEmpty @Valid List<RcaCallbackRequest> plans
    ) {
    }
}
