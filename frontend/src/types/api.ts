export type Role = 'ADMIN' | 'USER';

export type JiraMode = 'MOCK' | 'LIVE';

export type RunType = 'INITIAL' | 'REVERIFY';

export type TestCategory = 'BACKEND' | 'FRONTEND' | 'SECURITY';

export type TestCaseStatus = 'PENDING' | 'RUNNING' | 'PASSED' | 'FAILED' | 'SKIPPED';

export type IssueCategory = 'APP_BUG' | 'TEST_SCRIPT_BUG' | 'ENV_CONFIG';

export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type RunStatus =
  | 'QUEUED'
  | 'ANALYZING'
  | 'AWAITING_SELECTION'
  | 'RUNNING'
  | 'REPORT_READY'
  | 'RCA_PENDING'
  | 'FIXING'
  | 'COMPLETED'
  | 'FAILED';

export interface UserProfile {
  id: number;
  name: string;
  email: string;
  role: Role;
}

export interface LoginResponse {
  token: string;
  user: UserProfile;
}

export interface UserRecord extends UserProfile {
  active: boolean;
  createdAt: string;
}

export interface ProjectRecord {
  id: number;
  name: string;
  jiraMode: JiraMode;
  jiraBaseUrl: string | null;
  jiraEmail: string | null;
  hasJiraToken: boolean;
  localRepoPath: string;
  appBaseUrl: string;
  createdBy: number;
  createdAt: string;
}

export interface JiraConnectionResult {
  connected: boolean;
  mode: string;
  message: string;
}

export interface RunEventRecord {
  id: number;
  stage: string;
  status: string;
  message: string;
  createdAt: string;
}

export interface RunFixRollup {
  totalReverifies: number;
  passedReverifies: number;
  failedReverifies: number;
  pendingRcaPlans: number;
  fixedFailedCases: number;
  openFailedCases: number;
}

export interface RunSummaryRecord {
  id: number;
  projectId: number;
  projectName: string;
  jiraId: string;
  jiraTitle: string | null;
  localRepoPath: string;
  runType: RunType;
  parentRunId: number | null;
  status: RunStatus;
  totalCount: number;
  passedCount: number;
  failedCount: number;
  skippedCount: number;
  pinned: boolean;
  triggeredBy: number;
  triggeredByName?: string | null;
  startedAt: string;
  finishedAt: string | null;
  attemptCount: number;
  fixRollup?: RunFixRollup;
}

export interface TestCaseRecord {
  id: number;
  code: string;
  category: TestCategory;
  title: string;
  preconditions: string | null;
  steps: string[];
  expectedResult: string;
  selected: boolean;
  status: TestCaseStatus;
  durationMs: number | null;
  errorMessage: string | null;
  logPath: string | null;
  screenshotPath: string | null;
  videoPath: string | null;
  tracePath: string | null;
  reverifyRunId: number | null;
  reverifyStatus: TestCaseStatus | null;
  reverifiedByName: string | null;
  reverifiedAt: string | null;
  reverifyErrorMessage: string | null;
  reverifyLogPath: string | null;
  reverifyScreenshotPath: string | null;
  reverifyVideoPath: string | null;
  reverifyDurationMs: number | null;
}

export interface RcaPlanRecord {
  id: number;
  runId: number;
  testCaseId: number | null;
  testCaseCode: string | null;
  testCategory: TestCategory | null;
  requestedBy: number;
  requestedByName: string;
  rootCauseSummary: string;
  issueCategory: IssueCategory;
  proposedDiff: string;
  affectedFiles: string[];
  approvalStatus: ApprovalStatus;
  approvedBy: number | null;
  approvedByName: string | null;
  rejectionReason: string | null;
  approvedAt: string | null;
  executedAt: string | null;
}

export interface RunDetailRecord {
  id: number;
  projectId: number;
  projectName: string;
  jiraId: string;
  jiraTitle: string | null;
  jiraDescription: string | null;
  jiraAssigneeEmail: string | null;
  localRepoPath: string;
  runType: RunType;
  parentRunId: number | null;
  status: RunStatus;
  aiSummary: string | null;
  totalCount: number;
  passedCount: number;
  failedCount: number;
  skippedCount: number;
  pinned: boolean;
  triggeredBy: number;
  triggeredByName?: string | null;
  startedAt: string;
  finishedAt: string | null;
  attemptCount: number;
  fixRollup?: RunFixRollup;
  events: RunEventRecord[];
  testCases: TestCaseRecord[];
  rcaPlans: RcaPlanRecord[];
}
