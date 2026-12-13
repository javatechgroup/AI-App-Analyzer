import type {
  Department,
  JiraConnectionResult,
  JiraMode,
  LoginResponse,
  ProjectRecord,
  RunDetailRecord,
  RunStatus,
  RunSummaryRecord,
  UserProfile,
  UserRecord,
} from '../types/api';

const TOKEN_KEY = 'ai_analyzer_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(path, { ...options, headers });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      if (err?.fields && Object.keys(err.fields).length > 0) {
        const firstField = Object.entries(err.fields)[0];
        message = `${firstField[0]}: ${firstField[1]}`;
      } else if (err?.message) {
        message = err.message;
      }
    } catch {
      // ignore json parse failure
    }
    throw new Error(message);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}

export const api = {
  login: (email: string, password: string) =>
    request<LoginResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  me: () => request<UserProfile>('/api/auth/me'),

  // Admin
  listManagers: async () => {
    const page = await request<{ content: UserRecord[] }>('/api/admin/managers');
    return page.content;
  },
  createManager: (payload: { name: string; email: string; password: string; department: Department }) =>
    request<UserRecord>('/api/admin/managers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateManager: (id: number, payload: { name: string; department: Department; active: boolean }) =>
    request<UserRecord>(`/api/admin/managers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Manager
  listTeam: async () => {
    const page = await request<{ content: UserRecord[] }>('/api/manager/team');
    return page.content;
  },
  createTeamMember: (payload: { name: string; email: string; password: string }) =>
    request<UserRecord>('/api/manager/team', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateTeamMember: (id: number, payload: { name: string; active: boolean }) =>
    request<UserRecord>(`/api/manager/team/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Projects
  listProjects: async () => {
    const page = await request<{ content: ProjectRecord[] }>('/api/projects');
    return page.content;
  },
  createProject: (payload: {
    name: string;
    jiraMode: JiraMode;
    jiraBaseUrl?: string;
    jiraEmail?: string;
    jiraApiToken?: string;
    localRepoPath: string;
    appBaseUrl: string;
  }) =>
    request<ProjectRecord>('/api/projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateProject: (
    id: number,
    payload: {
      name: string;
      jiraMode: JiraMode;
      jiraBaseUrl?: string;
      jiraEmail?: string;
      jiraApiToken?: string;
      localRepoPath: string;
      appBaseUrl: string;
    }
  ) =>
    request<ProjectRecord>(`/api/projects/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  testSavedProjectJira: (id: number) =>
    request<JiraConnectionResult>(`/api/projects/${id}/test-jira`, { method: 'POST' }),
  testRawJira: (payload: {
    jiraMode: JiraMode;
    jiraBaseUrl?: string;
    jiraEmail?: string;
    jiraApiToken?: string;
  }) =>
    request<JiraConnectionResult>('/api/projects/test-jira', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Runs
  listRuns: async (params?: {
    projectId?: number;
    jiraId?: string;
    assignedToMe?: boolean;
    status?: RunStatus;
  }) => {
    const query = new URLSearchParams();
    if (params?.projectId) query.set('projectId', String(params.projectId));
    if (params?.jiraId) query.set('jiraId', params.jiraId);
    if (params?.assignedToMe) query.set('assignedToMe', 'true');
    if (params?.status) query.set('status', params.status);
    const qs = query.toString();
    const page = await request<{ content: RunSummaryRecord[] }>(`/api/runs${qs ? `?${qs}` : ''}`);
    return page.content;
  },
  listReverifyRuns: async (
    runId: number,
    params?: { department?: Department; search?: string; page?: number; size?: number }
  ) => {
    const query = new URLSearchParams();
    if (params?.department) query.set('department', params.department);
    if (params?.search) query.set('search', params.search);
    if (params?.page !== undefined) query.set('page', String(params.page));
    if (params?.size !== undefined) query.set('size', String(params.size));
    const qs = query.toString();
    return request<{
      content: RunSummaryRecord[];
      totalElements: number;
      totalPages: number;
      number: number;
    }>(`/api/runs/${runId}/reverify-runs${qs ? `?${qs}` : ''}`);
  },
  listRunAttempts: async (runId: number, page = 0, size = 10) => {
    const query = new URLSearchParams({ page: String(page), size: String(size) });
    return request<{
      content: RunSummaryRecord[];
      totalElements: number;
      totalPages: number;
      number: number;
    }>(`/api/runs/${runId}/attempts?${query.toString()}`);
  },
  getRun: (id: number) => request<RunDetailRecord>(`/api/runs/${id}`),
  startRun: (payload: {
    projectId: number;
    jiraId: string;
    localRepoPathOverride?: string;
    customJiraTitle?: string;
    customJiraDescription?: string;
  }) =>
    request<RunDetailRecord>('/api/runs', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateTestSelection: (runId: number, selectedTestCaseIds: number[]) =>
    request<RunDetailRecord>(`/api/runs/${runId}/test-cases/selection`, {
      method: 'PUT',
      body: JSON.stringify({ selectedTestCaseIds }),
    }),
  executeSelectedTests: (runId: number) =>
    request<RunDetailRecord>(`/api/runs/${runId}/execute`, {
      method: 'POST',
    }),
  listAssignableUsers: async () => {
    const page = await request<{ content: UserRecord[] }>('/api/runs/assignable-users');
    return page.content;
  },
  assignRun: (runId: number, payload: { assignedToUserId?: number | null; assignedDepartment?: Department | null }) =>
    request<RunDetailRecord>(`/api/runs/${runId}/assign`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  pinRun: (runId: number, pinned: boolean) =>
    request<RunDetailRecord>(`/api/runs/${runId}/pin`, {
      method: 'PATCH',
      body: JSON.stringify({ pinned }),
    }),
  closeRun: (runId: number, note?: string) =>
    request<RunDetailRecord>(`/api/runs/${runId}/close`, {
      method: 'POST',
      body: JSON.stringify({ note: note || null }),
    }),
  reopenRun: (runId: number) =>
    request<RunDetailRecord>(`/api/runs/${runId}/reopen`, {
      method: 'POST',
    }),
  requestRca: (runId: number, extraGuidance?: string, testCaseIds?: number[]) =>
    request<RunDetailRecord>(`/api/runs/${runId}/rca/request`, {
      method: 'POST',
      body: JSON.stringify({
        extraGuidance: extraGuidance || null,
        testCaseIds: testCaseIds && testCaseIds.length > 0 ? testCaseIds : null,
      }),
    }),
  assignTestCase: (
    runId: number,
    testCaseId: number,
    payload: { assignedToUserId?: number | null; assignedDepartment?: Department | null }
  ) =>
    request<RunDetailRecord>(`/api/runs/${runId}/test-cases/${testCaseId}/assign`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  assignRcaPlan: (
    runId: number,
    planId: number,
    payload: { assignedToUserId?: number | null; assignedDepartment?: Department | null }
  ) =>
    request<RunDetailRecord>(`/api/runs/${runId}/rca/${planId}/assign`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  autoAssignRcaPlans: (runId: number) =>
    request<RunDetailRecord>(`/api/runs/${runId}/rca/auto-assign`, {
      method: 'POST',
    }),
  approveRcaPlan: (planId: number) =>
    request<RunDetailRecord>(`/api/rca/${planId}/approve`, {
      method: 'POST',
    }),
  rejectRcaPlan: (planId: number, reason: string) =>
    request<RunDetailRecord>(`/api/rca/${planId}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
};
