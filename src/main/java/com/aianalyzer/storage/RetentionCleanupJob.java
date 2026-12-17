package com.aianalyzer.storage;

import com.aianalyzer.config.AppProperties;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.stream.Stream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class RetentionCleanupJob {

    private static final Logger log = LoggerFactory.getLogger(RetentionCleanupJob.class);

    private final Path runsRoot;
    private final int retentionDays;

    public RetentionCleanupJob(AppProperties properties) {
        String configured = properties.storage() != null && properties.storage().runsDir() != null
                ? properties.storage().runsDir()
                : "./storage/runs";
        this.runsRoot = Path.of(configured).toAbsolutePath().normalize();
        this.retentionDays = properties.storage() != null && properties.storage().retentionDays() > 0
                ? properties.storage().retentionDays()
                : 14;
    }

    @Scheduled(cron = "0 0 2 * * *")
    public void cleanupExpiredUnpinnedMedia() {
        if (!Files.isDirectory(runsRoot)) {
            return;
        }
        Instant cutoff = Instant.now().minus(Duration.ofDays(retentionDays));
        try (Stream<Path> walk = Files.walk(runsRoot, 3)) {
            walk.filter(Files::isRegularFile)
                    .filter(p -> p.toString().endsWith(".webm") || p.toString().endsWith(".zip"))
                    .filter(p -> isOlderThan(p, cutoff))
                    .sorted(Comparator.reverseOrder())
                    .forEach(this::deleteQuietly);
        } catch (IOException ex) {
            log.warn("Artifact retention scan failed: {}", ex.getMessage(), ex);
        }
    }

    private boolean isOlderThan(Path file, Instant cutoff) {
        try {
            return Files.getLastModifiedTime(file).toInstant().isBefore(cutoff);
        } catch (IOException ex) {
            log.warn("Unable to read mtime for {}: {}", file, ex.getMessage(), ex);
            return false;
        }
    }

    private void deleteQuietly(Path file) {
        try {
            Files.deleteIfExists(file);
        } catch (IOException ex) {
            log.warn("Unable to delete expired artifact {}: {}", file, ex.getMessage(), ex);
        }
    }
}
