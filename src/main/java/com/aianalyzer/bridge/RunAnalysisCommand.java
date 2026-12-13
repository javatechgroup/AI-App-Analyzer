package com.aianalyzer.bridge;

public record RunAnalysisCommand(
        Long runId,
        String jiraId,
        String jiraTitle,
        String jiraDescription,
        String localRepoPath,
        String appBaseUrl,
        String callbackBaseUrl,
        String rawCallbackToken
) {
}
