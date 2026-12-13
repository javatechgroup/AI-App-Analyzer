import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Loader2,
  Monitor,
  PauseCircle,
  Server,
  Shield,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { RunDetailRecord, TestCaseRecord, TestCategory } from '../types/api';

type StepState = 'done' | 'active' | 'waiting' | 'error' | 'pending';

interface StageItem {
  key: string;
  label: string;
  state: StepState;
}

function formatDuration(startedAt: string, finishedAt: string | null, nowMs: number): string {
  const start = new Date(startedAt).getTime();
  const end = finishedAt ? new Date(finishedAt).getTime() : nowMs;
  const secs = Math.max(0, (end - start) / 1000);
  return secs < 60 ? `${secs.toFixed(1)}s` : `${Math.floor(secs / 60)}m ${Math.round(secs % 60)}s`;
}

function buildStages(run: RunDetailRecord): StageItem[] {
  const hasCases = run.testCases.length > 0;
  const hasReport = ['REPORT_READY', 'COMPLETED', 'RCA_PENDING', 'CLOSED'].includes(run.status) || Boolean(run.aiSummary);
  const isRcaAnalyzing = run.status === 'ANALYZING' && hasCases;

  const s1: StepState = 'done';

  let s2: StepState = 'pending';
  if (hasCases) s2 = 'done';
  else if (run.status === 'QUEUED' || run.status === 'ANALYZING') s2 = 'active';
  else if (run.status === 'FAILED') s2 = 'error';

  let s3: StepState = 'pending';
  if (run.status === 'AWAITING_SELECTION') s3 = 'waiting';
  else if (['RUNNING', 'FIXING', 'REPORT_READY', 'COMPLETED', 'RCA_PENDING', 'CLOSED'].includes(run.status) || isRcaAnalyzing) s3 = 'done';

  let s4: StepState = 'pending';
  if (run.status === 'RUNNING' || run.status === 'FIXING') s4 = 'active';
  else if (hasReport || isRcaAnalyzing) s4 = 'done';
  else if (run.status === 'FAILED' && hasCases) s4 = 'error';

  let s5: StepState = 'pending';
  if (isRcaAnalyzing) s5 = 'active';
  else if (run.status === 'RCA_PENDING') s5 = 'waiting';
  else if (run.status === 'COMPLETED' || run.status === 'REPORT_READY' || run.status === 'CLOSED') s5 = 'done';

  return [
    { key: 'jira', label: '1. Jira Fetch', state: s1 },
    { key: 'analysis', label: '2. AI Analysis', state: s2 },
    { key: 'review', label: '3. Review Plan', state: s3 },
    { key: 'execute', label: '4. Parallel Run', state: s4 },
    { key: 'report', label: '5. Report & RCA', state: s5 },
  ];
}

function StepIcon({ state }: { state: StepState }) {
  switch (state) {
    case 'done':
      return <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />;
    case 'active':
      return <Loader2 className="h-3.5 w-3.5 text-indigo-600 animate-spin shrink-0" />;
    case 'waiting':
      return <PauseCircle className="h-3.5 w-3.5 text-amber-600 shrink-0" />;
    case 'error':
      return <XCircle className="h-3.5 w-3.5 text-rose-600 shrink-0" />;
    default:
      return <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />;
  }
}

function summarizeLane(cases: TestCaseRecord[]) {
  const selected = cases.filter((c) => c.selected);
  if (selected.length === 0) {
    return { tone: 'idle' as const, summary: 'No tests selected' };
  }
  const running = selected.find((c) => c.status === 'RUNNING');
  const done = selected.filter((c) => ['PASSED', 'FAILED', 'SKIPPED'].includes(c.status));
  const failed = selected.filter((c) => c.status === 'FAILED').length;
  const passed = selected.filter((c) => c.status === 'PASSED').length;

  if (running) {
    return {
      tone: 'active' as const,
      summary: `Running ${running.code} (${done.length}/${selected.length})...`,
    };
  }
  if (done.length === selected.length) {
    return {
      tone: failed > 0 ? ('error' as const) : ('done' as const),
      summary: failed > 0 ? `${passed} passed · ${failed} failed` : `${passed}/${selected.length} passed`,
    };
  }
  if (done.length > 0) {
    return {
      tone: 'active' as const,
      summary: `${done.length}/${selected.length} completed...`,
    };
  }
  return {
    tone: 'idle' as const,
    summary: `Queued (${selected.length} tests)`,
  };
}

