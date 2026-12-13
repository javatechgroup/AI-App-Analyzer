package com.aianalyzer.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "projects")
public class Project {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 150)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(name = "jira_mode", nullable = false, length = 20)
    private JiraMode jiraMode = JiraMode.MOCK;

    @Column(name = "jira_base_url", length = 255)
    private String jiraBaseUrl;

    @Column(name = "jira_email", length = 180)
    private String jiraEmail;

    @Column(name = "jira_token_encrypted", columnDefinition = "TEXT")
    private String jiraTokenEncrypted;

    @Column(name = "local_repo_path", nullable = false, length = 500)
    private String localRepoPath;

    @Column(name = "app_base_url", nullable = false, length = 255)
    private String appBaseUrl;

    @Column(name = "created_by", nullable = false)
    private Long createdBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    public Project() {
    }

    @PrePersist
    void onCreate() {
        if (this.createdAt == null) {
            this.createdAt = Instant.now();
        }
    }

    public Long getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public JiraMode getJiraMode() {
        return jiraMode;
    }

    public void setJiraMode(JiraMode jiraMode) {
        this.jiraMode = jiraMode;
    }

    public String getJiraBaseUrl() {
        return jiraBaseUrl;
    }

    public void setJiraBaseUrl(String jiraBaseUrl) {
        this.jiraBaseUrl = jiraBaseUrl;
    }

    public String getJiraEmail() {
        return jiraEmail;
    }

    public void setJiraEmail(String jiraEmail) {
        this.jiraEmail = jiraEmail;
    }

    public String getJiraTokenEncrypted() {
        return jiraTokenEncrypted;
    }

    public void setJiraTokenEncrypted(String jiraTokenEncrypted) {
        this.jiraTokenEncrypted = jiraTokenEncrypted;
    }

    public String getLocalRepoPath() {
        return localRepoPath;
    }

    public void setLocalRepoPath(String localRepoPath) {
        this.localRepoPath = localRepoPath;
    }

    public String getAppBaseUrl() {
        return appBaseUrl;
    }

    public void setAppBaseUrl(String appBaseUrl) {
        this.appBaseUrl = appBaseUrl;
    }

    public Long getCreatedBy() {
        return createdBy;
    }

    public void setCreatedBy(Long createdBy) {
        this.createdBy = createdBy;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
