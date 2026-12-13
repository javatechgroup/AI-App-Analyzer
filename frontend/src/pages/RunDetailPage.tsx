import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  FileText,
  FolderGit2,
  GitCompareArrows,
  Image as ImageIcon,
  Loader2,
  Minimize2,
  MinusCircle,
  Monitor,
  Pin,
  PinOff,
  Play,
  Radio,
  RotateCcw,
  RotateCw,
  SearchCheck,
  Server,
  Shield,
  Sparkles,
  UserPlus,
  Video,
  XCircle,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useRunStream } from '../hooks/useRunStream';
import type {
  RcaPlanRecord,
  RunDetailRecord,
  TestCaseRecord,
  TestCaseStatus,
  TestCategory,
  UserRecord,
} from '../types/api';
import { DepartmentBadge, RunStatusBadge, getFixProgressMeta } from '../components/Badge';
import { EvidenceModal } from '../components/EvidenceModal';
import { LivePipelineTracker } from '../components/LivePipelineTracker';
import { RcaPanel, RcaPlanCard } from '../components/RcaPanel';
import { AttemptsTable } from '../components/AttemptsTable';
import { ReverifyTable } from '../components/ReverifyTable';

type CategoryFilter = 'ALL' | 'FAILED' | TestCategory;
type WorkspaceTab = 'TESTS' | 'RCA' | 'JIRA' | 'REVERIFY' | 'ATTEMPTS';

function TestStatusIcon({ status }: { status: TestCaseStatus }) {
  switch (status) {
    case 'PASSED':
      return <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />;
    case 'FAILED':
      return <XCircle className="h-4 w-4 text-rose-600 shrink-0" />;
    case 'RUNNING':
      return <Loader2 className="h-4 w-4 text-indigo-600 animate-spin shrink-0" />;
    case 'SKIPPED':
      return <MinusCircle className="h-4 w-4 text-slate-400 shrink-0" />;
    default:
      return <Clock className="h-4 w-4 text-slate-400 shrink-0" />;
  }
}