export function LivePipelineTracker({ run }: { run: RunDetailRecord }) {
  const isActivelyProcessing = ['QUEUED', 'ANALYZING', 'RUNNING', 'FIXING'].includes(run.status);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!isActivelyProcessing) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [isActivelyProcessing]);

  const stages = buildStages(run);
  const latestEvent = run.events.length > 0 ? run.events[run.events.length - 1] : null;
  const durationLabel = formatDuration(run.startedAt, run.finishedAt, nowMs);

  const byCat = (cat: TestCategory) => run.testCases.filter((c) => c.category === cat);
  const lanes = [
    { label: 'Backend Executor', Icon: Server, color: 'text-emerald-600', ...summarizeLane(byCat('BACKEND')) },
    { label: 'Playwright UI', Icon: Monitor, color: 'text-violet-600', ...summarizeLane(byCat('FRONTEND')) },
    { label: 'Security Executor', Icon: Shield, color: 'text-amber-600', ...summarizeLane(byCat('SECURITY')) },
  ];

  const isAnalysisActive = run.status === 'QUEUED' || run.status === 'ANALYZING';
  const isExecutionActive = run.status === 'RUNNING' || run.status === 'FIXING';

  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 space-y-2.5 shadow-2xs">
      {/* 5-Stage Pipeline Stepper */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {stages.map((step, idx) => {
            const pillCls =
              step.state === 'active'
                ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                : step.state === 'waiting'
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : step.state === 'done'
                    ? 'bg-emerald-50/70 text-emerald-800 border-emerald-200/80'
                    : step.state === 'error'
                      ? 'bg-rose-50 text-rose-800 border-rose-200'
                      : 'bg-slate-50 text-slate-500 border-slate-200';
            return (
              <div key={step.key} className="flex items-center gap-1.5">
                <span className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-semibold ${pillCls}`}>
                  <StepIcon state={step.state} />
                  {step.label}
                </span>
                {idx < stages.length - 1 && <span className="text-slate-300 text-xs">→</span>}
              </div>
            );
          })}
        </div>
        <span className="text-[11px] font-mono text-slate-500 tabular-nums">
          {isActivelyProcessing ? `Elapsed ${durationLabel}` : `Total ${durationLabel}`}
        </span>
      </div>

      {/* Subagent Activity Swimlanes while active */}
      {isAnalysisActive && (
        <div className="rounded-lg border border-indigo-200/80 bg-indigo-50/60 px-3 py-2 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="h-3.5 w-3.5 text-indigo-600 animate-pulse shrink-0" />
            <span className="text-xs font-semibold text-indigo-950 shrink-0">
              {run.testCases.length > 0 ? 'RCA Resolver Subagent:' : 'AI Manager + Test Generator:'}
            </span>
            <span className="text-xs text-indigo-800 truncate">
              {latestEvent ? latestEvent.message : 'Initializing local workspace scan...'}
            </span>
          </div>
          <span className="text-[11px] font-mono font-semibold text-indigo-700 shrink-0">
            {latestEvent?.stage ?? 'QUEUED'}
          </span>
        </div>
      )}

      {run.status === 'AWAITING_SELECTION' && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 flex items-center justify-between gap-2 text-xs text-amber-900">
          <span>
            <strong>Action Needed:</strong> Review the {run.testCases.length} generated test cases below and click{' '}
            <strong>Execute</strong> to start parallel Backend &amp; Playwright runs.
          </span>
        </div>
      )}

      {isExecutionActive && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {lanes.map(({ label, Icon, color, tone, summary }) => {
            const boxCls =
              tone === 'active'
                ? 'border-indigo-200 bg-indigo-50/60'
                : tone === 'done'
                  ? 'border-emerald-200 bg-emerald-50/60'
                  : tone === 'error'
                    ? 'border-rose-200 bg-rose-50/60'
                    : 'border-slate-200 bg-slate-50';
            return (
              <div key={label} className={`rounded-lg border px-3 py-2 flex items-center justify-between gap-2 ${boxCls}`}>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-800">
                    <Icon className={`h-3.5 w-3.5 ${color} shrink-0`} />
                    <span className="truncate">{label}</span>
                  </div>
                  <div className="text-[11px] text-slate-600 truncate mt-0.5">{summary}</div>
                </div>
                {tone === 'active' && <Loader2 className="h-3.5 w-3.5 text-indigo-600 animate-spin shrink-0" />}
                {tone === 'done' && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />}
                {tone === 'error' && <XCircle className="h-3.5 w-3.5 text-rose-600 shrink-0" />}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
