import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import { api } from '../lib/api';
import type { RunSummaryRecord } from '../types/api';
import { RunStatusBadge } from './Badge';

export function AttemptsTable({
  runId,
  currentRunId,
  pageSize = 10,
}: {
  runId: number;
  currentRunId?: number;
  pageSize?: number;
}) {
  const [rows, setRows] = useState<RunSummaryRecord[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .listRunAttempts(runId, page, pageSize)
      .then((res) => {
        if (!active) return;
        setRows(res.content);
        setTotalPages(res.totalPages);
        setTotalElements(res.totalElements);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [runId, page, pageSize]);

  return (
    <div className="space-y-2.5">
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="px-3.5 py-2">Attempt</th>
              <th className="px-3.5 py-2">Results</th>
              <th className="px-3.5 py-2">Fixes</th>
              <th className="px-3.5 py-2">Status</th>
              <th className="px-3.5 py-2">Started</th>
              <th className="px-3.5 py-2 text-right">View</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row, idx) => {
              const isLatest = page === 0 && idx === 0;
              const isViewing = currentRunId === row.id;
              const fixes = row.fixRollup?.totalReverifies ?? 0;
              return (
                <tr key={row.id} className={isViewing ? 'bg-indigo-50/40' : 'hover:bg-slate-50/80'}>
                  <td className="px-3.5 py-2.5 font-mono font-semibold text-slate-800 whitespace-nowrap">
                    <span>#{row.id}</span>
                    {isLatest && (
                      <span className="ml-2 rounded bg-indigo-100 text-indigo-700 px-1.5 py-0.5 text-[10px] font-semibold">
                        LATEST
                      </span>
                    )}
                  </td>
                  <td className="px-3.5 py-2.5 font-mono tabular-nums whitespace-nowrap">
                    {row.totalCount === 0 ? (
                      <span className="text-slate-400">Pending</span>
                    ) : (
                      <span>
                        <span className="text-emerald-700">{row.passedCount}P</span>
                        {' / '}
                        <span className={row.failedCount > 0 ? 'text-rose-600 font-semibold' : 'text-slate-600'}>
                          {row.failedCount}F
                        </span>
                      </span>
                    )}
                  </td>
                  <td className="px-3.5 py-2.5 text-slate-600 whitespace-nowrap">
                    {fixes > 0 ? `${row.fixRollup?.passedReverifies ?? 0}/${fixes} verified` : '—'}
                  </td>
                  <td className="px-3.5 py-2.5 whitespace-nowrap">
                    <RunStatusBadge status={row.status} />
                  </td>
                  <td className="px-3.5 py-2.5 text-slate-500 whitespace-nowrap">
                    {new Date(row.startedAt).toLocaleString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                  </td>
                  <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                    <Link
                      to={`/runs/${row.id}`}
                      className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:text-indigo-800"
                    >
                      Open
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  </td>
                </tr>
              );
            })}
            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                  No run attempts recorded.
                </td>
              </tr>
            )}
            {loading && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                  Loading run attempts...
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>
            Page {page + 1} of {totalPages} ({totalElements} total attempts)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 disabled:opacity-50 cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <button
              type="button"
              disabled={page + 1 >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 disabled:opacity-50 cursor-pointer"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
