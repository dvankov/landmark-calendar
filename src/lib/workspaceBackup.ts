import { getCampaignVisualization } from './campaignService';
import type {
  Campaign,
  CampaignVisualization,
  HotelTask,
  NotificationSettings,
  StaffDirectoryEntry,
  StaffMember,
} from '../types/campaign';

export interface WorkspaceBackupPayload {
  schemaVersion: 1;
  exportedAt: string;
  workspaceId: 'landmark-creek';
  exportedBy: string;
  counts: {
    campaigns: number;
    visualizations: number;
    tasks: number;
    staff: number;
    staffDirectory: number;
  };
  dailyBudgetCapsByYear: Record<number, number>;
  notificationSettings: NotificationSettings;
  campaigns: Array<Omit<Campaign, 'createdAt' | 'updatedAt'> & { createdAt: string | null; updatedAt: string | null }>;
  visualizations: Record<
    string,
    Omit<CampaignVisualization, 'updatedAt'> & { updatedAt: string | null }
  >;
  tasks: Array<Omit<HotelTask, 'createdAt' | 'updatedAt'> & { createdAt: string | null; updatedAt: string | null }>;
  staff: Array<Omit<StaffMember, 'createdAt' | 'updatedAt'> & { createdAt: string | null; updatedAt: string | null }>;
  staffDirectory: StaffDirectoryEntry[];
}

function serializeTimestamp(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    const fn = (value as { toDate?: unknown }).toDate;
    if (typeof fn === 'function') {
      try {
        const d = (fn as () => Date).call(value);
        return d instanceof Date && !Number.isNaN(d.getTime()) ? d.toISOString() : null;
      } catch {
        return null;
      }
    }
  }
  return null;
}

async function fetchAllVisualizations(
  campaigns: Campaign[]
): Promise<Record<string, Omit<CampaignVisualization, 'updatedAt'> & { updatedAt: string | null }>> {
  const result: Record<string, Omit<CampaignVisualization, 'updatedAt'> & { updatedAt: string | null }> = {};
  const CONCURRENCY = 8;

  for (let i = 0; i < campaigns.length; i += CONCURRENCY) {
    const chunk = campaigns.slice(i, i + CONCURRENCY);
    const settled = await Promise.allSettled(
      chunk.map(async (c) => {
        const viz = await getCampaignVisualization(c.id);
        return { id: c.id, viz };
      })
    );

    for (const item of settled) {
      if (item.status === 'fulfilled' && item.value.viz) {
        const { updatedAt, ...rest } = item.value.viz;
        result[item.value.id] = {
          ...rest,
          updatedAt: serializeTimestamp(updatedAt),
        };
      }
    }
  }

  return result;
}

export async function exportWorkspaceJsonBackup(params: {
  exportedBy: string;
  campaigns: Campaign[];
  tasks: HotelTask[];
  staffMembers: StaffMember[];
  staffDirectory: StaffDirectoryEntry[];
  notificationSettings: NotificationSettings;
  dailyBudgetCapsByYear: Record<number, number>;
}): Promise<WorkspaceBackupPayload['counts']> {
  const {
    exportedBy,
    campaigns,
    tasks,
    staffMembers,
    staffDirectory,
    notificationSettings,
    dailyBudgetCapsByYear,
  } = params;

  const visualizations = await fetchAllVisualizations(campaigns);

  const payload: WorkspaceBackupPayload = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    workspaceId: 'landmark-creek',
    exportedBy,
    counts: {
      campaigns: campaigns.length,
      visualizations: Object.keys(visualizations).length,
      tasks: tasks.length,
      staff: staffMembers.length,
      staffDirectory: staffDirectory.length,
    },
    dailyBudgetCapsByYear,
    notificationSettings,
    campaigns: campaigns.map(({ createdAt, updatedAt, ...rest }) => ({
      ...rest,
      createdAt: serializeTimestamp(createdAt),
      updatedAt: serializeTimestamp(updatedAt),
    })),
    visualizations,
    tasks: tasks.map(({ createdAt, updatedAt, ...rest }) => ({
      ...rest,
      createdAt: serializeTimestamp(createdAt),
      updatedAt: serializeTimestamp(updatedAt),
    })),
    staff: staffMembers.map(({ createdAt, updatedAt, ...rest }) => ({
      ...rest,
      createdAt: serializeTimestamp(createdAt),
      updatedAt: serializeTimestamp(updatedAt),
    })),
    staffDirectory,
  };

  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `landmark-creek-backup-${dateStamp}.json`;
  const jsonText = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return payload.counts;
}
