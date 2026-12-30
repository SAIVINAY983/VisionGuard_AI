import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { CamerasPage } from './pages/CamerasPage';
import { DetectionStudioPage } from './pages/DetectionStudioPage';
import { IncidentsPage } from './pages/IncidentsPage';
import { LandingPage } from './pages/LandingPage';
import { LiveMonitoringPage } from './pages/LiveMonitoringPage';
import { ModelInsightsPage } from './pages/ModelInsightsPage';
import { OperationsPage } from './pages/OperationsPage';
import { RulesPage } from './pages/RulesPage';
import { SystemHealthPage } from './pages/SystemHealthPage';
import { TelemetryPage } from './pages/TelemetryPage';
import { VideoAnalysisPage } from './pages/VideoAnalysisPage';
import { ViolationsPage } from './pages/ViolationsPage';
import { ZonesPage } from './pages/ZonesPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5000,
      retry: 1,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route element={<Layout />}>
            <Route path="/dashboard" element={<OperationsPage />} />
            <Route path="/live-monitoring" element={<LiveMonitoringPage />} />
            <Route path="/cameras" element={<CamerasPage />} />
            <Route path="/zones" element={<ZonesPage />} />
            <Route path="/rules" element={<RulesPage />} />
            <Route path="/incidents" element={<IncidentsPage />} />
            <Route path="/telemetry" element={<TelemetryPage />} />
            <Route path="/detect" element={<DetectionStudioPage />} />
            <Route path="/video" element={<VideoAnalysisPage />} />
            <Route path="/violations" element={<ViolationsPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/model-insights" element={<ModelInsightsPage />} />
            <Route path="/health" element={<SystemHealthPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
