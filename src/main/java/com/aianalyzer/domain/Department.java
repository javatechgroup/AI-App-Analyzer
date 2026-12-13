package com.aianalyzer.domain;

public enum Department {
    ALL,
    QA,
    UI,
    DEV,
    SECURITY;

    public Role defaultTeamRole() {
        return switch (this) {
            case QA -> Role.QA_TESTER;
            case UI -> Role.UI_DEVELOPER;
            case DEV -> Role.BACKEND_DEVELOPER;
            case SECURITY -> Role.SECURITY_ENGINEER;
            case ALL -> throw new IllegalStateException("ALL department has no single team member role");
        };
    }
}
