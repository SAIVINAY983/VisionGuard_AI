import { useAuth } from '../context/AuthContext';
import { AdminDashboard } from '../components/dashboard/AdminDashboard';
import { SafetyOfficerDashboard } from '../components/dashboard/SafetyOfficerDashboard';
import { OperatorDashboard } from '../components/dashboard/OperatorDashboard';
import { GuidedOnboarding } from '../components/GuidedOnboarding';

export function OperationsPage() {
  const { user } = useAuth();
  const role = user?.role || 'OPERATOR';

  return (
    <div className="space-y-8">
      {role === 'ADMIN' ? (
        <AdminDashboard />
      ) : role === 'SAFETY_OFFICER' ? (
        <SafetyOfficerDashboard />
      ) : (
        <OperatorDashboard />
      )}
      <GuidedOnboarding />
    </div>
  );
}
