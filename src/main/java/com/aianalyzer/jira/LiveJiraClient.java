package com.aianalyzer.jira;

import com.aianalyzer.exception.BadRequestException;
import com.fasterxml.jackson.databind.JsonNode;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
public class LiveJiraClient implements JiraClient {

    private static final Logger log = LoggerFactory.getLogger(LiveJiraClient.class);

    private final RestClient.Builder restClientBuilder;

    public LiveJiraClient(RestClient.Builder restClientBuilder) {
        this.restClientBuilder = restClientBuilder;
    }

    @Override
    public JiraConnectionResult testConnection(String baseUrl, String email, String apiToken) {
        validateCredentials(baseUrl, email, apiToken);
        try {
            JsonNode body = buildClient(baseUrl, email, apiToken)
                    .get()
                    .uri("/rest/api/3/myself")
                    .retrieve()
                    .body(JsonNode.class);
            String displayName = body != null && body.hasNonNull("displayName")
                    ? body.get("displayName").asText()
                    : email;
            return new JiraConnectionResult(true, "LIVE", "Connected to Jira as " + displayName);
        } catch (Exception ex) {
            log.warn("Live Jira connection check failed for {}: {}", baseUrl, ex.getMessage(), ex);
            return new JiraConnectionResult(false, "LIVE", "Jira connection failed: " + ex.getMessage());
        }
    }

    @Override
    public JiraIssuePayload fetchIssue(String baseUrl, String email, String apiToken, String jiraId) {
        validateCredentials(baseUrl, email, apiToken);
        JsonNode root = buildClient(baseUrl, email, apiToken)
                .get()
                .uri("/rest/api/3/issue/{jiraId}", jiraId.trim().toUpperCase())
                .retrieve()
                .body(JsonNode.class);

        if (root == null || !root.has("fields")) {
            throw new BadRequestException("Jira returned an empty response for issue " + jiraId);
        }

        JsonNode fields = root.get("fields");
        String title = fields.path("summary").asText(jiraId);
        String description = extractDescription(fields.path("description"));
        String assigneeEmail = fields.path("assignee").path("emailAddress").asText(null);
        return new JiraIssuePayload(jiraId.trim().toUpperCase(), title, description, assigneeEmail);
    }

    private RestClient buildClient(String baseUrl, String email, String apiToken) {
        String cleanUrl = baseUrl.endsWith("/") ? baseUrl.substring(0, baseUrl.length() - 1) : baseUrl;
        String rawAuth = email + ":" + apiToken;
        String encoded = Base64.getEncoder().encodeToString(rawAuth.getBytes(StandardCharsets.UTF_8));
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofSeconds(5));
        requestFactory.setReadTimeout(Duration.ofSeconds(15));
        return restClientBuilder
                .clone()
                .requestFactory(requestFactory)
                .baseUrl(cleanUrl)
                .defaultHeader(HttpHeaders.AUTHORIZATION, "Basic " + encoded)
                .build();
    }

    private void validateCredentials(String baseUrl, String email, String apiToken) {
        if (baseUrl == null || baseUrl.isBlank() || email == null || email.isBlank()
                || apiToken == null || apiToken.isBlank()) {
            throw new BadRequestException("Jira base URL, email, and API token are required in LIVE mode");
        }
    }

    private String extractDescription(JsonNode descriptionNode) {
        if (descriptionNode == null || descriptionNode.isMissingNode() || descriptionNode.isNull()) {
            return "";
        }
        if (descriptionNode.isTextual()) {
            return descriptionNode.asText();
        }
        StringBuilder sb = new StringBuilder();
        collectText(descriptionNode, sb);
        return sb.toString().trim();
    }

    private void collectText(JsonNode node, StringBuilder sb) {
        if (node.has("text")) {
            sb.append(node.get("text").asText());
        }
        if (node.has("content") && node.get("content").isArray()) {
            for (JsonNode child : node.get("content")) {
                collectText(child, sb);
                String type = child.path("type").asText();
                if ("paragraph".equals(type) || "listItem".equals(type) || "heading".equals(type)) {
                    sb.append('\n');
                }
            }
        }
    }
}
