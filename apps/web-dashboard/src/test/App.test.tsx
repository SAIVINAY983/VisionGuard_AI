import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LandingPage } from '../pages/LandingPage';
import { StatusBadge } from '../components/StatusBadge';
import { StatCard } from '../components/StatCard';
import { DetectionStudioPage } from '../pages/DetectionStudioPage';

describe('VisionGuard Dashboard Components', () => {
  it('renders LandingPage with verified metrics and Launch Platform CTA', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    );
    expect(screen.getAllByText(/VISION/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/See the risk\./i)).toBeInTheDocument();
    expect(screen.getByText('76.53%')).toBeInTheDocument();
    expect(screen.getByText('46.34 ms')).toBeInTheDocument();
    expect(screen.getAllByText(/Launch Platform/i).length).toBeGreaterThan(0);
  });

  it('renders StatusBadge for OPEN, ACKNOWLEDGED, RESOLVED', () => {
    render(
      <div>
        <StatusBadge status="OPEN" />
        <StatusBadge status="ACKNOWLEDGED" />
        <StatusBadge status="RESOLVED" />
      </div>,
    );
    expect(screen.getByText('OPEN')).toBeInTheDocument();
    expect(screen.getByText('ACKNOWLEDGED')).toBeInTheDocument();
    expect(screen.getByText('RESOLVED')).toBeInTheDocument();
  });

  it('renders StatCard value and label', () => {
    render(<StatCard label="Open Violations" value={42} sublabel="Active" accent="danger" />);
    expect(screen.getByText('Open Violations')).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();
  });

  it('renders DetectionStudioPage with disabled submit until file is selected', () => {
    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <DetectionStudioPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const btn = screen.getByRole('button', { name: /Run PPE Detection/i });
    expect(btn).toBeDisabled();
  });
});
