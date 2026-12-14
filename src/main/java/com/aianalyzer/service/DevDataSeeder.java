package com.aianalyzer.service;

import com.aianalyzer.domain.JiraMode;
import com.aianalyzer.domain.Project;
import com.aianalyzer.domain.Role;
import com.aianalyzer.domain.User;
import com.aianalyzer.repository.ProjectRepository;
import com.aianalyzer.repository.UserRepository;
import java.nio.file.Path;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@Profile("dev")
public class DevDataSeeder implements ApplicationRunner {

    private final UserRepository userRepository;
    private final ProjectRepository projectRepository;
    private final PasswordEncoder passwordEncoder;
    private final String devSeedPass;

    public DevDataSeeder(
            UserRepository userRepository,
            ProjectRepository projectRepository,
            PasswordEncoder passwordEncoder,
            @Value("${app.dev-seed.default-password}") String devSeedPass
    ) {
        this.userRepository = userRepository;
        this.projectRepository = projectRepository;
        this.passwordEncoder = passwordEncoder;
        this.devSeedPass = devSeedPass;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        String encoded = passwordEncoder.encode(devSeedPass);

        User admin = userRepository.findByEmailIgnoreCase("admin@local")
                .orElseGet(() -> userRepository.save(new User("System Admin", "admin@local", encoded, Role.ADMIN)));
        User defaultUser = userRepository.findByEmailIgnoreCase("user@local")
                .orElseGet(() -> userRepository.save(new User("Developer", "user@local", encoded, Role.USER)));

        if (projectRepository.count() == 0) {
            Project demo = new Project();
            demo.setName("AI-App-Analyzer (Demo)");
            demo.setJiraMode(JiraMode.MOCK);
            demo.setLocalRepoPath(Path.of("").toAbsolutePath().toString());
            demo.setAppBaseUrl("http://localhost:5173");
            demo.setCreatedBy(defaultUser.getId() != null ? defaultUser.getId() : admin.getId());
            projectRepository.save(demo);
        }
    }
}
