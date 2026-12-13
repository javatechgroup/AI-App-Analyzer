import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, ExternalLink, Search } from 'lucide-react';
import { api } from '../lib/api';
import type { Department, RunSummaryRecord } from '../types/api';
import { DepartmentBadge, RunStatusBadge } from './Badge';

export function ReverifyTable({
  parentRunId,
  isEngineer,
  pageSize = 20,
}: {
  parentRunId: number;
  isEngineer?: boolean;
  pageSize?: number;
}) {
  const [rows, setRows] = useState<RunSummaryRecord[]>([]);
  const [department, setDepartment] = useState<Department | ''>('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setPage(0);
  }, [parentRunId, department, search]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .listReverifyRuns(parentRunId, {
        department: department || undefined,
        search: search.trim() || undefined,
        page,
        size: pageSize,
      })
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
  }, [parentRunId, department, search, page, pageSize]);

  return (
    <div className="space-y-3">
      {!isEngineer && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search developer name or email..."
              className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-1 text-xs focus:border-indigo-600 focus:outline-none"
            />
          </div>
          <select
            value={department}
            onChange={(e) => setDepartment(e.target.value as Department | '')}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
          >
            <option value="">All Teams</option>
            <option value="UI">UI Team</option>
            <option value="DEV">Backend Team</option>
            <option value="SECURITY">Security Team</option>
          </select>
        </div>
      )}

      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="px-3.5 py-2.5">Run</th>
              <th className="px-3.5 py-2.5">Team</th>
              <th className="px-3.5 py-2.5">Fixed By</th>
              <th className="px-3.5 py-2.5">Result</th>
              <th className="px-3.5 py-2.5">Status</th>
              <th className="px-3.5 py-2.5">Time</th>
              <th className="px-3.5 py-2.5 text-right">Evidence</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => (
              <tr key={row.id} className="hover:bg-slate-50/80">
                <td className="px-3.5 py-2.5 font-mono font-semibold text-slate-700">#{row.id}</td>
                <td className="px-3.5 py-2.5">
                  {row.assignedDepartment ? <DepartmentBadge department={row.assignedDepartment} /> : '—'}
                </td>
                <td className="px-3.5 py-2.5">
                  <div className="font-medium text-slate-900">{row.assignedToName || 'Engineer'}</div>
                  {row.assignedToEmail && (
                    <div className="text-[11px] font-mono text-slate-500">{row.assignedToEmail}</div>
                  )}
                </td>
                <td className="px-3.5 py-2.5 font-mono tabular-nums">
                  {row.totalCount === 0 ? (
                    <span className="text-slate-400">Pending</span>
                  ) : (
                    <span className={row.failedCount > 0 ? 'text-rose-700 font-semibold' : 'text-emerald-700 font-semibold'}>
                      {row.passedCount}P / {row.failedCount}F
                    </span>
                  )}
                </td>
                <td className="px-3.5 py-2.5">
                  <RunStatusBadge status={row.status} />
                </td>
                <td className="px-3.5 py-2.5 text-slate-500">{new Date(row.startedAt).toLocaleString()}</td>
                <td className="px-3.5 py-2.5 text-right">
                  <Link
                    to={`/runs/${row.id}`}
                    className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:text-indigo-800"
                  >
                    Open
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </td>
              </tr>
            ))}
            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                  No re-verification runs match your filter.
                </td>
              </tr>
            )}
            {loading && (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-slate-400">
                  Loading re-verifications...
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>
            Showing page {page + 1} of {totalPages} ({totalElements} total fix runs)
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
