import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { INITIAL_LANDMARK_CAMPAIGNS } from '../data/seedCampaigns';
import { PDF_IMPORTED_CAMPAIGNS_2027 } from '../data/pdfImportedCampaigns';
import {
  CAMPAIGN_STATUSES,
  DEFAULT_NOTIFICATION_SETTINGS,
  MONTHS_BG,
  buildCopiedCampaignForYear,
  compareCampaignsChronologically,
  deriveMonthYearFromDate,
  formatBgDate,
  getReadinessDeadlineIso,
  normalizeCampaignAttachments,
  normalizeChannels,
  normalizeOptionalDepartment,
  normalizeTarget,
  sanitizeCampaignPayload,
  sanitizeCampaignVisualizationPayload,
  type Campaign,
  type CampaignInput,
  type CampaignStatus,
  type CampaignVisualization,
  type CampaignVisualizationInput,
  type NotificationSettings,
} from '../types/campaign';
import { db, handleFirestoreError, OperationType } from './firebase';

function makeSafeId(prefix = 'lc'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    const displayName = (user.displayName || user.email?.split('@')[0] || 'Екип Landmark').slice(0, 120);
    const email = (user.email || '').slice(0, 200);
    const photoURL = (user.photoURL || '').slice(0, 500);

    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email,
        photoURL,
        role: 'member',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        email,
        photoURL,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function ensureNotificationSettings(userId: string): Promise<void> {
  const path = `users/${userId}/settings/notifications`;
  const ref = doc(db, 'users', userId, 'settings', 'notifications');
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        userId,
        ...DEFAULT_NOTIFICATION_SETTINGS,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToNotificationSettings(
  userId: string,
  onData: (settings: NotificationSettings) => void
): Unsubscribe {
  const path = `users/${userId}/settings/notifications`;
  const ref = doc(db, 'users', userId, 'settings', 'notifications');
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        onData({
          userId,
          browserEnabled: Boolean(data.browserEnabled),
          leadDays: Array.isArray(data.leadDays) ? data.leadDays : DEFAULT_NOTIFICATION_SETTINGS.leadDays,
          alertOnPrepStart: data.alertOnPrepStart ?? true,
          alertOnLaunch: data.alertOnLaunch ?? true,
          alertOnEventDate: data.alertOnEventDate ?? true,
          alertOnApprovalNeeded: data.alertOnApprovalNeeded ?? true,
          alertOnOverdue: data.alertOnOverdue ?? true,
          readAlertIds: Array.isArray(data.readAlertIds) ? data.readAlertIds : [],
          snoozedUntilMap:
            data.snoozedUntilMap && typeof data.snoozedUntilMap === 'object' ? data.snoozedUntilMap : {},
        });
      } else {
        onData({ userId, ...DEFAULT_NOTIFICATION_SETTINGS });
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function saveNotificationSettings(
  userId: string,
  settings: NotificationSettings
): Promise<void> {
  const path = `users/${userId}/settings/notifications`;
  const ref = doc(db, 'users', userId, 'settings', 'notifications');

  const cleanLeadDays = Array.from(
    new Set(
      (settings.leadDays || [])
        .map((n) => Math.max(0, Math.min(30, Math.round(Number(n)))))
        .filter((n) => !Number.isNaN(n))
    )
  )
    .sort((a, b) => b - a)
    .slice(0, 6);

  const cleanReadIds = Array.from(new Set((settings.readAlertIds || []).map((id) => String(id).slice(0, 160))))
    .filter(Boolean)
    .slice(-200);

  const nowIso = new Date().toISOString();
  const cleanSnoozeEntries = Object.entries(settings.snoozedUntilMap || {})
    .filter(([, until]) => typeof until === 'string' && until > nowIso)
    .slice(-100);
  const cleanSnoozedMap = Object.fromEntries(cleanSnoozeEntries);

  try {
    const snap = await getDoc(ref);
    const payload = {
      userId,
      browserEnabled: Boolean(settings.browserEnabled),
      leadDays: cleanLeadDays,
      alertOnPrepStart: Boolean(settings.alertOnPrepStart),
      alertOnLaunch: Boolean(settings.alertOnLaunch),
      alertOnEventDate: Boolean(settings.alertOnEventDate),
      alertOnApprovalNeeded: Boolean(settings.alertOnApprovalNeeded),
      alertOnOverdue: Boolean(settings.alertOnOverdue),
      readAlertIds: cleanReadIds,
      snoozedUntilMap: cleanSnoozedMap,
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      const { userId: _ignored, ...updateFields } = payload;
      await updateDoc(ref, updateFields);
    } else {
      await setDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToTeamCampaigns(onData: (campaigns: Campaign[]) => void): Unsubscribe {
  const path = 'campaigns';
  // Explicitly filter by visibility == 'team' to satisfy Pillar 8 Secure List Queries
  const q = query(collection(db, path), where('visibility', '==', 'team'));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: Campaign[] = snapshot.docs.map((d) => {
        const raw = d.data();
        const eventDate = String(raw.eventDate || '');
        const launchDate = String(raw.launchDate || '');
        const { month, year } = deriveMonthYearFromDate(
          eventDate,
          Number(raw.month) || 1,
          Number(raw.year) || 2027,
          launchDate
        );
        return {
          id: d.id,
          workspaceId: 'landmark-creek',
          visibility: raw.visibility === 'private' ? 'private' : 'team',
          month,
          year,
          department: normalizeOptionalDepartment(raw.department),
          eventType: String(raw.eventType || ''),
          title: String(raw.title || ''),
          goal: String(raw.goal || ''),
          contentFormats: String(raw.contentFormats || ''),
          attachments: normalizeCampaignAttachments(raw.attachments),
          audience: String(raw.audience || ''),
          target: normalizeTarget(raw.target),
          channels: normalizeChannels(raw.channels),
          owner: String(raw.owner || ''),
          prepStartDate: getReadinessDeadlineIso(launchDate),
          launchDate,
          campaignEndDate: String(raw.campaignEndDate || ''),
          eventDate,
          eventEndDate: String(raw.eventEndDate || ''),
          recurringYearly: Boolean(raw.recurringYearly),
          recurringSeriesId: String(raw.recurringSeriesId || ''),
          budget: String(raw.budget || ''),
          completed: Boolean(raw.completed),
          approved: Boolean(raw.approved),
          status: CAMPAIGN_STATUSES.includes(raw.status) ? raw.status : 'Планира се',
          results: String(raw.results || ''),
          notes: String(raw.notes || ''),
          createdBy: String(raw.createdBy || ''),
          createdAt: raw.createdAt || null,
          updatedAt: raw.updatedAt || null,
        };
      });

      items.sort(compareCampaignsChronologically);

      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createCampaign(input: CampaignInput, userId: string): Promise<string> {
  const id = makeSafeId('lc');
  const path = `campaigns/${id}`;
  const clean = sanitizeCampaignPayload(input);
  try {
    await setDoc(doc(db, 'campaigns', id), {
      workspaceId: 'landmark-creek',
      ...clean,
      createdBy: userId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCampaign(campaignId: string, input: CampaignInput): Promise<void> {
  const path = `campaigns/${campaignId}`;
  const clean = sanitizeCampaignPayload(input);
  try {
    await updateDoc(doc(db, 'campaigns', campaignId), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCampaignStatus(
  campaignId: string,
  status: CampaignStatus
): Promise<void> {
  const path = `campaigns/${campaignId}`;
  if (!CAMPAIGN_STATUSES.includes(status)) return;
  try {
    await updateDoc(doc(db, 'campaigns', campaignId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function getCampaignVisualization(
  campaignId: string
): Promise<CampaignVisualization | null> {
  const path = `campaigns/${campaignId}/visualizations/facebook`;
  try {
    const snap = await getDoc(doc(db, 'campaigns', campaignId, 'visualizations', 'facebook'));
    if (!snap.exists()) return null;
    const raw = snap.data();
    const clean = sanitizeCampaignVisualizationPayload(raw as Partial<CampaignVisualizationInput>);
    return {
      campaignId,
      ...clean,
      updatedBy: String(raw.updatedBy || ''),
      updatedAt: raw.updatedAt || null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCampaignVisualization(
  campaignId: string,
  input: CampaignVisualizationInput,
  userId: string
): Promise<CampaignVisualization> {
  const path = `campaigns/${campaignId}/visualizations/facebook`;
  const clean = sanitizeCampaignVisualizationPayload(input);
  const approxBytes = new TextEncoder().encode(JSON.stringify(clean)).length;
  if (approxBytes > 930_000) {
    throw new Error(
      'Визуализацията е твърде голяма за запис (намалете броя карти в карусела и опитайте отново).'
    );
  }

  const ref = doc(db, 'campaigns', campaignId, 'visualizations', 'facebook');
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        ...clean,
        updatedBy: userId,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        campaignId,
        ...clean,
        updatedBy: userId,
        updatedAt: serverTimestamp(),
      });
    }
    return {
      campaignId,
      ...clean,
      updatedBy: userId,
      updatedAt: null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCampaignVisualization(campaignId: string): Promise<void> {
  const path = `campaigns/${campaignId}/visualizations/facebook`;
  try {
    await deleteDoc(doc(db, 'campaigns', campaignId, 'visualizations', 'facebook'));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteCampaign(campaignId: string): Promise<void> {
  const path = `campaigns/${campaignId}`;
  try {
    // Clean up nested Facebook visualization before deleting parent campaign (Master Gate)
    const vizRef = doc(db, 'campaigns', campaignId, 'visualizations', 'facebook');
    const vizSnap = await getDoc(vizRef).catch(() => null);
    if (vizSnap && vizSnap.exists()) {
      await deleteDoc(vizRef).catch(() => undefined);
    }
    await deleteDoc(doc(db, 'campaigns', campaignId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function copyCampaignsToYear(
  sources: Campaign[],
  targetYear: number,
  userId: string
): Promise<number> {
  if (sources.length === 0) return 0;
  const CHUNK_SIZE = 35;
  let createdCount = 0;

  try {
    for (let i = 0; i < sources.length; i += CHUNK_SIZE) {
      const chunk = sources.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      chunk.forEach((source, idx) => {
        const id = `${makeSafeId('lc')}-${i + idx}`;
        const clean = buildCopiedCampaignForYear(source, targetYear);
        batch.set(doc(db, 'campaigns', id), {
          workspaceId: 'landmark-creek',
          ...clean,
          createdBy: userId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      createdCount += chunk.length;
    }
    return createdCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'campaigns (copy to year)');
  }
}

export async function deleteAllCampaigns(campaigns: Campaign[]): Promise<number> {
  if (campaigns.length === 0) return 0;
  const CHUNK_SIZE = 400;
  let deletedCount = 0;

  try {
    for (let i = 0; i < campaigns.length; i += CHUNK_SIZE) {
      const chunk = campaigns.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const item of chunk) {
        batch.delete(doc(db, 'campaigns', item.id));
      }
      await batch.commit();
      deletedCount += chunk.length;
    }
    return deletedCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'campaigns (batch clear)');
  }
}

export async function importPdfCalendar2027(
  userId: string,
  existingCampaigns: Campaign[]
): Promise<number> {
  const existingIds = new Set(existingCampaigns.map((c) => c.id));
  const toInsert = PDF_IMPORTED_CAMPAIGNS_2027.filter((item) => !existingIds.has(item.id));
  if (toInsert.length === 0) return 0;

  const CHUNK_SIZE = 35;
  let insertedCount = 0;

  try {
    for (let i = 0; i < toInsert.length; i += CHUNK_SIZE) {
      const chunk = toInsert.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const item of chunk) {
        const { id, ...rest } = item;
        const clean = sanitizeCampaignPayload(rest);
        batch.set(doc(db, 'campaigns', id), {
          workspaceId: 'landmark-creek',
          ...clean,
          createdBy: userId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      insertedCount += chunk.length;
    }
    return insertedCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'campaigns (pdf 2027 import)');
  }
}

export async function seedInitialCampaigns(
  userId: string,
  existingCampaigns: Campaign[]
): Promise<number> {
  const existingMap = new Map(existingCampaigns.map((c) => [c.id, c]));
  const toInsert = INITIAL_LANDMARK_CAMPAIGNS.filter((item) => !existingMap.has(item.id));
  const toBackfill = INITIAL_LANDMARK_CAMPAIGNS.filter((item) => {
    const existing = existingMap.get(item.id);
    if (!existing) return false;
    return !existing.campaignEndDate && !existing.eventEndDate && !existing.recurringYearly;
  });

  if (toInsert.length === 0 && toBackfill.length === 0) return 0;

  const CHUNK_SIZE = 35;
  let updatedCount = 0;

  try {
    for (let i = 0; i < toInsert.length; i += CHUNK_SIZE) {
      const chunk = toInsert.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const item of chunk) {
        const { id, ...rest } = item;
        const clean = sanitizeCampaignPayload(rest);
        batch.set(doc(db, 'campaigns', id), {
          workspaceId: 'landmark-creek',
          ...clean,
          createdBy: userId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      updatedCount += chunk.length;
    }

    for (let i = 0; i < toBackfill.length; i += CHUNK_SIZE) {
      const chunk = toBackfill.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const item of chunk) {
        batch.update(doc(db, 'campaigns', item.id), {
          campaignEndDate: item.campaignEndDate,
          eventEndDate: item.eventEndDate,
          recurringYearly: item.recurringYearly,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      updatedCount += chunk.length;
    }

    return updatedCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'campaigns (batch seed)');
  }
}

export function exportCampaignsToCsv(campaigns: Campaign[], filename = 'landmark-creek-campaigns.csv'): void {
  const headers = [
    'Месец',
    'Година',
    'Отдел',
    'Тип събитие',
    'Кампания / Празник / Събитие',
    'Цел',
    'Съдържание и формати',
    'Целева аудитория',
    'Обект',
    'Канали',
    'Отговорник',
    'Начало подготовка',
    'Начало на кампанията',
    'Край на кампанията',
    'Начало на събитието',
    'Край на събитието',
    'Повтаря се ежегодно',
    'Статус',
    'Резултати / Отчети',
    'Бележки',
    'Бюджет',
    'Изпълнено',
    'Одобрено',
  ];

  const escapeCsv = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n\r;]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = campaigns.map((c) => {
    const monthName = MONTHS_BG.find((m) => m.number === c.month)?.name || String(c.month);
    return [
      monthName,
      c.year,
      c.department,
      c.eventType,
      c.title,
      c.goal,
      c.contentFormats,
      c.audience,
      c.target || '',
      c.channels.join(' / '),
      c.owner,
      c.prepStartDate ? formatBgDate(c.prepStartDate) : '',
      c.launchDate ? formatBgDate(c.launchDate) : '',
      c.campaignEndDate ? formatBgDate(c.campaignEndDate) : '',
      c.eventDate ? formatBgDate(c.eventDate) : '',
      c.eventEndDate ? formatBgDate(c.eventEndDate) : '',
      c.recurringYearly ? 'Да' : 'Не',
      c.status,
      c.results,
      c.notes,
      c.budget || '',
      c.completed ? 'Да' : 'Не',
      c.approved ? 'Да' : 'Не',
    ]
      .map(escapeCsv)
      .join(',');
  });

  // UTF-8 BOM ensures flawless Cyrillic display when opened in Microsoft Excel
  const csvContent = `\uFEFF${headers.map(escapeCsv).join(',')}\n${rows.join('\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function parseCsvCampaigns(csvText: string): CampaignInput[] {
  const cleanText = csvText.replace(/^\uFEFF/, '').trim();
  if (!cleanText) return [];

  const lines: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < cleanText.length; i++) {
    const ch = cleanText[i];
    const next = cleanText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',' || ch === ';') {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && next === '\n') i++;
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        lines.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }
  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell.length > 0)) lines.push(currentRow);
  }

  if (lines.length < 2) return [];

  const parseFlexDate = (raw: string): string => {
    const s = (raw || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const dotMatch = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
    if (dotMatch) {
      const [, d, m, y] = dotMatch;
      return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
    return '';
  };

  const monthByName = new Map(MONTHS_BG.map((m) => [m.name.toLowerCase(), m.number]));
  const parsed: CampaignInput[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i];
    if (cols.length < 5) continue;
    const title = cols[4] || cols[3];
    if (!title) continue;

    const rawMonth = (cols[0] || '').toLowerCase();
    const monthNum = monthByName.get(rawMonth) || Number(rawMonth) || 1;
    const yearNum = Number(cols[1]) || 2027;
    const isTargetCsv = cols.length >= 20;
    const isExtendedCsv = cols.length >= 17;
    const offset = isTargetCsv ? 1 : 0;
    const rawStatus = (isExtendedCsv ? cols[16 + offset] : cols[13]) as CampaignStatus;
    const status: CampaignStatus = CAMPAIGN_STATUSES.includes(rawStatus) ? rawStatus : 'Планира се';
    const recurringRaw = isExtendedCsv ? (cols[15 + offset] || '').toLowerCase() : '';
    const recurringYearly = recurringRaw === 'да' || recurringRaw === 'true' || recurringRaw === '1';

    parsed.push(
      sanitizeCampaignPayload({
        visibility: 'team',
        month: monthNum,
        year: yearNum,
        department: normalizeOptionalDepartment(cols[2]),
        eventType: cols[3] || '',
        title,
        goal: cols[5] || '',
        contentFormats: cols[6] || '',
        audience: cols[7] || '',
        target: isTargetCsv ? normalizeTarget(cols[8]) : '',
        channels: (cols[8 + offset] || '')
          .split(/[\/|,]/)
          .map((c) => c.trim())
          .filter(Boolean),
        owner: cols[9 + offset] || '',
        prepStartDate: parseFlexDate(cols[10 + offset] || ''),
        launchDate: parseFlexDate(cols[11 + offset] || ''),
        campaignEndDate: isExtendedCsv ? parseFlexDate(cols[12 + offset] || '') : '',
        eventDate: parseFlexDate((isExtendedCsv ? cols[13 + offset] : cols[12]) || ''),
        eventEndDate: isExtendedCsv ? parseFlexDate(cols[14 + offset] || '') : '',
        recurringYearly,
        budget: cols[20] || '',
        completed: ['да', 'true', '1'].includes((cols[21] || '').toLowerCase()),
        approved: ['да', 'true', '1'].includes((cols[22] || '').toLowerCase()),
        status,
        results: (isExtendedCsv ? cols[17 + offset] : cols[14]) || '',
        notes: (isExtendedCsv ? cols[18 + offset] : cols[15]) || '',
      })
    );
  }

  return parsed;
}
