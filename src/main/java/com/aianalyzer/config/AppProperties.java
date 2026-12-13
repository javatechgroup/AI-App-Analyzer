package com.aianalyzer.config;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app")
public record AppProperties(
        Cors cors,
        Storage storage,
        Security security,
        AgentBridgeConfig agentBridge
) {
    public record Cors(List<String> allowedOrigins) {
    }

    public record Storage(String runsDir, int retentionDays) {
    }

    public record Security(String jwtSecret, long jwtExpirationMs, String encryptionKeyBase64) {
    }

    public record AgentBridgeConfig(
            String mode,
            String callbackBaseUrl,
            String antigravityLsAddress,
            String antigravityCsrfToken
    ) {
    }
}
