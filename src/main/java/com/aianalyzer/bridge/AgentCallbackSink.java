package com.aianalyzer.bridge;

import com.aianalyzer.dto.CallbackDto.ProgressCallbackRequest;
import com.aianalyzer.dto.CallbackDto.RcaBatchCallbackRequest;
import com.aianalyzer.dto.CallbackDto.RcaCallbackRequest;
import com.aianalyzer.dto.CallbackDto.ReportCallbackRequest;
import com.aianalyzer.dto.CallbackDto.TestCaseProgressCallbackRequest;
import com.aianalyzer.dto.CallbackDto.TestCasesCallbackRequest;

public interface AgentCallbackSink {
    void recordProgress(Long runId, ProgressCallbackRequest request);

    void recordGeneratedTestCases(Long runId, TestCasesCallbackRequest request);

    void recordTestCaseProgress(Long runId, TestCaseProgressCallbackRequest request);

    void recordReport(Long runId, ReportCallbackRequest request);

    void recordRcaPlan(Long runId, RcaCallbackRequest request);

    void recordRcaPlans(Long runId, RcaBatchCallbackRequest request);
}
