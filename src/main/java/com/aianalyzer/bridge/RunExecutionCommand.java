package com.aianalyzer.bridge;

import com.aianalyzer.domain.TestCategory;
import java.util.List;

public record RunExecutionCommand(
        Long runId,
        String jiraId,
        String jiraTitle,
        String localRepoPath,
        String appBaseUrl,
        String callbackBaseUrl,
        String rawCallbackToken,
        List<SelectedTestItem> selectedTests
) {
    public record SelectedTestItem(
            String code,
            TestCategory category,
            String title,
            String expectedResult
    ) {
    }
}
