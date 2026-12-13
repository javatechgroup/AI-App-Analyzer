package com.aianalyzer.dto;

import com.aianalyzer.domain.JiraMode;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public final class ProjectDto {

    private ProjectDto() {
    }

    public record SaveProjectRequest(
            @NotBlank @Size(max = 150) String name,
            @NotNull JiraMode jiraMode,
            @Size(max = 255) String jiraBaseUrl,
            @Size(max = 180) String jiraEmail,
            String jiraApiToken,
            @NotBlank @Size(max = 500) String localRepoPath,
            @NotBlank @Size(max = 255) String appBaseUrl
    ) {
    }

    public record TestJiraRequest(
            @NotNull JiraMode jiraMode,
            String jiraBaseUrl,
            String jiraEmail,
            String jiraApiToken
    ) {
    }

    public record ProjectResponse(
            Long id,
            String name,
            JiraMode jiraMode,
            String jiraBaseUrl,
            String jiraEmail,
            boolean hasJiraToken,
            String localRepoPath,
            String appBaseUrl,
            Long createdBy,
            Instant createdAt
    ) {
    }
}
