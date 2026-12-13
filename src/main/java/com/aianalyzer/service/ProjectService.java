package com.aianalyzer.service;

import com.aianalyzer.domain.JiraMode;
import com.aianalyzer.domain.Project;
import com.aianalyzer.dto.ProjectDto.ProjectResponse;
import com.aianalyzer.dto.ProjectDto.SaveProjectRequest;
import com.aianalyzer.dto.ProjectDto.TestJiraRequest;
import com.aianalyzer.exception.BadRequestException;
import com.aianalyzer.exception.ConflictException;
import com.aianalyzer.exception.NotFoundException;
import com.aianalyzer.jira.JiraClientRouter;
import com.aianalyzer.jira.JiraConnectionResult;
import com.aianalyzer.repository.ProjectRepository;
import com.aianalyzer.security.AuthenticatedUser;
import com.aianalyzer.security.CryptoService;
import java.nio.file.Files;
import java.nio.file.Path;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProjectService {

    private final ProjectRepository projectRepository;
    private final CryptoService cryptoService;
    private final JiraClientRouter jiraClientRouter;

    public ProjectService(
            ProjectRepository projectRepository,
            CryptoService cryptoService,
            JiraClientRouter jiraClientRouter
    ) {
        this.projectRepository = projectRepository;
        this.cryptoService = cryptoService;
        this.jiraClientRouter = jiraClientRouter;
    }

    @Transactional(readOnly = true)
    public Page<ProjectResponse> listProjects(Pageable pageable) {
        return projectRepository.findAll(pageable)
                .map(this::toResponse);
    }

    @Transactional
    public ProjectResponse createProject(AuthenticatedUser user, SaveProjectRequest request) {
        String name = request.name().trim();
        if (projectRepository.existsByNameIgnoreCase(name)) {
            throw new ConflictException("Project '" + name + "' already exists");
        }
        validateLocalDirectory(request.localRepoPath());
        validateLiveJiraFields(request, true);

        Project project = new Project();
        applyProjectFields(project, request);
        project.setCreatedBy(user.id());
        return toResponse(projectRepository.save(project));
    }

    @Transactional
    public ProjectResponse updateProject(Long projectId, SaveProjectRequest request) {
        Project project = projectRepository.findById(projectId)
                .orElseThrow(() -> new NotFoundException("Project not found: " + projectId));
        String name = request.name().trim();
        if (projectRepository.existsByNameIgnoreCaseAndIdNot(name, projectId)) {
            throw new ConflictException("Project '" + name + "' already exists");
        }
        validateLocalDirectory(request.localRepoPath());
        boolean tokenMissingOnCreateOrSwitch = project.getJiraTokenEncrypted() == null || project.getJiraTokenEncrypted().isBlank();
        validateLiveJiraFields(request, tokenMissingOnCreateOrSwitch);

        applyProjectFields(project, request);
        return toResponse(projectRepository.save(project));
    }

    @Transactional(readOnly = true)
    public JiraConnectionResult testSavedProjectConnection(Long projectId) {
        Project project = projectRepository.findById(projectId)
                .orElseThrow(() -> new NotFoundException("Project not found: " + projectId));
        String token = cryptoService.decrypt(project.getJiraTokenEncrypted());
        return jiraClientRouter.forMode(project.getJiraMode())
                .testConnection(project.getJiraBaseUrl(), project.getJiraEmail(), token);
    }

    public JiraConnectionResult testRawConnection(TestJiraRequest request) {
        return jiraClientRouter.forMode(request.jiraMode())
                .testConnection(request.jiraBaseUrl(), request.jiraEmail(), request.jiraApiToken());
    }

    private void applyProjectFields(Project project, SaveProjectRequest request) {
        project.setName(request.name().trim());
        project.setJiraMode(request.jiraMode());
        project.setJiraBaseUrl(trimToNull(request.jiraBaseUrl()));
        project.setJiraEmail(trimToNull(request.jiraEmail()));
        if (request.jiraApiToken() != null && !request.jiraApiToken().isBlank()) {
            project.setJiraTokenEncrypted(cryptoService.encrypt(request.jiraApiToken().trim()));
        }
        project.setLocalRepoPath(request.localRepoPath().trim());
        project.setAppBaseUrl(request.appBaseUrl().trim());
    }

    private void validateLiveJiraFields(SaveProjectRequest request, boolean tokenRequired) {
        if (request.jiraMode() != JiraMode.LIVE) {
            return;
        }
        if (isBlank(request.jiraBaseUrl()) || isBlank(request.jiraEmail())) {
            throw new BadRequestException("Jira Base URL and Jira Email are required in LIVE mode");
        }
        if (tokenRequired && isBlank(request.jiraApiToken())) {
            throw new BadRequestException("Jira API Token is required in LIVE mode");
        }
    }

    private void validateLocalDirectory(String localRepoPath) {
        Path path = Path.of(localRepoPath.trim());
        if (!Files.exists(path) || !Files.isDirectory(path)) {
            throw new BadRequestException("Local source code folder does not exist: " + localRepoPath);
        }
    }

    private String trimToNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }

    private boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private ProjectResponse toResponse(Project project) {
        boolean hasToken = project.getJiraTokenEncrypted() != null && !project.getJiraTokenEncrypted().isBlank();
        return new ProjectResponse(
                project.getId(),
                project.getName(),
                project.getJiraMode(),
                project.getJiraBaseUrl(),
                project.getJiraEmail(),
                hasToken,
                project.getLocalRepoPath(),
                project.getAppBaseUrl(),
                project.getCreatedBy(),
                project.getCreatedAt()
        );
    }
}
