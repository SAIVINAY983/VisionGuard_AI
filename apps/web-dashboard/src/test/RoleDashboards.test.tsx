import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { vi } from 'vitest';
import { Layout } from '../components/Layout';
import { OperationsPage } from '../pages/OperationsPage';
import { LoginPage } from '../pages/LoginPage';
import * as AuthContextModule from '../context/AuthContext';

function renderWithProviders(ui: React.ReactElement, initialRoute = '/dashboard') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialRoute]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Role-Specific Dashboards & Navigation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders Administration Command Center and admin links for ADMIN', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { id: 1, email: 'admin@visionguard.local', name: 'System Admin', role: 'ADMIN' },
      token: 'fake-tok',
      login: vi.fn(),
      logout: vi.fn(),
    });

    renderWithProviders(
      <Routes>
        <Route element={<Layout />}>
          <Route path="/dashboard" element={<OperationsPage />} />
        </Route>
      </Routes>,
    );

    expect(screen.getByText(/Administration Command Center/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Users & RBAC/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Settings & Models/i)).toBeInTheDocument();
  });

  it('renders Safety Intelligence Center for SAFETY_OFFICER without ADMIN-only links', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        id: 2,
        email: 'officer@visionguard.local',
        name: 'Safety Officer',
        role: 'SAFETY_OFFICER',
      },
      token: 'fake-tok',
      login: vi.fn(),
      logout: vi.fn(),
    });

    renderWithProviders(
      <Routes>
        <Route element={<Layout />}>
          <Route path="/dashboard" element={<OperationsPage />} />
        </Route>
      </Routes>,
    );

    expect(screen.getByText(/Safety Intelligence Center/i)).toBeInTheDocument();
    expect(screen.queryByText(/Users & RBAC/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Settings & Models/i)).not.toBeInTheDocument();
  });

  it('renders Live Operations Center for OPERATOR without restricted links', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        id: 3,
        email: 'operator@visionguard.local',
        name: 'Control Operator',
        role: 'OPERATOR',
      },
      token: 'fake-tok',
      login: vi.fn(),
      logout: vi.fn(),
    });

    renderWithProviders(
      <Routes>
        <Route element={<Layout />}>
          <Route path="/dashboard" element={<OperationsPage />} />
        </Route>
      </Routes>,
    );

    expect(screen.getByText(/Live Operations Center/i)).toBeInTheDocument();
    expect(screen.queryByText(/Users & RBAC/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Audit Logs/i)).not.toBeInTheDocument();
  });

  it('validates LoginPage email and password fields', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: null,
      token: null,
      login: vi.fn(),
      logout: vi.fn(),
    });

    renderWithProviders(<LoginPage />, '/login');
    expect(screen.getByText(/Welcome back/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Sign In to Platform/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/valid work email/i);
  });
});
