package com.aianalyzer.jira;

public record JiraConnectionResult(
        boolean connected,
        String mode,
        String message
) {
}
