package com.aianalyzer.bridge;

import com.aianalyzer.config.AppProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Component;

@Component
@Primary
public class AgentBridgeRouter implements AgentBridge {

    private static final Logger log = LoggerFactory.getLogger(AgentBridgeRouter.class);

    private final AppProperties appProperties;
    private final DemoAgentBridge demoAgentBridge;
    private final AntigravityHttpBridge antigravityHttpBridge;

    public AgentBridgeRouter(
            AppProperties appProperties,
            DemoAgentBridge demoAgentBridge,
            AntigravityHttpBridge antigravityHttpBridge
    ) {
        this.appProperties = appProperties;
        this.demoAgentBridge = demoAgentBridge;
        this.antigravityHttpBridge = antigravityHttpBridge;
    }

    @Override
    public void startAnalysis(RunAnalysisCommand command) {
        if (useAntigravityHttp(command.runId())) {
            antigravityHttpBridge.startAnalysis(command);
            return;
        }
        demoAgentBridge.startAnalysis(command);
    }

    @Override
    public void executeSelectedTests(RunExecutionCommand command) {
        if (useAntigravityHttp(command.runId())) {
            antigravityHttpBridge.executeSelectedTests(command);
            return;
        }
        demoAgentBridge.executeSelectedTests(command);
    }

    @Override
    public void requestRca(RunRcaCommand command) {
        if (useAntigravityHttp(command.runId())) {
            antigravityHttpBridge.requestRca(command);
            return;
        }
        demoAgentBridge.requestRca(command);
    }

    @Override
    public void applyApprovedFixAndReverify(RunFixCommand command) {
        if (useAntigravityHttp(command.reverifyRunId())) {
            antigravityHttpBridge.applyApprovedFixAndReverify(command);
            return;
        }
        demoAgentBridge.applyApprovedFixAndReverify(command);
    }

    private boolean useAntigravityHttp(Long runId) {
        var cfg = appProperties.agentBridge();
        String mode = cfg != null && cfg.mode() != null ? cfg.mode().trim().toLowerCase() : "demo";
        boolean hasAntigravityEnv = cfg != null
                && cfg.antigravityLsAddress() != null && !cfg.antigravityLsAddress().isBlank()
                && cfg.antigravityCsrfToken() != null && !cfg.antigravityCsrfToken().isBlank();

        if ("antigravity-http".equals(mode) && hasAntigravityEnv) {
            log.info("Dispatching run {} to local Antigravity ConversationService", runId);
            return true;
        }

        if ("antigravity-http".equals(mode)) {
            log.warn("antigravity-http configured without ANTIGRAVITY_LS_ADDRESS/CSRF_TOKEN; using DemoAgentBridge for run {}",
                    runId);
        }
        return false;
    }
}
