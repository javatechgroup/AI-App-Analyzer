package com.aianalyzer.bridge;

import java.io.IOException;
import java.nio.file.FileVisitResult;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.SimpleFileVisitor;
import java.nio.file.attribute.BasicFileAttributes;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

@Component
public class LocalRepoScanner {

    private static final Logger log = LoggerFactory.getLogger(LocalRepoScanner.class);
    private static final Set<String> IGNORED_DIRS = Set.of(
            ".git", "node_modules", "target", "dist", "build", "data", "storage", "reports", ".idea"
    );

    public record RepoDiscovery(
            List<String> backendFiles,
            List<String> frontendFiles,
            List<String> securityFiles
    ) {
    }

    public RepoDiscovery scan(String localRepoPath) {
        RepoDiscovery discovery = new RepoDiscovery(new ArrayList<>(), new ArrayList<>(), new ArrayList<>());
        Path root = Path.of(localRepoPath);
        if (!Files.isDirectory(root)) {
            return discovery;
        }

        try {
            Files.walkFileTree(root, Set.of(), 12, new SimpleFileVisitor<>() {
                @Override
                public FileVisitResult preVisitDirectory(Path dir, BasicFileAttributes attrs) {
                    return shouldSkipDirectory(root, dir) ? FileVisitResult.SKIP_SUBTREE : FileVisitResult.CONTINUE;
                }

                @Override
                public FileVisitResult visitFile(Path file, BasicFileAttributes attrs) {
                    classifyFile(root.relativize(file).toString().replace('\\', '/'), discovery);
                    return FileVisitResult.CONTINUE;
                }
            });
        } catch (IOException ex) {
            log.warn("Unable to scan local repository {}: {}", localRepoPath, ex.getMessage(), ex);
        }
        return discovery;
    }

    private boolean shouldSkipDirectory(Path root, Path dir) {
        if (dir.equals(root) || dir.getFileName() == null) {
            return false;
        }
        return IGNORED_DIRS.contains(dir.getFileName().toString());
    }

    private void classifyFile(String relativePath, RepoDiscovery discovery) {
        String lower = relativePath.toLowerCase();
        if (isBackendFile(lower) && discovery.backendFiles().size() < 8) {
            discovery.backendFiles().add(relativePath);
        }
        if (isFrontendFile(lower) && discovery.frontendFiles().size() < 8) {
            discovery.frontendFiles().add(relativePath);
        }
        if (isSecurityFile(lower) && discovery.securityFiles().size() < 6) {
            discovery.securityFiles().add(relativePath);
        }
    }

    private boolean isBackendFile(String lower) {
        return lower.endsWith("controller.java")
                || lower.endsWith("service.java")
                || lower.endsWith(".py")
                || lower.endsWith("routes.ts");
    }

    private boolean isFrontendFile(String lower) {
        return lower.endsWith("page.tsx") || lower.endsWith("app.tsx") || lower.endsWith(".vue");
    }

    private boolean isSecurityFile(String lower) {
        return lower.contains("security") || lower.contains("auth") || lower.contains("jwt");
    }
}
