package com.aianalyzer.service;

import com.aianalyzer.domain.JiraMode;
import com.aianalyzer.domain.Project;
import com.aianalyzer.dto.RunDto.StartRunRequest;
import com.aianalyzer.jira.JiraClientRouter;
import com.aianalyzer.jira.JiraIssuePayload;
import com.aianalyzer.security.CryptoService;
import org.springframework.stereotype.Service;

@Service
public class JiraIssueService {

    private final CryptoService cryptoService;
    private final JiraClientRouter jiraClientRouter;

    public JiraIssueService(CryptoService cryptoService, JiraClientRouter jiraClientRouter) {
        this.cryptoService = cryptoService;
        this.jiraClientRouter = jiraClientRouter;
    }

    public JiraIssuePayload resolveIssue(Project project, StartRunRequest request) {
        String jiraId = request.jiraId().trim().toUpperCase();
        String extraDesc = request.customJiraDescription() == null ? "" : request.customJiraDescription().trim();

        if (project.getJiraMode() == JiraMode.MOCK
                && request.customJiraTitle() != null && !request.customJiraTitle().isBlank()) {
            return new JiraIssuePayload(jiraId, request.customJiraTitle().trim(), extraDesc, null);
        }

        String token = cryptoService.decrypt(project.getJiraTokenEncrypted());
        JiraIssuePayload fetched = jiraClientRouter.forMode(project.getJiraMode())
                .fetchIssue(project.getJiraBaseUrl(), project.getJiraEmail(), token, jiraId);

        if (extraDesc.isBlank()) {
            return fetched;
        }
        String merged = (fetched.description() == null || fetched.description().isBlank())
                ? extraDesc
                : fetched.description().trim() + "\n\nAdditional Context:\n" + extraDesc;
        return new JiraIssuePayload(fetched.jiraId(), fetched.title(), merged, fetched.assigneeEmail());
    }
}
