package com.aianalyzer.storage;

import com.aianalyzer.config.AppProperties;
import com.aianalyzer.exception.ForbiddenException;
import com.aianalyzer.exception.NotFoundException;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;

@Service
public class ArtifactStorageService {

    private final Path runsRoot;

    public ArtifactStorageService(AppProperties properties) {
        String configured = properties.storage() != null && properties.storage().runsDir() != null
                ? properties.storage().runsDir()
                : "./storage/runs";
        this.runsRoot = Path.of(configured).toAbsolutePath().normalize();
    }

    public Path ensureRunDir(String jiraId, Long runId, String subFolder) {
        Path dir = runsRoot.resolve(sanitizeSegment(jiraId)).resolve(String.valueOf(runId)).resolve(subFolder).normalize();
        if (!dir.startsWith(runsRoot)) {
            throw new ForbiddenException("Invalid artifact directory path");
        }
        try {
            Files.createDirectories(dir);
            return dir;
        } catch (IOException ex) {
            throw new IllegalStateException("Failed creating artifact directory " + dir, ex);
        }
    }

    public String writeTextArtifact(String jiraId, Long runId, String subFolder, String fileName, String content) {
        Path dir = ensureRunDir(jiraId, runId, subFolder);
        Path target = dir.resolve(sanitizeSegment(fileName)).normalize();
        if (!target.startsWith(dir)) {
            throw new ForbiddenException("Invalid artifact file name");
        }
        try {
            Files.writeString(target, content, StandardCharsets.UTF_8);
            return runsRoot.relativize(target).toString().replace('\\', '/');
        } catch (IOException ex) {
            throw new IllegalStateException("Failed writing artifact file " + target, ex);
        }
    }

    public String toRelativePath(Path artifactFile) {
        Path normalized = artifactFile.toAbsolutePath().normalize();
        if (!normalized.startsWith(runsRoot)) {
            throw new ForbiddenException("Artifact outside storage root");
        }
        return runsRoot.relativize(normalized).toString().replace('\\', '/');
    }

    public Resource loadArtifact(String relativePath) {
        Path resolved = runsRoot.resolve(relativePath).normalize();
        if (!resolved.startsWith(runsRoot)) {
            throw new ForbiddenException("Path traversal blocked");
        }
        if (!Files.exists(resolved) || !Files.isRegularFile(resolved)) {
            throw new NotFoundException("Artifact not found: " + relativePath);
        }
        return new FileSystemResource(resolved);
    }

    public MediaType resolveMediaType(String relativePath) {
        String lower = relativePath.toLowerCase();
        if (lower.endsWith(".png")) {
            return MediaType.IMAGE_PNG;
        }
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) {
            return MediaType.IMAGE_JPEG;
        }
        if (lower.endsWith(".webm")) {
            return MediaType.parseMediaType("video/webm");
        }
        if (lower.endsWith(".json")) {
            return MediaType.APPLICATION_JSON;
        }
        if (lower.endsWith(".zip")) {
            return MediaType.parseMediaType("application/zip");
        }
        return MediaType.TEXT_PLAIN;
    }

    private String sanitizeSegment(String value) {
        return value.replaceAll("[^a-zA-Z0-9._-]", "_");
    }
}
