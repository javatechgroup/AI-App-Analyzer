package com.aianalyzer.bridge;

import com.aianalyzer.domain.TestCategory;
import java.util.List;

public record RunRcaCommand(
        Long runId,
        String jiraId,
        String jiraTitle,
        String localRepoPath,
        String callbackBaseUrl,
        String rawCallbackToken,
        Long requestedByUserId,
        String extraGuidance,
        List<FailedTestItem> failedTests
) {
    public record FailedTestItem(
            String code,
            TestCategory category,
            String title,
            String errorMessage,
            String logPath
    ) {
    }
}
