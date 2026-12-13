package com.aianalyzer.dto;

import com.aianalyzer.domain.Department;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;

public final class RcaDto {

    private RcaDto() {
    }

    public record RequestRcaRequest(
            @Size(max = 1000) String extraGuidance,
            List<Long> testCaseIds
    ) {
    }

    public record AssignRcaPlanRequest(
            Long assignedToUserId,
            Department assignedDepartment
    ) {
    }

    public record AssignTestCaseRequest(
            Long assignedToUserId,
            Department assignedDepartment
    ) {
    }

    public record RejectRcaRequest(
            @NotBlank @Size(max = 1000) String reason
    ) {
    }
}
