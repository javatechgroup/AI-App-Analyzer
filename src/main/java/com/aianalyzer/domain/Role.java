package com.aianalyzer.domain;

public enum Role {
    ADMIN,
    MANAGER,
    QA_TESTER,
    UI_DEVELOPER,
    BACKEND_DEVELOPER,
    SECURITY_ENGINEER;

    public boolean isEngineer() {
        return this == UI_DEVELOPER || this == BACKEND_DEVELOPER || this == SECURITY_ENGINEER;
    }
}
