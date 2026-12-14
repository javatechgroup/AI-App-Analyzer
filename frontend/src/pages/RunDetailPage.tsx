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
  RotateCw,
  SearchCheck,
  Server,
  Shield,
  Sparkles,
  Video,
  XCircle,
} from 'lucide-react';
import { api } from '../lib/api';
import { useRunStream } from '../hooks/useRunStream';
import type {
  RunDetailRecord,
  TestCaseRecord,
  TestCaseStatus,
  TestCategory,
} from '../types/api';
import { RunStatusBadge, getFixProgressMeta } from '../components/Badge';
import { EvidenceModal } from '../components/EvidenceModal';
import { LivePipelineTracker } from '../components/LivePipelineTracker';
import { RcaPanel, RcaPlanCard } from '../components/RcaPanel';
import { AttemptsTable } from '../components/AttemptsTable';
import { ReverifyTable } from '../components/ReverifyTable';
import { ActivityTimeline } from '../components/ActivityTimeline';

type CategoryFilter = 'ALL' | 'FAILED' | TestCategory;
type WorkspaceTab = 'TESTS' | 'RCA' | 'JIRA' | 'REVERIFY' | 'ATTEMPTS' | 'ACTIVITY';

function TestStatusIcon({ status, resolved }: { status: TestCaseStatus; resolved?: boolean }) {
  if (status === 'FAILED' && resolved) {
    return <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />;
  }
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
  const numericRunId = runId ? Number(runId) : undefined;

  const [run, setRun] = useState<RunDetailRecord | null>(null);
  const [parentRun, setParentRun] = useState<RunDetailRecord | null>(null);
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
  const [reverifyingCaseIds, setReverifyingCaseIds] = useState<Set<number>>(new Set());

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
  }, [loadRun]);

  useEffect(() => {
    if (!run || autoTabbedRunId === run.id) return;
    const requestedTab = searchParams.get('tab');
    if (requestedTab === 'REVERIFY' && (run.fixRollup?.totalReverifies ?? 0) > 0) {
      setWorkspaceTab('REVERIFY');
    } else if (requestedTab === 'ATTEMPTS' && run.attemptCount > 1) {
      setWorkspaceTab('ATTEMPTS');
    } else {
      setWorkspaceTab('TESTS');
    }
    setAutoTabbedRunId(run.id);
  }, [run, autoTabbedRunId, searchParams]);

  const isStreamActive = Boolean(
    run && ['QUEUED', 'ANALYZING', 'AWAITING_SELECTION', 'RUNNING', 'FIXING'].includes(run.status)
  );
  const sseConnected = useRunStream(numericRunId, isStreamActive, loadRun);

  const hasActiveCaseReverify = Boolean(
    run?.testCases.some((tc) => tc.reverifyStatus === 'PENDING' || tc.reverifyStatus === 'RUNNING')
  );

  useEffect(() => {
    if (!hasActiveCaseReverify) return;
    const timer = window.setInterval(() => {
      loadRun();
    }, 1500);
    return () => window.clearInterval(timer);
  }, [hasActiveCaseReverify, loadRun]);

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
    ['REPORT_READY', 'RCA_PENDING', 'COMPLETED'].includes(run.status) && failedCaseCount > 0;
  const canModifySelection = run.status === 'AWAITING_SELECTION';
  const hasReport =
    ['REPORT_READY', 'COMPLETED', 'RCA_PENDING'].includes(run.status) || Boolean(run.aiSummary);
  const canRequestRca =
    ['REPORT_READY', 'RCA_PENDING', 'COMPLETED'].includes(run.status) && run.testCases.length > 0;
  const openFailedCases = run.fixRollup?.openFailedCases ?? run.failedCount;
  const fixProgress = getFixProgressMeta(run.status, run.failedCount, run.totalCount, run.fixRollup);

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
        setRun(await api.executeSelectedTests(numericRunId));
      } else {
        setRun(updated);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update selection');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePin = async () => {
    if (!numericRunId) return;
    setSaving(true);
    try {
      setRun(await api.pinRun(numericRunId, !run.pinned));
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
    } else {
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

  const handleApprovePlan = async (planId: number) => {
    setSaving(true);
    setError(null);
    try {
      await api.approveRcaPlan(planId);
      setRun(await api.getRun(run.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to apply resolution plan');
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

  const handleRerunFullSuite = async () => {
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
      setError(err instanceof Error ? err.message : 'Unable to start re-run');
    } finally {
      setSaving(false);
    }
  };

  const handleReverifyTestCase = async (testCaseId: number) => {
    setReverifyingCaseIds((prev) => new Set(prev).add(testCaseId));
    setError(null);
    try {
      setRun(await api.reverifyTestCase(run.id, testCaseId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start targeted re-verify');
    } finally {
      setReverifyingCaseIds((prev) => {
        const next = new Set(prev);
        next.delete(testCaseId);
        return next;
      });
    }
  };

  const openReverifyEvidence = (tc: TestCaseRecord, kind: 'screenshot' | 'video' | 'log') => {
    setEvidenceTarget({
      tc: {
        ...tc,
        title: `${tc.title} (Re-verify #${tc.reverifyRunId})`,
        screenshotPath: tc.reverifyScreenshotPath,
        videoPath: tc.reverifyVideoPath,
        logPath: tc.reverifyLogPath,
        errorMessage: tc.reverifyErrorMessage,
      },
      kind,
    });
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
          </div>
          <div className="text-xs text-slate-500 flex items-center gap-2 flex-wrap">
            <span>Run #{run.id}</span>
            <span>·</span>
            <span>{run.projectName}</span>
            {run.triggeredByName && (
              <>
                <span>·</span>
                <span>by {run.triggeredByName}</span>
              </>
            )}
            <span>·</span>
            <span className="inline-flex items-center gap-1 font-mono">
              <FolderGit2 className="h-3.5 w-3.5" />
              {run.localRepoPath}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center shrink-0 flex-wrap">
          {['COMPLETED', 'REPORT_READY', 'RCA_PENDING'].includes(run.status) && (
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

      {/* Fix Progress Strip when run has failures */}
      {run.runType === 'INITIAL' && fixProgress.tone !== 'none' && run.failedCount > 0 && (
        <div
          className={`rounded-xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 ${
            fixProgress.tone === 'ready'
              ? 'border-emerald-200 bg-emerald-50/80 text-emerald-900'
              : fixProgress.tone === 'partial'
                ? 'border-amber-200 bg-amber-50/80 text-amber-900'
                : 'border-rose-200 bg-rose-50/80 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2 text-xs font-medium">
            {fixProgress.tone === 'ready' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
            )}
            <span>
              {fixProgress.tone === 'ready'
                ? `All ${run.fixRollup?.fixedFailedCases ?? run.failedCount}/${run.failedCount} failed test(s) verified fixed.`
                : `${run.fixRollup?.fixedFailedCases ?? 0} of ${run.failedCount} failed test(s) verified fixed · ${openFailedCases} still open.`}
            </span>
          </div>
          {canRequestRca && run.rcaPlans.length === 0 && (
            <button
              type="button"
              disabled={saving}
              onClick={() => handleRequestRca('')}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              <SearchCheck className="h-3.5 w-3.5" />
              Generate RCA for Failed Cases
            </button>
          )}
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
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to={`/runs/${parentRun.id}`}
              className="rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-50"
            >
              Back to Run #{parentRun.id}
            </Link>
            <span className="text-[11px] font-mono font-semibold text-emerald-800 bg-white px-2 py-0.5 rounded border border-emerald-200">
              REVERIFY
            </span>
          </div>
        </div>
      )}

      {/* 5-Stage Pipeline Stepper + Current Activity */}
      <LivePipelineTracker run={run} onOpenActivity={() => setWorkspaceTab('ACTIVITY')} />

      {/* Compact AI Summary */}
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

      {/* Full-Width Workspace Column with Tabs */}
      <div className="space-y-3">
        {/* Workspace Sub-Navigation Tabs */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-white rounded-t-xl px-4 pt-2 gap-2 flex-wrap">
          <div className="flex items-center gap-1 flex-wrap">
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
              <button
                type="button"
                onClick={() => setWorkspaceTab('ACTIVITY')}
                className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  workspaceTab === 'ACTIVITY'
                    ? 'border-indigo-600 text-indigo-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Activity
                {run.events.length > 0 && (
                  <span className="rounded-full bg-slate-100 text-slate-700 px-1.5 py-0.5 text-[10px] font-mono">
                    {run.events.length}
                  </span>
                )}
              </button>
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

          {/* Tab 1: Compact Test Rows */}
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
                    const existingPlan = run.rcaPlans.find(
                      (p) => p.testCaseId === tc.id || p.testCaseCode === tc.code
                    );
                    const generatingForCase = run.status === 'ANALYZING' && pendingRcaCaseIds.has(tc.id);
                    const isCaseReverifying =
                      reverifyingCaseIds.has(tc.id) ||
                      tc.reverifyStatus === 'RUNNING' ||
                      tc.reverifyStatus === 'PENDING';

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
                                  <TestStatusIcon status={tc.status} resolved={tc.reverifyStatus === 'PASSED'} />
                                </div>
                              ) : (
                                <div className="mt-0.5">
                                  <TestStatusIcon status={tc.status} resolved={tc.reverifyStatus === 'PASSED'} />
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
                                  {isCaseReverifying && (
                                    <span className="inline-flex items-center gap-1 rounded bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 font-sans text-[11px] font-semibold text-indigo-700">
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                      Re-verifying{tc.reverifyRunId ? ` (#${tc.reverifyRunId})` : ''}...
                                    </span>
                                  )}
                                  {!isCaseReverifying && tc.reverifyStatus === 'PASSED' && tc.reverifyRunId && (
                                    <Link
                                      to={`/runs/${tc.reverifyRunId}`}
                                      onClick={(e) => e.stopPropagation()}
                                      className="inline-flex items-center gap-1 rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 font-sans text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                                    >
                                      <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                                      Verified Fixed · Run #{tc.reverifyRunId}
                                      {tc.reverifyDurationMs !== null ? ` (${tc.reverifyDurationMs}ms)` : ''}
                                    </Link>
                                  )}
                                  {!isCaseReverifying && tc.reverifyStatus === 'FAILED' && tc.reverifyRunId && (
                                    <Link
                                      to={`/runs/${tc.reverifyRunId}`}
                                      onClick={(e) => e.stopPropagation()}
                                      className="inline-flex items-center gap-1 rounded bg-rose-50 border border-rose-200 px-1.5 py-0.5 font-sans text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                                    >
                                      <XCircle className="h-3 w-3 text-rose-600" />
                                      Not Fixed · Re-verify #{tc.reverifyRunId} Failed
                                    </Link>
                                  )}
                                </div>
                              </button>
                            </div>

                            {/* Evidence + Expand */}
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
                                {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                              </button>
                            </div>
                          </div>

                          {tc.errorMessage && (
                            <div
                              className={`mt-2 ml-6 text-xs rounded px-2.5 py-1.5 border ${
                                tc.reverifyStatus === 'PASSED'
                                  ? 'text-slate-600 bg-slate-50 border-slate-200'
                                  : 'text-rose-700 bg-rose-50 border-rose-200'
                              }`}
                            >
                              {tc.reverifyStatus === 'PASSED' && (
                                <span className="font-semibold text-emerald-700 mr-1">Initial failure (fixed):</span>
                              )}
                              {tc.errorMessage}
                            </div>
                          )}

                          {tc.reverifyRunId && (tc.reverifyStatus === 'FAILED' || tc.reverifyStatus === 'PASSED') && (
                            <div
                              className={`mt-2 ml-6 flex flex-wrap items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-xs ${
                                tc.reverifyStatus === 'FAILED'
                                  ? 'border-rose-300 bg-rose-50/90 text-rose-900'
                                  : 'border-emerald-200 bg-emerald-50/80 text-emerald-900'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <Link to={`/runs/${tc.reverifyRunId}`} className="font-semibold hover:underline">
                                  Latest Re-verify #{tc.reverifyRunId} {tc.reverifyStatus === 'FAILED' ? 'Failed' : 'Passed'}
                                </Link>
                                {tc.reverifyStatus === 'FAILED' && (
                                  <span className="ml-1.5">
                                    — {tc.reverifyErrorMessage || 'Assertion still failing during re-verification'}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {tc.reverifyScreenshotPath && (
                                  <button
                                    type="button"
                                    onClick={() => openReverifyEvidence(tc, 'screenshot')}
                                    className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:border-indigo-300 cursor-pointer"
                                  >
                                    <ImageIcon className="h-3 w-3 text-indigo-600" />
                                    Img
                                  </button>
                                )}
                                {tc.reverifyVideoPath && (
                                  <button
                                    type="button"
                                    onClick={() => openReverifyEvidence(tc, 'video')}
                                    className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:border-indigo-300 cursor-pointer"
                                  >
                                    <Video className="h-3 w-3 text-violet-600" />
                                    Video
                                  </button>
                                )}
                                {tc.reverifyLogPath && (
                                  <button
                                    type="button"
                                    onClick={() => openReverifyEvidence(tc, 'log')}
                                    className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:border-indigo-300 cursor-pointer"
                                  >
                                    <FileText className="h-3 w-3 text-emerald-600" />
                                    {tc.category === 'BACKEND' ? 'HTTP Trace' : 'Log'}
                                  </button>
                                )}
                              </div>
                            </div>
                          )}

                          {/* Failed test link back from REVERIFY child run */}
                          {tc.status === 'FAILED' && run.runType === 'REVERIFY' && parentRun && (
                            <div className="mt-2 ml-6 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-2">
                              <span className="text-xs text-slate-600">
                                Re-verify of{' '}
                                <Link to={`/runs/${parentRun.id}`} className="font-semibold text-indigo-700 hover:underline">
                                  Run #{parentRun.id}
                                </Link>{' '}
                                ({tc.code})
                              </span>
                              <Link
                                to={`/runs/${parentRun.id}`}
                                className="h-7 inline-flex items-center rounded-md border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                              >
                                Back to Run #{parentRun.id}
                              </Link>
                            </div>
                          )}

                          {/* Simple Failed Case Actions: Generate/View RCA + Re-verify */}
                          {tc.status === 'FAILED' && run.runType === 'INITIAL' && canTriageFailed && (
                            <div className="mt-2 ml-6 flex flex-wrap items-center justify-end gap-2 rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-2">
                              {generatingForCase ? (
                                <span className="h-7 inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 px-2.5 text-xs font-semibold text-indigo-700">
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                  Generating RCA...
                                </span>
                              ) : existingPlan ? (
                                <>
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
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => handleRequestRca('', [tc.id])}
                                    className="h-7 inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                                  >
                                    <SearchCheck className="h-3 w-3" />
                                    Re-run RCA
                                  </button>
                                </>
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
                              )}
                              <button
                                type="button"
                                disabled={saving || isCaseReverifying}
                                onClick={() => handleReverifyTestCase(tc.id)}
                                className="h-7 inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                              >
                                {isCaseReverifying ? (
                                  <>
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                    Re-verifying...
                                  </>
                                ) : (
                                  <>
                                    <RotateCw className="h-3 w-3" />
                                    Re-verify
                                  </>
                                )}
                              </button>
                            </div>
                          )}

                          {existingPlan && expandedRcaIds.has(existingPlan.id) && (
                            <div className="mt-2 ml-6">
                              <RcaPlanCard
                                plan={existingPlan}
                                linkedCase={tc}
                                expanded={true}
                                inlineMode={true}
                                busy={saving}
                                onToggleExpand={() => toggleInlineRca(existingPlan.id)}
                                onApprovePlan={handleApprovePlan}
                                onRejectPlan={handleRejectPlan}
                                onOpenEvidence={(c, kind) => setEvidenceTarget({ tc: c, kind })}
                                onRequestCaseRca={(tcId) => handleRequestRca('', [tcId])}
                                onReverifyCase={handleReverifyTestCase}
                              />
                            </div>
                          )}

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
                                  {tc.steps.map((step, i) => (
                                    <li key={i}>{step}</li>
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

          {/* Tab 2: RCA & Fix Plan */}
          {workspaceTab === 'RCA' && (
            <div className="-mt-3">
              <RcaPanel
                rcaPlans={run.rcaPlans}
                testCases={run.testCases}
                canRequestRca={canRequestRca}
                busy={saving}
                onRequestRca={(extra) => handleRequestRca(extra)}
                onApprovePlan={handleApprovePlan}
                onRejectPlan={handleRejectPlan}
                onOpenEvidence={(tc, kind) => setEvidenceTarget({ tc, kind })}
                onRequestCaseRca={(tcId) => handleRequestRca('', [tcId])}
                onReverifyCase={handleReverifyTestCase}
              />
            </div>
          )}

          {/* Tab 3: Jira & Criteria */}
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
                    Paginated history of applied fixes and targeted re-verification runs.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleRerunFullSuite}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  Re-run Full Suite
                </button>
              </div>
              <ReverifyTable parentRunId={run.id} pageSize={20} />
            </div>
          )}

          {/* Tab 5: All Attempts */}
          {workspaceTab === 'ATTEMPTS' && (
            <div className="rounded-b-xl bg-white border border-t-0 border-slate-200 p-5 space-y-3 -mt-3">
              <div className="border-b border-slate-100 pb-2.5">
                <h2 className="text-sm font-semibold text-slate-900">Run Attempts for {run.jiraId}</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Switch between prior executions and regression re-runs.
                </p>
              </div>
              <AttemptsTable runId={run.id} currentRunId={run.id} pageSize={10} />
            </div>
          )}

          {/* Tab 6: Scannable Activity Timeline */}
          {workspaceTab === 'ACTIVITY' && (
            <div className="-mt-3">
              <ActivityTimeline events={run.events} runStatus={run.status} />
            </div>
          )}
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
