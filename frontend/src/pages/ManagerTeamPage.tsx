import { useEffect, useState, type FormEvent } from 'react';
import { Plus, UserCheck, UserX } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { UserRecord } from '../types/api';
import { ActiveBadge, DepartmentBadge, RoleBadge } from '../components/Badge';

export function ManagerTeamPage() {
  const { user } = useAuth();
  const [members, setMembers] = useState<UserRecord[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadTeam = () => api.listTeam().then(setMembers);

  useEffect(() => {
    loadTeam();
  }, []);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.createTeamMember({ name, email, password });
      await loadTeam();
      setName('');
      setEmail('');
      setPassword('');
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add team member');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (member: UserRecord) => {
    await api.updateTeamMember(member.id, { name: member.name, active: !member.active });
    await loadTeam();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Manage Team</h1>
            {user && <DepartmentBadge department={user.department} />}
          </div>
          <p className="text-sm text-slate-500 mt-0.5">
            Create and manage members scoped strictly to your {user?.department} department.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          {showForm ? 'Close' : 'Add Team Member'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="rounded-xl bg-white border border-slate-200 p-6 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Add Member to {user?.department} Team</h2>
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm text-rose-700">
              {error}
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
              placeholder="engineer@company.com"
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
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 cursor-pointer"
            >
              {saving ? 'Adding...' : 'Add Team Member'}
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
              <th className="px-5 py-3">Role</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {members.map((m) => (
              <tr key={m.id} className="hover:bg-slate-50/80">
                <td className="px-5 py-3.5 font-medium text-slate-900">{m.name}</td>
                <td className="px-5 py-3.5 font-mono text-xs text-slate-600">{m.email}</td>
                <td className="px-5 py-3.5">
                  <RoleBadge role={m.role} />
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
