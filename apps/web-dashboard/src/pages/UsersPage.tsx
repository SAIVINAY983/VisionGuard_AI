import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { gatewayApi } from '../lib/api';

export function UsersPage() {
  const qc = useQueryClient();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'ADMIN' | 'SAFETY_OFFICER' | 'OPERATOR'>('OPERATOR');
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const usersQ = useQuery({
    queryKey: ['users'],
    queryFn: async () => (await gatewayApi.get('/users')).data,
  });

  const createMut = useMutation({
    mutationFn: async () =>
      (await gatewayApi.post('/users', { email, name, password, role })).data,
    onSuccess: () => {
      setEmail('');
      setName('');
      setPassword('');
      setErrMsg(null);
      qc.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err: any) => {
      setErrMsg(err?.response?.data?.message || 'Requires ADMIN role to manage users');
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-white">User &amp; Role Management</h1>
        <p className="text-xs text-[#A0A8B4]">RBAC directory (ADMIN access required)</p>
      </div>

      <div className="bg-[#111820] border border-[#283340] rounded-lg p-4 space-y-3">
        <div className="text-sm font-semibold text-white">Create User</div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <input
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="bg-[#080B10] border border-[#283340] rounded px-3 py-2 font-mono-num"
          />
          <input
            placeholder="Full Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="bg-[#080B10] border border-[#283340] rounded px-3 py-2"
          />
          <input
            type="password"
            placeholder="Password (>= 8 chars)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="bg-[#080B10] border border-[#283340] rounded px-3 py-2 font-mono-num"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as any)}
            className="bg-[#080B10] border border-[#283340] rounded px-3 py-2 font-mono-num"
          >
            <option value="OPERATOR">OPERATOR</option>
            <option value="SAFETY_OFFICER">SAFETY_OFFICER</option>
            <option value="ADMIN">ADMIN</option>
          </select>
          <button
            type="button"
            onClick={() => createMut.mutate()}
            className="inline-flex items-center justify-center gap-1.5 bg-[#38BDF8] text-[#080B10] font-semibold rounded px-3 py-2"
          >
            <UserPlus className="w-4 h-4" /> Create
          </button>
        </div>
        {errMsg && <div className="text-xs text-[#EF4444]">{errMsg}</div>}
      </div>

      <div className="bg-[#111820] border border-[#283340] rounded-lg overflow-hidden">
        {usersQ.isError ? (
          <div className="p-6 text-xs text-[#F59E0B]">
            Sign in as ADMIN on /login to view and manage users.
          </div>
        ) : (
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-[#A0A8B4] bg-[#080B10] border-b border-[#283340]">
              <tr>
                <th className="px-4 py-2.5">ID</th>
                <th className="px-4 py-2.5">Email</th>
                <th className="px-4 py-2.5">Name</th>
                <th className="px-4 py-2.5">Role</th>
                <th className="px-4 py-2.5">Active</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#283340] font-mono-num text-xs">
              {(usersQ.data || []).map((u: any) => (
                <tr key={u.id}>
                  <td className="px-4 py-2.5 text-[#A0A8B4]">#{u.id}</td>
                  <td className="px-4 py-2.5 text-slate-200">{u.email}</td>
                  <td className="px-4 py-2.5 font-sans text-[#C8CFD8]">{u.name}</td>
                  <td className="px-4 py-2.5 text-[#38BDF8]">{u.role}</td>
                  <td className="px-4 py-2.5 text-[#22C55E]">{String(u.is_active)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
