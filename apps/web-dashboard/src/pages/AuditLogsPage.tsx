import { useQuery } from '@tanstack/react-query';
import { gatewayApi } from '../lib/api';

export function AuditLogsPage() {
  const logsQ = useQuery({
    queryKey: ['audit-logs'],
    queryFn: async () => (await gatewayApi.get('/audit-logs?limit=50')).data,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-white">Security &amp; Audit Logs</h1>
        <p className="text-xs text-[#A0A8B4]">
          Append-only log of logins, RBAC changes, and annotation reviews (no UPDATE/DELETE API endpoints)
        </p>
      </div>

      <div className="bg-[#111820] border border-[#283340] rounded-lg overflow-hidden">
        {logsQ.isError ? (
          <div className="p-6 text-xs text-[#F59E0B]">
            Sign in as ADMIN or SAFETY_OFFICER on /login to view audit logs.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left font-mono-num">
              <thead className="uppercase text-[#A0A8B4] bg-[#080B10] border-b border-[#283340]">
                <tr>
                  <th className="px-4 py-2.5">Time</th>
                  <th className="px-4 py-2.5">Actor</th>
                  <th className="px-4 py-2.5">Role</th>
                  <th className="px-4 py-2.5">Action</th>
                  <th className="px-4 py-2.5">Resource</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#283340]">
                {(logsQ.data || []).map((log: any) => (
                  <tr key={log.id}>
                    <td className="px-4 py-2 text-[#A0A8B4]">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-2 text-slate-200">{log.user_email}</td>
                    <td className="px-4 py-2 text-[#38BDF8]">{log.user_role}</td>
                    <td className="px-4 py-2 text-slate-200">{log.action}</td>
                    <td className="px-4 py-2 text-[#A0A8B4]">{log.resource}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
