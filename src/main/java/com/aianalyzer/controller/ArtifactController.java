package com.aianalyzer.controller;

import com.aianalyzer.storage.ArtifactStorageService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/artifacts")
public class ArtifactController {

    private static final String PREFIX = "/api/artifacts/";

    private final ArtifactStorageService artifactStorageService;

    public ArtifactController(ArtifactStorageService artifactStorageService) {
        this.artifactStorageService = artifactStorageService;
    }

    @GetMapping("/**")
    public ResponseEntity<Resource> serveArtifact(HttpServletRequest request) {
        String uri = request.getRequestURI();
        String relativePath = uri.startsWith(PREFIX) ? uri.substring(PREFIX.length()) : "";
        Resource resource = artifactStorageService.loadArtifact(relativePath);
        MediaType mediaType = artifactStorageService.resolveMediaType(relativePath);
        return ResponseEntity.ok()
                .contentType(mediaType)
                .header(HttpHeaders.CACHE_CONTROL, "private, max-age=3600")
                .body(resource);
    }
}
