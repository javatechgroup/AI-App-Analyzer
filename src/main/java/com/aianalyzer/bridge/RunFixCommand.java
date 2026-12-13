package com.aianalyzer.bridge;

import com.aianalyzer.bridge.RunExecutionCommand.SelectedTestItem;
import java.util.List;

public record RunFixCommand(
        Long originalRunId,
        Long reverifyRunId,
        String jiraId,
        String jiraTitle,
        String localRepoPath,
        String appBaseUrl,
        String callbackBaseUrl,
        String rawCallbackToken,
        String rootCauseSummary,
        String proposedDiff,
        List<String> affectedFiles,
        List<SelectedTestItem> testsToReverify
) {
}
