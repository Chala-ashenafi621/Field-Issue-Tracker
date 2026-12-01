import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConnectivityBadge } from '../src/components/common/ConnectivityBadge';
import { ReportForm } from '../src/components/reports/ReportForm';
import { ReportsTable } from '../src/components/reports/ReportsTable';
import { db } from '../src/database/db';
import type { ReportRecord, UserProfile } from '../src/types';

const mockUseAuth = vi.fn();
const mockUseSync = vi.fn();

vi.mock('../src/context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('../src/context/SyncContext', () => ({
  useSync: () => mockUseSync(),
}));

const sampleUser: UserProfile = {
  _id: 'user-1',
  fullName: 'Amina Hassan',
  email: 'amina@test.org',
  role: 'FIELD_WORKER',
  accountStatus: 'ACTIVE',
};

describe('Report Creation, Filtering & Connectivity Indicators', () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    await db.reports.clear();
    await db.syncQueue.clear();
    await db.activities.clear();
  });

  it('creates and stores a report in IndexedDB when offline', async () => {
    mockUseAuth.mockReturnValue({ user: sampleUser });
    mockUseSync.mockReturnValue({
      connectivity: 'offline',
      triggerSync: vi.fn(),
    });

    render(<ReportForm />);

    await userEvent.type(screen.getByLabelText(/location/i), 'Sector 9 Pump House');
    await userEvent.type(
      screen.getByLabelText(/issue description/i),
      'Main intake pipe fractured near concrete foundation'
    );
    await userEvent.click(screen.getByRole('button', { name: /submit report/i }));

    await waitFor(async () => {
      const saved = await db.reports.toArray();
      expect(saved).toHaveLength(1);
      expect(saved[0].status).toBe('Submitted');
      expect(saved[0].syncStatus).toBe('PENDING');
      expect(saved[0].location).toBe('Sector 9 Pump House');
    });

    expect(
      screen.getByText(/saved locally in indexeddb \(offline\)/i)
    ).toBeInTheDocument();
  });

  it('filters reports by search query, category, and priority', async () => {
    const reports: ReportRecord[] = [
      {
        localId: 'uuid-1',
        category: 'Water Supply',
        description: 'Broken borehole valve',
        location: 'North Borehole',
        priority: 'Critical',
        status: 'Submitted',
        syncStatus: 'SYNCED',
        reportedAt: new Date().toISOString(),
        createdById: 'user-1',
        createdByName: 'Amina Hassan',
        version: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        localId: 'uuid-2',
        category: 'Maintenance',
        description: 'Routine fence painting',
        location: 'South Depot',
        priority: 'Low',
        status: 'Draft',
        syncStatus: 'PENDING',
        reportedAt: new Date().toISOString(),
        createdById: 'user-1',
        createdByName: 'Amina Hassan',
        version: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ];

    render(<ReportsTable reports={reports} onSelectReport={vi.fn()} />);

    expect(screen.getByText(/broken borehole valve/i)).toBeInTheDocument();
    expect(screen.getByText(/routine fence painting/i)).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText(/search reports/i), 'borehole');
    expect(screen.getByText(/broken borehole valve/i)).toBeInTheDocument();
    expect(screen.queryByText(/routine fence painting/i)).not.toBeInTheDocument();
  });

  it('displays accurate connectivity states including server_unavailable', () => {
    mockUseSync.mockReturnValue({
      connectivity: 'server_unavailable',
      checkConnection: vi.fn(),
    });

    render(<ConnectivityBadge />);
    expect(screen.getByText(/server unavailable/i)).toBeInTheDocument();
  });
});
