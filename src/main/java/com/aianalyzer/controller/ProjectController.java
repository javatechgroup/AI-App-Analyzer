package com.aianalyzer.controller;

import com.aianalyzer.dto.PageResponse;
import com.aianalyzer.dto.ProjectDto.ProjectResponse;
import com.aianalyzer.dto.ProjectDto.SaveProjectRequest;
import com.aianalyzer.dto.ProjectDto.TestJiraRequest;
import com.aianalyzer.jira.JiraConnectionResult;
import com.aianalyzer.security.AuthenticatedUser;
import com.aianalyzer.service.ProjectService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/projects")
public class ProjectController {

    private final ProjectService projectService;

    public ProjectController(ProjectService projectService) {
        this.projectService = projectService;
    }

    @GetMapping
    public PageResponse<ProjectResponse> listProjects(
            @PageableDefault(size = 50, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        return PageResponse.from(projectService.listProjects(pageable));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ProjectResponse createProject(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @Valid @RequestBody SaveProjectRequest request
    ) {
        return projectService.createProject(currentUser, request);
    }

    @PutMapping("/{projectId}")
    public ProjectResponse updateProject(
            @PathVariable Long projectId,
            @Valid @RequestBody SaveProjectRequest request
    ) {
        return projectService.updateProject(projectId, request);
    }

    @PostMapping("/{projectId}/test-jira")
    public JiraConnectionResult testSavedProject(@PathVariable Long projectId) {
        return projectService.testSavedProjectConnection(projectId);
    }

    @PostMapping("/test-jira")
    public JiraConnectionResult testRawConnection(@Valid @RequestBody TestJiraRequest request) {
        return projectService.testRawConnection(request);
    }
}
