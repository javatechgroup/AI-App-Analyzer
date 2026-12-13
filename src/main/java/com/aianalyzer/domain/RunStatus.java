package com.aianalyzer.domain;

public enum RunStatus {
    QUEUED,
    ANALYZING,
    AWAITING_SELECTION,
    RUNNING,
    REPORT_READY,
    RCA_PENDING,
    FIXING,
    COMPLETED,
    CLOSED,
    FAILED
}