function CategoryBadge({ category }: { category: TestCategory }) {
  const styles: Record<TestCategory, string> = {
    BACKEND: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20',
    FRONTEND: 'bg-violet-50 text-violet-800 ring-violet-600/20',
    SECURITY: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-sans text-[10px] font-semibold tracking-wide ring-1 ring-inset ${styles[category]}`}
    >
      {category === 'BACKEND' && <Server className="h-2.5 w-2.5" />}
      {category === 'FRONTEND' && <Monitor className="h-2.5 w-2.5" />}
      {category === 'SECURITY' && <Shield className="h-2.5 w-2.5" />}
      {category}
    </span>
  );
}

const SUITE_STRIPE: Record<TestCategory, string> = {
  BACKEND: 'border-l-[3px] border-l-emerald-500',
  FRONTEND: 'border-l-[3px] border-l-violet-500',
  SECURITY: 'border-l-[3px] border-l-amber-500',
};

export function RunDetailPage() {
  const { runId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const numericRunId = runId ? Number(runId) : undefined;
  const [run, setRun] = useState<RunDetailRecord | null>(null);
  const [parentRun, setParentRun] = useState<RunDetailRecord | null>(null);
  const [assignableUsers, setAssignableUsers] = useState<UserRecord[]>([]);
  const [assigneeSelection, setAssigneeSelection] = useState<string>('');
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [selectedRcaCaseIds, setSelectedRcaCaseIds] = useState<Set<number>>(new Set());
  const rcaCaseInitRunIdRef = useRef<number | null>(null);
  const [pendingRcaCaseIds, setPendingRcaCaseIds] = useState<Set<number>>(new Set());
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('TESTS');
  const [autoTabbedRunId, setAutoTabbedRunId] = useState<number | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());
  const [expandedRcaIds, setExpandedRcaIds] = useState<Set<number>>(new Set());
  const [evidenceTarget, setEvidenceTarget] = useState<{
    tc: TestCaseRecord;
    kind: 'screenshot' | 'video' | 'log';
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [closePromptOpen, setClosePromptOpen] = useState(false);
  const [closeNote, setCloseNote] = useState('');

  const loadRun = useCallback(() => {
    if (!numericRunId) return;
    api
      .getRun(numericRunId)
      .then((data) => {
        setRun(data);
        setSelectedIds(new Set(data.testCases.filter((tc) => tc.selected).map((tc) => tc.id)));
        if (rcaCaseInitRunIdRef.current !== data.id) {
          setSelectedRcaCaseIds(new Set(data.testCases.filter((tc) => tc.status === 'FAILED').map((tc) => tc.id)));
          rcaCaseInitRunIdRef.current = data.id;
        }
        if (data.status !== 'ANALYZING') {
          setPendingRcaCaseIds(new Set());
        }
        setAssigneeSelection(data.assignedToUserId ? String(data.assignedToUserId) : '');
        if (data.parentRunId) {
          api.getRun(data.parentRunId).then(setParentRun).catch(() => setParentRun(null));
        } else {
          setParentRun(null);
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load run'));
  }, [numericRunId]);

  useEffect(() => {
    loadRun();
    api.listAssignableUsers().then(setAssignableUsers).catch(() => setAssignableUsers([]));
  }, [loadRun]);

  const isEngineer =
    user?.role === 'UI_DEVELOPER' ||
    user?.role === 'BACKEND_DEVELOPER' ||
    user?.role === 'SECURITY_ENGINEER';
  const canRerunFullSuite = user?.role === 'QA_TESTER' || user?.role === 'MANAGER';

  useEffect(() => {
    if (!run || autoTabbedRunId === run.id) return;
    const requestedTab = searchParams.get('tab');
    if (requestedTab === 'REVERIFY' && (run.fixRollup?.totalReverifies ?? 0) > 0) {
      setWorkspaceTab('REVERIFY');
    } else if (requestedTab === 'ATTEMPTS' && run.attemptCount > 1) {
      setWorkspaceTab('ATTEMPTS');
    } else if (isEngineer && run.runType !== 'REVERIFY' && run.rcaPlans.length > 0) {
      setWorkspaceTab('RCA');
    } else {
      setWorkspaceTab('TESTS');
    }
    setAutoTabbedRunId(run.id);
  }, [run, isEngineer, autoTabbedRunId, searchParams]);

  const isStreamActive = Boolean(
    run && ['QUEUED', 'ANALYZING', 'AWAITING_SELECTION', 'RUNNING', 'FIXING'].includes(run.status)
  );
  const sseConnected = useRunStream(numericRunId, isStreamActive, loadRun);

  if (error) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
        {error}
      </div>
    );
  }

  if (!run) {
    return <div className="text-sm text-slate-500">Loading run details...</div>;
  }

  const filteredCases =
    categoryFilter === 'ALL'
      ? run.testCases
      : categoryFilter === 'FAILED'
        ? run.testCases.filter((tc) => tc.status === 'FAILED')
        : run.testCases.filter((tc) => tc.category === categoryFilter);

  const countByCategory = (cat: TestCategory) =>
    run.testCases.filter((tc) => tc.category === cat).length;

  const failedCaseCount = run.testCases.filter((tc) => tc.status === 'FAILED').length;
  const canTriageFailed =
    !isEngineer &&
    user?.role !== 'ADMIN' &&
    ['REPORT_READY', 'RCA_PENDING', 'COMPLETED'].includes(run.status) &&
    failedCaseCount > 0;

  const toggleRcaCase = (id: number) => {
    setSelectedRcaCaseIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleCase = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleExpand = (id: number) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleInlineRca = (planId: number) => {
    setExpandedRcaIds((prev) => {
      const next = new Set(prev);
      if (next.has(planId)) next.delete(planId);
      else next.add(planId);
      return next;
    });
  };

  const handleSelectAllFiltered = (select: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const tc of filteredCases) {
        if (select) next.add(tc.id);
        else next.delete(tc.id);
      }
      return next;
    });
  };

  const handleSaveAndExecute = async (executeAfterSave: boolean) => {
    if (!numericRunId) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await api.updateTestSelection(numericRunId, Array.from(selectedIds));
      if (executeAfterSave) {
        const executed = await api.executeSelectedTests(numericRunId);
        setRun(executed);
      } else {
        setRun(updated);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update selection');
    } finally {
      setSaving(false);
    }
  };

  const canModifySelection = run.status === 'AWAITING_SELECTION';
  const hasReport = ['REPORT_READY', 'COMPLETED', 'RCA_PENDING', 'CLOSED'].includes(run.status) || Boolean(run.aiSummary);
  const hasPendingAssignedPlan = run.rcaPlans.some(
    (p) => p.approvalStatus === 'PENDING' && (!isEngineer || p.assignedToUserId === user?.id)
  );
  const canRequestRca =
    user?.role !== 'ADMIN' &&
    ['REPORT_READY', 'RCA_PENDING', 'COMPLETED'].includes(run.status) &&
    run.testCases.length > 0 &&
    (!isEngineer || (run.runType !== 'REVERIFY' && hasPendingAssignedPlan));
  const timelineNewestFirst = [...run.events].reverse();

  const handleTogglePin = async () => {
    if (!numericRunId) return;
    setSaving(true);
    try {
      setRun(await api.pinRun(numericRunId, !run.pinned));
    } finally {
      setSaving(false);
    }
  };

  const handleAssign = async () => {
    if (!numericRunId) return;
    setSaving(true);
    setError(null);
    try {
      const uid = assigneeSelection ? Number(assigneeSelection) : null;
      const picked = assignableUsers.find((u) => u.id === uid);
      const updated = await api.assignRun(numericRunId, {
        assignedToUserId: uid,
        assignedDepartment: picked ? picked.department : run.assignedDepartment,
      });
      setRun(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to assign run');
    } finally {
      setSaving(false);
    }
  };

  const handleRequestRca = async (extraGuidance: string, testCaseIds?: number[]) => {
    if (!numericRunId) return;
    setSaving(true);
    setError(null);
    if (testCaseIds && testCaseIds.length > 0) {
      setPendingRcaCaseIds(new Set(testCaseIds));
    } else if (run) {
      setPendingRcaCaseIds(new Set(run.testCases.filter((tc) => tc.status === 'FAILED').map((tc) => tc.id)));
    }
    try {
      setRun(await api.requestRca(numericRunId, extraGuidance, testCaseIds));
    } catch (err) {
      setPendingRcaCaseIds(new Set());
      setError(err instanceof Error ? err.message : 'Unable to request RCA');
    } finally {
      setSaving(false);
    }
  };

  const handleAssignTestCase = async (
    tc: TestCaseRecord,
    assignedToUserId: number | null
  ) => {
    if (!numericRunId) return;
    setSaving(true);
    setError(null);
    try {
      const picked = assignableUsers.find((u) => u.id === assignedToUserId);
      const fallbackDept =
        tc.category === 'FRONTEND' ? 'UI' : tc.category === 'SECURITY' ? 'SECURITY' : 'DEV';
      setRun(
        await api.assignTestCase(numericRunId, tc.id, {
          assignedToUserId,
          assignedDepartment: picked ? picked.department : fallbackDept,
        })
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to assign test case');
    } finally {
      setSaving(false);
    }
  };

  const handleApprovePlan = async (planId: number) => {
    setSaving(true);
    setError(null);
    try {
      const reverifyRun = await api.approveRcaPlan(planId);
      navigate(`/runs/${reverifyRun.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to approve resolution plan');
    } finally {
      setSaving(false);
    }
  };

  const handleRejectPlan = async (planId: number, reason: string) => {
    setSaving(true);
    setError(null);
    try {
      setRun(await api.rejectRcaPlan(planId, reason));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reject resolution plan');
    } finally {
      setSaving(false);
    }
  };

  const handleAssignRcaPlan = async (
    planId: number,
    assignedToUserId: number | null,
    assignedDepartment?: RcaPlanRecord['assignedDepartment']
  ) => {
    if (!numericRunId) return;
    setSaving(true);
    setError(null);
    try {
      setRun(await api.assignRcaPlan(numericRunId, planId, { assignedToUserId, assignedDepartment }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to assign bug plan');
    } finally {
      setSaving(false);
    }
  };

  const handleAutoAssignRca = async () => {
    if (!numericRunId) return;
    setSaving(true);
    setError(null);
    try {
      setRun(await api.autoAssignRcaPlans(numericRunId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to auto-route bugs');
    } finally {
      setSaving(false);
    }
  };

  const handleRerunFullSuite = async () => {
    if (!run) return;
    setSaving(true);
    setError(null);
    try {
      const created = await api.startRun({
        projectId: run.projectId,
        jiraId: run.jiraId,
        localRepoPathOverride: run.localRepoPath,
        customJiraTitle: run.jiraTitle || undefined,
        customJiraDescription: run.jiraDescription || undefined,
      });
      navigate(`/runs/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start full re-verification run');
    } finally {
      setSaving(false);
    }
  };

  const openFailedCases = run.fixRollup?.openFailedCases ?? run.failedCount;
  const fixProgress = getFixProgressMeta(run.status, run.failedCount, run.totalCount, run.fixRollup);
  const canCloseRun =
    canRerunFullSuite &&
    run.runType === 'INITIAL' &&
    ['COMPLETED', 'REPORT_READY', 'RCA_PENDING'].includes(run.status);

  const handleCloseRun = async (note?: string) => {
    if (!run) return;
    if (openFailedCases > 0 && (!note || !note.trim())) {
      setClosePromptOpen(true);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const updated = await api.closeRun(run.id, note);
      setRun(updated);
      setClosePromptOpen(false);
      setCloseNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to close run');
    } finally {
      setSaving(false);
    }
  };

  const handleReopenRun = async () => {
    if (!run) return;
    setSaving(true);
    setError(null);
    try {
      setRun(await api.reopenRun(run.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to re-open run');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3.5">
      {/* Compact Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <Link
              to="/runs"
              title="Back to Execution History"
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 hover:text-indigo-600 hover:border-indigo-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              History
            </Link>
            <span className="font-mono text-xs font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
              {run.jiraId}
            </span>
            <h1 className="text-lg font-semibold text-slate-900 truncate">{run.jiraTitle}</h1>
            <RunStatusBadge status={run.status} />
            {run.assignedDepartment && <DepartmentBadge department={run.assignedDepartment} />}
          </div>
          <div className="text-xs text-slate-500 flex items-center gap-2 flex-wrap">
            <span>Run #{run.id}</span>
            <span>·</span>
            <span>{run.projectName}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1 font-mono">
              <FolderGit2 className="h-3.5 w-3.5" />
              {run.localRepoPath}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center shrink-0 flex-wrap">
          {canCloseRun && (
            <button
              type="button"
              disabled={saving}
              onClick={() => handleCloseRun()}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold cursor-pointer disabled:opacity-60 ${
                openFailedCases === 0
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Mark Fixed &amp; Close
            </button>
          )}
          {canRerunFullSuite && run.runType === 'INITIAL' && run.status === 'CLOSED' && (
            <button
              type="button"
              disabled={saving}
              onClick={handleReopenRun}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Re-open
            </button>
          )}
          {canRerunFullSuite && ['COMPLETED', 'REPORT_READY', 'RCA_PENDING', 'CLOSED'].includes(run.status) && (
            <button
              type="button"
              disabled={saving}
              onClick={handleRerunFullSuite}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
            >
              <RotateCw className="h-3.5 w-3.5" />
              Re-run Full Suite
            </button>
          )}
          {canRequestRca && workspaceTab !== 'RCA' && (
            <button
              type="button"
              onClick={() => setWorkspaceTab('RCA')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-700 cursor-pointer"
            >
              <SearchCheck className="h-3.5 w-3.5 text-indigo-600" />
              {run.rcaPlans.length > 0 ? `RCA (${run.rcaPlans.length})` : 'Open RCA'}
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={handleTogglePin}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold border cursor-pointer ${
              run.pinned
                ? 'bg-amber-50 text-amber-800 border-amber-200'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {run.pinned ? <Pin className="h-3.5 w-3.5" /> : <PinOff className="h-3.5 w-3.5" />}
            {run.pinned ? 'Pinned' : 'Pin'}
          </button>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium border ${
              sseConnected
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-slate-100 text-slate-600 border-slate-200'
            }`}
          >
            <Radio className={`h-3.5 w-3.5 ${sseConnected ? 'animate-pulse text-emerald-600' : ''}`} />
            {sseConnected ? 'Live SSE' : 'Idle'}
          </span>
        </div>
      </div>

      {/* QA Resolution & Closure Banner */}
      {run.runType === 'INITIAL' && run.status === 'CLOSED' && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-emerald-950">
            <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
            <div>
              <span className="font-semibold">All Issues Fixed &amp; Run Closed</span>
              {run.closedByName && (
                <span className="text-emerald-800 ml-1.5">
                  · Signed off by {run.closedByName}
                  {run.closedAt ? ` on ${new Date(run.closedAt).toLocaleString()}` : ''}
                </span>
              )}
              {run.closeNote && (
                <span className="text-emerald-900 ml-1.5">— Note: &ldquo;{run.closeNote}&rdquo;</span>
              )}
            </div>
          </div>
          {canRerunFullSuite && (
            <button
              type="button"
              disabled={saving}
              onClick={handleReopenRun}
              className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Re-open Run
            </button>
          )}
        </div>
      )}

      {run.runType === 'INITIAL' &&
        run.status !== 'CLOSED' &&
        fixProgress.tone !== 'none' &&
        (run.failedCount > 0 || fixProgress.readyToClose) && (
          <div
            className={`rounded-xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 ${
              fixProgress.readyToClose
                ? 'border-emerald-200 bg-emerald-50/80 text-emerald-900'
                : fixProgress.tone === 'partial'
                  ? 'border-amber-200 bg-amber-50/80 text-amber-900'
                  : 'border-rose-200 bg-rose-50/80 text-rose-900'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-medium">
              {fixProgress.readyToClose ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
              )}
              <span>
                {fixProgress.readyToClose
                  ? run.failedCount > 0
                    ? `All ${run.fixRollup?.fixedFailedCases ?? run.failedCount}/${run.failedCount} failed issue(s) verified fixed — ready for QA sign-off.`
                    : `All ${run.passedCount} test(s) passed with 0 failures — ready for QA sign-off.`
                  : `${run.fixRollup?.fixedFailedCases ?? 0} of ${run.failedCount} failed test(s) verified fixed · ${openFailedCases} still open.`}
              </span>
            </div>
            {canCloseRun && fixProgress.readyToClose && (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleCloseRun()}
                className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Mark Fixed &amp; Close
              </button>
            )}
          </div>
        )}

      {closePromptOpen && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 space-y-2">
          <div className="text-xs font-semibold text-amber-950">
            {openFailedCases} failed test(s) have not passed re-verification yet. Verify fixes first, or enter a QA closing note to close anyway:
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              value={closeNote}
              onChange={(e) => setCloseNote(e.target.value)}
              placeholder="Closing note (e.g., Remaining failure deferred to next sprint / known issue)..."
              className="flex-1 min-w-[240px] rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs focus:border-indigo-600 focus:outline-none"
            />
            <button
              type="button"
              disabled={!closeNote.trim() || saving}
              onClick={() => handleCloseRun(closeNote)}
              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
            >
              Confirm Close with Note
            </button>
            <button
              type="button"
              onClick={() => {
                setClosePromptOpen(false);
                setCloseNote('');
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Before vs After Re-Verification Banner */}
      {run.runType === 'REVERIFY' && parentRun && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <GitCompareArrows className="h-4 w-4 text-emerald-700 shrink-0" />
            <div className="text-xs text-emerald-900">
              <span className="font-semibold">
                Before vs. After (vs.{' '}
                <Link to={`/runs/${parentRun.id}`} className="underline">
                  Run #{parentRun.id}
                </Link>
                ):
              </span>{' '}
              Before {parentRun.passedCount}P / {parentRun.failedCount}F → After {run.passedCount}P / {run.failedCount}F
              {run.assignedToName && (
                <span className="ml-2 font-medium text-emerald-800">
                  · Fixed by {run.assignedToName}
                  {run.assignedToEmail ? ` (${run.assignedToEmail})` : ''}
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {canRerunFullSuite && (
              <Link
                to={`/runs/${parentRun.id}?tab=REVERIFY`}
                className="rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-50"
              >
                All Fixes on #{parentRun.id}
              </Link>
            )}
            <span className="text-[11px] font-mono font-semibold text-emerald-800 bg-white px-2 py-0.5 rounded border border-emerald-200">
              REVERIFY
            </span>
          </div>
        </div>
      )}

      {/* 5-Stage Pipeline Stepper + Live Subagent Swimlanes */}
      <LivePipelineTracker run={run} />

      {/* Compact AI Manager Executive Summary */}
      {hasReport && run.aiSummary && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Sparkles className="h-4 w-4 text-indigo-600 shrink-0" />
            <p className="text-xs text-slate-700 truncate" title={run.aiSummary}>
              {run.aiSummary}
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-semibold tabular-nums shrink-0">
            <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
              {run.passedCount} Passed
            </span>
            <span className="text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
              {run.failedCount} Failed
            </span>
            <span className="text-slate-600 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
              {run.skippedCount} Skipped
            </span>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Workspace Column with Tabs */}
        <div className="lg:col-span-8 space-y-3">
          {/* Workspace Sub-Navigation Tabs */}
          <div className="flex items-center justify-between border-b border-slate-200 bg-white rounded-t-xl px-4 pt-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setWorkspaceTab('TESTS')}
                className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                  workspaceTab === 'TESTS'
                    ? 'border-indigo-600 text-indigo-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Tests &amp; Evidence ({run.testCases.length})
              </button>
              <button
                type="button"
                onClick={() => setWorkspaceTab('RCA')}
                className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  workspaceTab === 'RCA'
                    ? 'border-indigo-600 text-indigo-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                RCA &amp; Fix Plan
                {run.rcaPlans.length > 0 && (
                  <span className="rounded-full bg-indigo-100 text-indigo-700 px-1.5 py-0.5 text-[10px] font-mono">
                    {run.rcaPlans.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setWorkspaceTab('JIRA')}
                className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                  workspaceTab === 'JIRA'
                    ? 'border-indigo-600 text-indigo-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Jira &amp; Criteria
              </button>
              {run.runType === 'INITIAL' && (run.fixRollup?.totalReverifies ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() => setWorkspaceTab('REVERIFY')}
                  className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                    workspaceTab === 'REVERIFY'
                      ? 'border-indigo-600 text-indigo-700'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Re-verifications
                  <span className="rounded-full bg-emerald-100 text-emerald-800 px-1.5 py-0.5 text-[10px] font-mono">
                    {run.fixRollup?.totalReverifies}
                  </span>
                </button>
              )}
              {run.runType === 'INITIAL' && run.attemptCount > 1 && (
                <button
                  type="button"
                  onClick={() => setWorkspaceTab('ATTEMPTS')}
                  className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                    workspaceTab === 'ATTEMPTS'
                      ? 'border-indigo-600 text-indigo-700'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Attempts
                  <span className="rounded-full bg-slate-100 text-slate-700 px-1.5 py-0.5 text-[10px] font-mono">
                    {run.attemptCount}
                  </span>
                </button>
              )}
            </div>

            {workspaceTab === 'TESTS' && canModifySelection && (
              <div className="flex items-center gap-2 pb-1.5">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveAndExecute(false)}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Save
                </button>
                <button
                  type="button"
                  disabled={saving || selectedIds.size === 0}
                  onClick={() => handleSaveAndExecute(true)}
                  className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                >
                  <Play className="h-3 w-3" />
                  Execute ({selectedIds.size})
                </button>
              </div>
            )}
          </div>

          {/* Tab 1: Compact Horizontal Test Rows */}
          {workspaceTab === 'TESTS' && (
            <div className="rounded-b-xl bg-white border border-t-0 border-slate-200 overflow-hidden -mt-3">
              <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 flex-wrap">
                  {(['ALL', 'FAILED', 'BACKEND', 'FRONTEND', 'SECURITY'] as CategoryFilter[]).map((tab) => {
                    const count =
                      tab === 'ALL'
                        ? run.testCases.length
                        : tab === 'FAILED'
                          ? failedCaseCount
                          : countByCategory(tab);
                    if (tab === 'FAILED' && failedCaseCount === 0) return null;
                    return (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setCategoryFilter(tab)}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                          categoryFilter === tab
                            ? tab === 'FAILED'
                              ? 'bg-rose-600 text-white'
                              : 'bg-slate-900 text-white'
                            : tab === 'FAILED'
                              ? 'text-rose-700 bg-rose-50 hover:bg-rose-100'
                              : 'text-slate-600 hover:bg-slate-200/70'
                        }`}
                      >
                        {tab === 'BACKEND' && <Server className="h-3 w-3" />}
                        {tab === 'FRONTEND' && <Monitor className="h-3 w-3" />}
                        {tab === 'SECURITY' && <Shield className="h-3 w-3" />}
                        <span>{tab}</span>
                        <span className="opacity-75 font-mono">({count})</span>
                      </button>
                    );
                  })}
                </div>
                {canTriageFailed && selectedRcaCaseIds.size > 0 && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleRequestRca('', Array.from(selectedRcaCaseIds))}
                    className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                  >
                    <SearchCheck className="h-3.5 w-3.5" />
                    Generate RCA for Selected ({selectedRcaCaseIds.size})
                  </button>
                )}
                {canModifySelection && filteredCases.length > 0 && (
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => handleSelectAllFiltered(true)}
                      className="font-medium text-indigo-600 hover:underline cursor-pointer"
                    >
                      Select All
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={() => handleSelectAllFiltered(false)}
                      className="font-medium text-slate-500 hover:underline cursor-pointer"
                    >
                      Deselect
                    </button>
                  </div>
                )}
              </div>

              {run.testCases.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  AI Manager Agent is scanning your local codebase and Jira acceptance criteria...
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {filteredCases.map((tc: TestCaseRecord, idx: number) => {
                    const expanded = expandedIds.has(tc.id);
                    const checked = selectedIds.has(tc.id);
                    const showGroupHeader =
                      categoryFilter === 'ALL' &&
                      (idx === 0 || filteredCases[idx - 1].category !== tc.category);
                    const groupCases = showGroupHeader
                      ? filteredCases.filter((item) => item.category === tc.category)
                      : [];
                    const groupFailed = groupCases.filter((item) => item.status === 'FAILED').length;
                    return (
                      <div key={tc.id}>
                        {showGroupHeader && (
                          <div className="px-4 py-1.5 bg-slate-50/90 border-y border-slate-200/70 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                            <span className="inline-flex items-center gap-1.5">
                              {tc.category === 'BACKEND' && <Server className="h-3.5 w-3.5 text-emerald-600" />}
                              {tc.category === 'FRONTEND' && <Monitor className="h-3.5 w-3.5 text-violet-600" />}
                              {tc.category === 'SECURITY' && <Shield className="h-3.5 w-3.5 text-amber-600" />}
                              <span>{tc.category} Suite</span>
                              <span className="font-mono text-slate-400">({groupCases.length})</span>
                            </span>
                            {groupFailed > 0 && (
                              <span className="font-mono text-[10px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded">
                                {groupFailed} Failed
                              </span>
                            )}
                          </div>
                        )}
                        <div className={`px-4 py-2.5 hover:bg-slate-50/80 transition-colors ${SUITE_STRIPE[tc.category]}`}>
                          <div className="flex items-center justify-between gap-3">
                            {/* Left: Status icon (or Checkbox during selection / failed triage) + Title-first info */}
                            <div className="flex items-start gap-2.5 min-w-0 flex-1">
                              {canModifySelection ? (
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleCase(tc.id)}
                                  className="mt-1 rounded border-slate-300 text-indigo-600 focus:ring-indigo-600 cursor-pointer shrink-0"
                                />
                              ) : canTriageFailed && tc.status === 'FAILED' ? (
                                <div className="flex items-center gap-1.5 mt-0.5 shrink-0">
                                  <input
                                    type="checkbox"
                                    checked={selectedRcaCaseIds.has(tc.id)}
                                    onChange={() => toggleRcaCase(tc.id)}
                                    title="Select for batch RCA generation"
                                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-600 cursor-pointer"
                                  />
                                  <TestStatusIcon status={tc.status} />
                                </div>
                              ) : (
                                <div className="mt-0.5">
                                  <TestStatusIcon status={tc.status} />
                                </div>
                              )}

                              <button
                                type="button"
                                onClick={() => toggleExpand(tc.id)}
                                className="text-left min-w-0 flex-1 cursor-pointer"
                              >
                                <div className="text-sm font-medium text-slate-900 leading-snug">
                                  {tc.title}
                                </div>
                                <div className="text-[11px] font-mono text-slate-500 mt-1 flex items-center gap-2 flex-wrap">
                                  <CategoryBadge category={tc.category} />
                                  <span className="font-semibold text-slate-700">{tc.code}</span>
                                  {tc.durationMs !== null && (
                                    <>
                                      <span>·</span>
                                      <span>{tc.durationMs}ms</span>
                                    </>
                                  )}
                                </div>
                              </button>
                            </div>

                          {/* Right: Inline compact evidence buttons + expand chevron */}
                          <div className="flex items-center gap-1.5 shrink-0">
                            {tc.screenshotPath && (
                              <button
                                type="button"
                                title="View Screenshot"
                                onClick={() => setEvidenceTarget({ tc, kind: 'screenshot' })}
                                className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-700 cursor-pointer"
                              >
                                <ImageIcon className="h-3 w-3 text-indigo-600" />
                                <span className="hidden sm:inline">Img</span>
                              </button>
                            )}
                            {tc.videoPath && (
                              <button
                                type="button"
                                title="Watch Video"
                                onClick={() => setEvidenceTarget({ tc, kind: 'video' })}
                                className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-700 cursor-pointer"
                              >
                                <Video className="h-3 w-3 text-violet-600" />
                                <span className="hidden sm:inline">Video</span>
                              </button>
                            )}
                            {tc.logPath && (
                              <button
                                type="button"
                                title={tc.category === 'BACKEND' ? 'View HTTP Request/Response Trace' : 'View Execution Log'}
                                onClick={() => setEvidenceTarget({ tc, kind: 'log' })}
                                className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-700 cursor-pointer"
                              >
                                <FileText className="h-3 w-3 text-emerald-600" />
                                <span className="hidden sm:inline">{tc.category === 'BACKEND' ? 'HTTP Trace' : 'Log'}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => toggleExpand(tc.id)}
                              className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                              aria-label="Toggle details"
                            >
                              {expanded ? (
                                <ChevronDown className="h-4 w-4" />
                              ) : (
                                <ChevronRight className="h-4 w-4" />
                              )}
                            </button>
                          </div>
                        </div>

                        {tc.errorMessage && (
                          <div className="mt-2 ml-6 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded px-2.5 py-1.5">
                            {tc.errorMessage}
                          </div>
                        )}

                        {tc.status === 'FAILED' && (canTriageFailed || isEngineer) && (
                          <div className="mt-2 ml-6 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              {canTriageFailed ? (
                                <>
                                  <span className="text-[11px] font-semibold text-slate-600">Assign:</span>
                                  <select
                                    disabled={saving}
                                    value={tc.assignedToUserId ? String(tc.assignedToUserId) : ''}
                                    onChange={(e) =>
                                      handleAssignTestCase(tc, e.target.value ? Number(e.target.value) : null)
                                    }
                                    className="h-7 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-800"
                                  >
                                    <option value="">Unassigned</option>
                                    {[...assignableUsers]
                                      .filter((u) => u.role !== 'ADMIN')
                                      .sort((a, b) => {
                                        const wanted =
                                          tc.category === 'FRONTEND'
                                            ? 'UI'
                                            : tc.category === 'SECURITY'
                                              ? 'SECURITY'
                                              : 'DEV';
                                        return (a.department === wanted ? 0 : 1) - (b.department === wanted ? 0 : 1);
                                      })
                                      .map((u) => (
                                        <option key={u.id} value={u.id}>
                                          {u.name} ({u.department})
                                        </option>
                                      ))}
                                  </select>
                                </>
                              ) : (
                                tc.assignedToName && (
                                  <span className="text-xs font-medium text-slate-700">
                                    Assigned to {tc.assignedToName}
                                  </span>
                                )
                              )}
                            </div>

                            {(() => {
                              const existingPlan = run.rcaPlans.find(
                                (p) => p.testCaseId === tc.id || p.testCaseCode === tc.code
                              );
                              const generatingForCase =
                                run.status === 'ANALYZING' && pendingRcaCaseIds.has(tc.id);
                              if (generatingForCase) {
                                return (
                                  <span className="h-7 inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 px-2.5 text-xs font-semibold text-indigo-700">
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                    Generating RCA...
                                  </span>
                                );
                              }
                              return existingPlan ? (
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => toggleInlineRca(existingPlan.id)}
                                    className={`h-7 inline-flex items-center gap-1 rounded-md border px-2.5 text-xs font-semibold cursor-pointer ${
                                      expandedRcaIds.has(existingPlan.id)
                                        ? 'border-indigo-600 bg-indigo-600 text-white hover:bg-indigo-700'
                                        : 'border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                                    }`}
                                  >
                                    {expandedRcaIds.has(existingPlan.id) ? (
                                      <>
                                        <Minimize2 className="h-3 w-3" />
                                        Minimize RCA (#{existingPlan.id})
                                      </>
                                    ) : (
                                      <>
                                        <ChevronDown className="h-3 w-3" />
                                        View RCA (#{existingPlan.id})
                                      </>
                                    )}
                                  </button>
                                  {canTriageFailed && (
                                    <button
                                      type="button"
                                      disabled={saving}
                                      onClick={() => handleRequestRca('', [tc.id])}
                                      className="h-7 inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                                    >
                                      Re-run RCA
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() => handleRequestRca('', [tc.id])}
                                  className="h-7 inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                                >
                                  <SearchCheck className="h-3 w-3" />
                                  Generate RCA
                                </button>
                              );
                            })()}
                          </div>
                        )}

                        {(() => {
                          if (!user) return null;
                          const inlinePlan =
                            tc.status === 'FAILED'
                              ? run.rcaPlans.find(
                                  (p) => p.testCaseId === tc.id || p.testCaseCode === tc.code
                                )
                              : undefined;
                          if (!inlinePlan || !expandedRcaIds.has(inlinePlan.id)) return null;
                          return (
                            <div className="mt-2 ml-6">
                              <RcaPlanCard
                                plan={inlinePlan}
                                linkedCase={tc}
                                expanded={true}
                                inlineMode={true}
                                currentUserId={user.id}
                                userRole={user.role}
                                assignableUsers={assignableUsers}
                                busy={saving}
                                onToggleExpand={() => toggleInlineRca(inlinePlan.id)}
                                onApprovePlan={handleApprovePlan}
                                onRejectPlan={handleRejectPlan}
                                onAssignPlan={handleAssignRcaPlan}
                                onOpenEvidence={(c, kind) => setEvidenceTarget({ tc: c, kind })}
                              />
                            </div>
                          );
                        })()}

                        {expanded && (
                          <div className="mt-2 ml-6 rounded-lg bg-slate-50 border border-slate-200/80 p-3 text-xs space-y-1.5">
                            {tc.preconditions && (
                              <div>
                                <span className="font-semibold text-slate-700">Preconditions: </span>
                                <span className="text-slate-600">{tc.preconditions}</span>
                              </div>
                            )}
                            <div>
                              <div className="font-semibold text-slate-700 mb-0.5">Steps:</div>
                              <ol className="list-decimal list-inside space-y-0.5 text-slate-600">
                                {tc.steps.map((step, idx) => (
                                  <li key={idx}>{step}</li>
                                ))}
                              </ol>
                            </div>
                            <div>
                              <span className="font-semibold text-slate-700">Expected: </span>
                              <span className="text-emerald-700 font-medium">{tc.expectedResult}</span>
                            </div>
                          </div>
                        )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Tab 2: RCA & Resolution Plan */}
          {workspaceTab === 'RCA' && user && (
            <div className="-mt-3">
              <RcaPanel
                currentUserId={user.id}
                userRole={user.role}
                rcaPlans={run.rcaPlans}
                testCases={run.testCases}
                assignableUsers={assignableUsers}
                canRequestRca={canRequestRca}
                busy={saving}
                onRequestRca={handleRequestRca}
                onApprovePlan={handleApprovePlan}
                onRejectPlan={handleRejectPlan}
                onAssignPlan={handleAssignRcaPlan}
                onAutoAssign={handleAutoAssignRca}
                onOpenEvidence={(tc, kind) => setEvidenceTarget({ tc, kind })}
              />
            </div>
          )}

          {/* Tab 3: Jira Story & Acceptance Criteria */}
          {workspaceTab === 'JIRA' && (
            <div className="rounded-b-xl bg-white border border-t-0 border-slate-200 p-5 space-y-3 -mt-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h2 className="text-sm font-semibold text-slate-900">Jira Issue &amp; Acceptance Criteria</h2>
                {run.jiraAssigneeEmail && (
                  <span className="text-xs text-slate-500">
                    Jira Assignee: <span className="font-mono text-slate-700">{run.jiraAssigneeEmail}</span>
                  </span>
                )}
              </div>
              <pre className="whitespace-pre-wrap text-sm text-slate-700 font-sans leading-relaxed bg-slate-50 rounded-lg p-4 border border-slate-200/70">
                {run.jiraDescription || 'No description provided.'}
              </pre>
            </div>
          )}

          {/* Tab 4: Paginated Re-verifications */}
          {workspaceTab === 'REVERIFY' && (
            <div className="rounded-b-xl bg-white border border-t-0 border-slate-200 p-5 space-y-3 -mt-3">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-2.5">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Fix Re-verification History</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Searchable, paginated log of every developer patch and its re-verification evidence.
                  </p>
                </div>
                {canRerunFullSuite && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleRerunFullSuite}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                    Re-run Full Regression Suite
                  </button>
                )}
              </div>
              <ReverifyTable parentRunId={run.id} isEngineer={isEngineer} pageSize={20} />
            </div>
          )}

          {/* Tab 5: All Attempts for this Jira Story */}
          {workspaceTab === 'ATTEMPTS' && (
            <div className="rounded-b-xl bg-white border border-t-0 border-slate-200 p-5 space-y-3 -mt-3">
              <div className="border-b border-slate-100 pb-2.5">
                <h2 className="text-sm font-semibold text-slate-900">
                  Run Attempts for {run.jiraId}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Switch between prior executions and full regression re-runs without cluttering the Dashboard.
                </p>
              </div>
              <AttemptsTable runId={run.id} currentRunId={run.id} pageSize={10} />
            </div>
          )}
        </div>

        {/* Right Sticky Inspector Rail: Assignment + Timeline */}
        <div className="lg:col-span-4 space-y-3.5">
          {user?.role !== 'ADMIN' && !isEngineer && (
            <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-700">
                <UserPlus className="h-3.5 w-3.5 text-indigo-600" />
                Assign / Escalate Whole Run
              </div>
              <p className="text-[11px] text-slate-500">
                Routes the entire run. To split Backend/UI/Security bugs to separate developers, assign per bug in{' '}
                <strong>RCA &amp; Resolution</strong>.
              </p>
              <div className="flex gap-2">
                <select
                  value={assigneeSelection}
                  onChange={(e) => setAssigneeSelection(e.target.value)}
                  className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="">Team Queue (Unassigned)</option>
                  {assignableUsers
                    .filter((u) => u.role !== 'ADMIN')
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.role.replace('_', ' ')} · {u.department})
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleAssign}
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer shrink-0"
                >
                  Assign
                </button>
              </div>
            </div>
          )}

          <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-3 h-fit">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                Live Execution Timeline
              </h2>
              <span className="text-[11px] font-mono text-slate-400">Newest first</span>
            </div>
            <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
              {timelineNewestFirst.map((event) => (
                <div key={event.id} className="flex items-start gap-2.5">
                  {event.status === 'DONE' || event.status === 'PASSED' ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 mt-0.5 shrink-0" />
                  ) : event.status === 'ERROR' || event.status === 'FAILED' ? (
                    <AlertCircle className="h-3.5 w-3.5 text-rose-600 mt-0.5 shrink-0" />
                  ) : (
                    <Clock className="h-3.5 w-3.5 text-amber-600 mt-0.5 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="text-[11px] font-mono font-semibold text-slate-800">{event.stage}</div>
                    <div className="text-xs text-slate-600 mt-0.5 leading-snug">{event.message}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      {new Date(event.createdAt).toLocaleTimeString()}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {evidenceTarget && (
        <EvidenceModal
          testCase={evidenceTarget.tc}
          initialKind={evidenceTarget.kind}
          onClose={() => setEvidenceTarget(null)}
        />
      )}
    </div>
  );
}
