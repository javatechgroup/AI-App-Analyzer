import { useEffect, useState, type FormEvent } from 'react';
import { Plus, UserCheck, UserX } from 'lucide-react';
import { api } from '../lib/api';
import type { Department, UserRecord } from '../types/api';
import { ActiveBadge, DepartmentBadge } from '../components/Badge';

const DISCIPLINES: Department[] = ['QA', 'UI', 'DEV', 'SECURITY'];

export function AdminManagersPage() {
  const [managers, setManagers] = useState<UserRecord[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [department, setDepartment] = useState<Department>('QA');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadManagers = () => api.listManagers().then(setManagers);

  useEffect(() => {
    loadManagers();
  }, []);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.createManager({ name, email, password, department });
      await loadManagers();
      setName('');
      setEmail('');
      setPassword('');
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create manager');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (mgr: UserRecord) => {
    await api.updateManager(mgr.id, {
      name: mgr.name,
      department: mgr.department,
      active: !mgr.active,
    });
    await loadManagers();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Manage Discipline Managers</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Admin creates QA, UI, DEV, and Security Managers who each govern their own team.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          {showForm ? 'Close' : 'Add Manager'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="rounded-xl bg-white border border-slate-200 p-6 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Create Discipline Manager</h2>
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm text-rose-700">
              {error}
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Full Name"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="manager@company.com"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Initial Password (min 6)"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={department}
              onChange={(e) => setDepartment(e.target.value as Department)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {DISCIPLINES.map((d) => (
                <option key={d} value={d}>
                  {d} Manager
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 cursor-pointer"
            >
              {saving ? 'Creating...' : 'Create Manager'}
            </button>
          </div>
        </form>
      )}

      <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="px-5 py-3">Name</th>
              <th className="px-5 py-3">Email</th>
              <th className="px-5 py-3">Discipline</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {managers.map((m) => (
              <tr key={m.id} className="hover:bg-slate-50/80">
                <td className="px-5 py-3.5 font-medium text-slate-900">{m.name}</td>
                <td className="px-5 py-3.5 font-mono text-xs text-slate-600">{m.email}</td>
                <td className="px-5 py-3.5">
                  <DepartmentBadge department={m.department} />
                </td>
                <td className="px-5 py-3.5">
                  <ActiveBadge active={m.active} />
                </td>
                <td className="px-5 py-3.5 text-right">
                  <button
                    type="button"
                    onClick={() => toggleActive(m)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-indigo-600 cursor-pointer"
                  >
                    {m.active ? <UserX className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
                    {m.active ? 'Deactivate' : 'Activate'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
