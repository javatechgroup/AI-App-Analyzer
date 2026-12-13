package com.aianalyzer.jira;

public interface JiraClient {
    JiraConnectionResult testConnection(String baseUrl, String email, String apiToken);

    JiraIssuePayload fetchIssue(String baseUrl, String email, String apiToken, String jiraId);
}
