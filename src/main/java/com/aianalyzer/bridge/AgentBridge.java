package com.aianalyzer.bridge;

public interface AgentBridge {
    void startAnalysis(RunAnalysisCommand command);

    void executeSelectedTests(RunExecutionCommand command);

    void requestRca(RunRcaCommand command);

    void applyApprovedFixAndReverify(RunFixCommand command);
}
