import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { getNavForRole } from '../src/components/layout/Sidebar';
import { LoginPage } from '../src/pages/auth/LoginPage';
import { RegisterPage } from '../src/pages/auth/RegisterPage';
import { authApi } from '../src/services/api';

const mockUseAuth = vi.fn();
const mockUseSync = vi.fn();

vi.mock('../src/context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('../src/context/SyncContext', () => ({
  useSync: () => mockUseSync(),
}));

describe('Authentication Forms & Role Navigation', () => {
  it('validates login form inputs and renders Forgot Password link', async () => {
    mockUseAuth.mockReturnValue({
      user: null,
      loading: false,
      login: vi.fn(),
    });
    mockUseSync.mockReturnValue({
      connectivity: 'online',
      checkConnection: vi.fn(),
    });

    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: /forgot password\?/i })).toHaveAttribute(
      'href',
      '/forgot-password'
    );

    const submitBtn = screen.getByRole('button', { name: /sign in/i });
    await userEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText(/please enter a valid email address/i)).toBeInTheDocument();
      expect(screen.getByText(/password is required/i)).toBeInTheDocument();
    });
  });

  it('validates registration coordinator requirement, password strength, and match', async () => {
    vi.spyOn(authApi, 'listApprovedCoordinators').mockResolvedValue([
      { _id: '507f1f77bcf86cd799439099', fullName: 'District Coordinator' },
    ]);
    mockUseAuth.mockReturnValue({
      user: null,
      loading: false,
      register: vi.fn(),
    });

    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>
    );

    await userEvent.type(screen.getByLabelText(/full name/i), 'Dawit Bekele');
    await userEvent.type(screen.getByLabelText(/email address/i), 'dawit@test.org');
    await userEvent.type(screen.getByLabelText(/^password$/i), 'weak');
    await userEvent.type(screen.getByLabelText(/confirm password/i), 'mismatch');
    await userEvent.click(screen.getByRole('button', { name: /register account/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/please select an approved coordinator for your team/i)
      ).toBeInTheDocument();
      expect(screen.getByText(/password must be at least 8 characters/i)).toBeInTheDocument();
      expect(screen.getByText(/passwords do not match/i)).toBeInTheDocument();
    });
  });

  it('provides distinct navigation menus for Field Worker, Coordinator, and Administrator', () => {
    const workerNav = getNavForRole('FIELD_WORKER').map((n) => n.label);
    const coordNav = getNavForRole('COORDINATOR').map((n) => n.label);
    const adminNav = getNavForRole('ADMIN').map((n) => n.label);

    expect(workerNav).toContain('Create Report');
    expect(workerNav).not.toContain('User Management');

    expect(coordNav).toContain('Team Workers');
    expect(coordNav).toContain('Pending Review');
    expect(coordNav).not.toContain('User Management');

    expect(adminNav).toContain('User Management');
    expect(adminNav).toContain('System Health');
    expect(adminNav).toContain('Synchronization Monitoring');
  });
});
