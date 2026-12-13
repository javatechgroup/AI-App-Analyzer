package com.aianalyzer.jira;

public record JiraIssuePayload(
        String jiraId,
        String title,
        String description,
        String assigneeEmail
) {
}
