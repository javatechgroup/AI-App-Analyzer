package com.aianalyzer.jira;

import com.aianalyzer.domain.JiraMode;
import org.springframework.stereotype.Component;

@Component
public class JiraClientRouter {

    private final MockJiraClient mockJiraClient;
    private final LiveJiraClient liveJiraClient;

    public JiraClientRouter(MockJiraClient mockJiraClient, LiveJiraClient liveJiraClient) {
        this.mockJiraClient = mockJiraClient;
        this.liveJiraClient = liveJiraClient;
    }

    public JiraClient forMode(JiraMode mode) {
        return mode == JiraMode.LIVE ? liveJiraClient : mockJiraClient;
    }
}
