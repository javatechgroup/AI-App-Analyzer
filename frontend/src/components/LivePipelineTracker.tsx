import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  Monitor,
  PauseCircle,
  Server,
  Shield,
  XCircle,
} from 'lucide-react';
import type { RunDetailRecord, TestCaseRecord, TestCategory } from '../types/api';
import { formatStageLabel } from './ActivityTimeline';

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
  const hasReport = ['REPORT_READY', 'COMPLETED', 'RCA_PENDING'].includes(run.status) || Boolean(run.aiSummary);
  const isRcaAnalyzing = run.status === 'ANALYZING' && hasCases;

  const s1: StepState = 'done';

  let s2: StepState = 'pending';
  if (hasCases) s2 = 'done';
  else if (run.status === 'QUEUED' || run.status === 'ANALYZING') s2 = 'active';
  else if (run.status === 'FAILED') s2 = 'error';

  let s3: StepState = 'pending';
  if (run.status === 'AWAITING_SELECTION') s3 = 'waiting';
  else if (['RUNNING', 'FIXING', 'REPORT_READY', 'COMPLETED', 'RCA_PENDING'].includes(run.status) || isRcaAnalyzing) s3 = 'done';

  let s4: StepState = 'pending';
  if (run.status === 'RUNNING' || run.status === 'FIXING') s4 = 'active';
  else if (hasReport || isRcaAnalyzing) s4 = 'done';
  else if (run.status === 'FAILED' && hasCases) s4 = 'error';

  let s5: StepState = 'pending';
  if (isRcaAnalyzing) s5 = 'active';
  else if (run.status === 'RCA_PENDING') s5 = 'waiting';
  else if (run.status === 'COMPLETED' || run.status === 'REPORT_READY') s5 = 'done';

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

export function LivePipelineTracker({
  run,
  onOpenActivity,
}: {
  run: RunDetailRecord;
  onOpenActivity?: () => void;
}) {
  const isActivelyProcessing = ['QUEUED', 'ANALYZING', 'RUNNING', 'FIXING'].includes(run.status);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!isActivelyProcessing && run.finishedAt) return;
    if (!isActivelyProcessing) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [isActivelyProcessing, run.finishedAt]);

  const stages = buildStages(run);
  const latestEvent = run.events.length > 0 ? run.events[run.events.length - 1] : null;
  const durationLabel = formatDuration(run.startedAt, run.finishedAt, nowMs);

  const byCat = (cat: TestCategory) => run.testCases.filter((c) => c.category === cat);
  const lanes = [
    { label: 'Backend Executor', Icon: Server, color: 'text-emerald-600', ...summarizeLane(byCat('BACKEND')) },
    { label: 'Playwright UI', Icon: Monitor, color: 'text-violet-600', ...summarizeLane(byCat('FRONTEND')) },
    { label: 'Security Executor', Icon: Shield, color: 'text-amber-600', ...summarizeLane(byCat('SECURITY')) },
  ];

  const isExecutionActive = run.status === 'RUNNING' || run.status === 'FIXING';
  const latestIsError =
    latestEvent && (latestEvent.status === 'ERROR' || latestEvent.status === 'FAILED' || latestEvent.stage.endsWith('_ERROR'));
  const needsAttention =
    run.status === 'AWAITING_SELECTION' || (run.failedCount > 0 && run.status === 'REPORT_READY');

  const stripTone = latestIsError
    ? {
        box: 'bg-rose-50/85 border-rose-200 border-l-rose-600 text-rose-950',
        pill: 'bg-rose-600 text-white',
        label: 'Error',
        msg: 'text-rose-800',
        btn: 'border-rose-200 text-rose-800 hover:bg-rose-100/70',
      }
    : isActivelyProcessing
      ? {
          box: 'bg-indigo-50/85 border-indigo-200 border-l-indigo-600 text-indigo-950',
          pill: 'bg-indigo-600 text-white',
          label: 'Live',
          msg: 'text-indigo-800',
          btn: 'border-indigo-200 text-indigo-800 hover:bg-indigo-100/70',
        }
      : needsAttention
        ? {
            box: 'bg-amber-50/85 border-amber-200 border-l-amber-500 text-amber-950',
            pill: 'bg-amber-600 text-white',
            label: 'Action',
            msg: 'text-amber-900',
            btn: 'border-amber-200 text-amber-900 hover:bg-amber-100/70',
          }
        : {
            box: 'bg-emerald-50/75 border-emerald-200 border-l-emerald-600 text-emerald-950',
            pill: 'bg-emerald-600 text-white',
            label: 'Done',
            msg: 'text-emerald-800',
            btn: 'border-emerald-200 text-emerald-800 hover:bg-emerald-100/70',
          };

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
          {run.finishedAt ? `Total ${durationLabel}` : `Elapsed ${durationLabel}`}
        </span>
      </div>

      {/* Light Semantic Current Activity Strip */}
      {latestEvent && (
        <div
          className={`rounded-lg border border-l-4 px-3.5 py-2 flex flex-wrap items-center justify-between gap-3 ${stripTone.box}`}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider shrink-0 ${stripTone.pill}`}
            >
              {latestIsError ? (
                <AlertCircle className="h-3 w-3" />
              ) : isActivelyProcessing ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3 w-3" />
              )}
              {stripTone.label}
            </span>
            <span className="text-xs font-semibold shrink-0">
              {formatStageLabel(latestEvent.stage)}
            </span>
            <span className="opacity-35 shrink-0">·</span>
            <span className={`text-xs truncate ${stripTone.msg}`} title={latestEvent.message}>
              {latestEvent.message}
            </span>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden sm:inline text-[11px] font-mono opacity-60 tabular-nums">
              {new Date(latestEvent.createdAt).toLocaleTimeString()}
            </span>
            {onOpenActivity && run.events.length > 1 && (
              <button
                type="button"
                onClick={onOpenActivity}
                className={`inline-flex items-center gap-1 rounded-md border bg-white px-2.5 py-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap transition-colors ${stripTone.btn}`}
              >
                Activity ({run.events.length}) →
              </button>
            )}
          </div>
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
