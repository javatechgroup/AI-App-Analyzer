package com.aianalyzer.service;

import com.aianalyzer.domain.Department;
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
        if (userRepository.count() > 0) {
            return;
        }

        String encoded = passwordEncoder.encode(devSeedPass);

        User admin = userRepository.save(new User("System Admin", "admin@local", encoded, Role.ADMIN, Department.ALL, null));
        User qaMgr = userRepository.save(new User("QA Manager", "qa.mgr@local", encoded, Role.MANAGER, Department.QA, null));
        User uiMgr = userRepository.save(new User("UI Manager", "ui.mgr@local", encoded, Role.MANAGER, Department.UI, null));
        User devMgr = userRepository.save(new User("DEV Manager", "dev.mgr@local", encoded, Role.MANAGER, Department.DEV, null));
        User secMgr = userRepository.save(new User("Security Manager", "sec.mgr@local", encoded, Role.MANAGER, Department.SECURITY, null));

        User qaTester = userRepository.save(new User("Alex QA", "qa@local", encoded, Role.QA_TESTER, Department.QA, qaMgr.getId()));
        userRepository.save(new User("Maya UI Dev", "ui.dev@local", encoded, Role.UI_DEVELOPER, Department.UI, uiMgr.getId()));
        userRepository.save(new User("Sam Backend Dev", "be.dev@local", encoded, Role.BACKEND_DEVELOPER, Department.DEV, devMgr.getId()));
        userRepository.save(new User("Priya Security Eng", "sec.eng@local", encoded, Role.SECURITY_ENGINEER, Department.SECURITY, secMgr.getId()));

        if (projectRepository.count() == 0) {
            Project demo = new Project();
            demo.setName("AI-App-Analyzer (Demo)");
            demo.setJiraMode(JiraMode.MOCK);
            demo.setLocalRepoPath(Path.of("").toAbsolutePath().toString());
            demo.setAppBaseUrl("http://localhost:5173");
            demo.setCreatedBy(qaTester.getId() != null ? qaTester.getId() : admin.getId());
            projectRepository.save(demo);
        }
    }
}
