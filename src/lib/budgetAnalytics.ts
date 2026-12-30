import {
  CAMPAIGN_AUDIENCES,
  CAMPAIGN_TARGETS,
  expandIsoDateRange,
  normalizeAudience,
  normalizeTarget,
  type Campaign,
} from '../types/campaign';

export interface DailyCampaignSpend {
  campaignId: string;
  title: string;
  totalBudget: number;
  adDays: number;
  dailyCost: number;
  sourceCampaign: Campaign;
}

export interface DayBudgetSummary {
  iso: string;
  totalSpend: number;
  cap: number;
  remaining: number;
  ratio: number;
  status: 'empty' | 'within' | 'over';
  items: DailyCampaignSpend[];
}

export interface PeriodBudgetSummary {
  daysCount: number;
  plannedBudget: number;
  allocatedSpend: number;
  remainingBudget: number;
  utilizationRatio: number;
  emptyDays: number;
  withinDays: number;
  overDays: number;
  overAmountTotal: number;
}

export interface BudgetBreakdownItem {
  key: string;
  label: string;
  amount: number;
  percentage: number;
  campaignsCount: number;
  isUnassigned?: boolean;
}

export interface PeriodBudgetBreakdown {
  totalSpend: number;
  byTarget: BudgetBreakdownItem[];
  byAudience: BudgetBreakdownItem[];
}

const EPSILON = 0.005;

export function parseBudgetAmountEur(rawBudget?: string): number {
  const trimmed = (rawBudget || '').trim();
  if (!trimmed) return 0;
  const numericCandidate = trimmed
    .replace(/(€|eur|лв\.?|bgn|usd|\$)/gi, '')
    .replace(/\s+/g, '')
    .replace(',', '.');
  if (/^-?\d+(\.\d+)?$/.test(numericCandidate)) {
    const val = Number(numericCandidate);
    if (Number.isFinite(val) && val > 0) return val;
  }
  return 0;
}

export function formatEurFull(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const sign = safe < -EPSILON ? '-' : '';
  const abs = Math.abs(safe);
  const [intPart, decPart] = abs.toFixed(2).split('.');
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${sign}${grouped}.${decPart} €`;
}

export function formatEurCompact(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const sign = safe < -EPSILON ? '-' : '';
  const abs = Math.abs(safe);
  const rounded = Math.round(abs * 100) / 100;
  if (Math.abs(rounded - Math.round(rounded)) < 0.005) {
    const intStr = String(Math.round(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return `${sign}${intStr} €`;
  }
  const [intPart, decPart] = rounded.toFixed(2).split('.');
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${sign}${grouped}.${decPart} €`;
}

export function getMonthIsoDates(year: number, month: number): string[] {
  const daysInMonth = new Date(year, month, 0).getDate();
  const mm = String(month).padStart(2, '0');
  const result: string[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    result.push(`${year}-${mm}-${String(d).padStart(2, '0')}`);
  }
  return result;
}

export function getYearIsoDates(year: number): string[] {
  const result: string[] = [];
  for (let m = 1; m <= 12; m++) {
    result.push(...getMonthIsoDates(year, m));
  }
  return result;
}

export function buildDailyBudgetMap(
  campaigns: Campaign[],
  years: number[],
  dailyCap: number
): Map<string, DayBudgetSummary> {
  const safeCap = Number.isFinite(dailyCap) && dailyCap >= 0 ? dailyCap : 0;
  const uniqueYears = Array.from(new Set(years));
  const itemsByDate = new Map<string, DailyCampaignSpend[]>();
  const seenPerDay = new Set<string>();

  const registerCampaign = (display: Campaign) => {
    const totalBudget = parseBudgetAmountEur(display.budget);
    if (totalBudget <= 0 || !display.launchDate) return;

    const adDates = expandIsoDateRange(display.launchDate, display.campaignEndDate, 366);
    if (adDates.length === 0) return;

    const dailyCost = totalBudget / adDates.length;
    for (const iso of adDates) {
      const dedupeKey = `${iso}__${display.id}__${display.year}`;
      if (seenPerDay.has(dedupeKey)) continue;
      seenPerDay.add(dedupeKey);

      const list = itemsByDate.get(iso) || [];
      list.push({
        campaignId: `${display.id}__${display.year}`,
        title: display.title,
        totalBudget,
        adDays: adDates.length,
        dailyCost,
        sourceCampaign: display,
      });
      itemsByDate.set(iso, list);
    }
  };

  const yearSet = new Set(uniqueYears);
  for (const c of campaigns) {
    const launchYr = c.launchDate ? Number(c.launchDate.slice(0, 4)) : NaN;
    const endYr = c.campaignEndDate ? Number(c.campaignEndDate.slice(0, 4)) : NaN;
    if (yearSet.has(c.year) || yearSet.has(launchYr) || yearSet.has(endYr)) {
      registerCampaign(c);
    }
  }

  const summaryMap = new Map<string, DayBudgetSummary>();
  for (const [iso, items] of itemsByDate.entries()) {
    const totalSpend = items.reduce((acc, it) => acc + it.dailyCost, 0);
    const remaining = safeCap - totalSpend;
    const ratio = safeCap > 0 ? totalSpend / safeCap : totalSpend > EPSILON ? 2 : 0;
    const status: DayBudgetSummary['status'] =
      totalSpend <= EPSILON ? 'empty' : totalSpend > safeCap + EPSILON ? 'over' : 'within';

    summaryMap.set(iso, {
      iso,
      totalSpend,
      cap: safeCap,
      remaining,
      ratio,
      status,
      items: items.sort((a, b) => b.dailyCost - a.dailyCost),
    });
  }

  return summaryMap;
}

export function getDayBudgetOrEmpty(
  iso: string,
  dailyMap: Map<string, DayBudgetSummary>,
  dailyCap: number
): DayBudgetSummary {
  const existing = dailyMap.get(iso);
  if (existing) return existing;
  const safeCap = Number.isFinite(dailyCap) && dailyCap >= 0 ? dailyCap : 0;
  return {
    iso,
    totalSpend: 0,
    cap: safeCap,
    remaining: safeCap,
    ratio: 0,
    status: 'empty',
    items: [],
  };
}

export function summarizePeriodBudget(
  isoDates: string[],
  dailyMap: Map<string, DayBudgetSummary>,
  dailyCap: number
): PeriodBudgetSummary {
  const safeCap = Number.isFinite(dailyCap) && dailyCap >= 0 ? dailyCap : 0;
  const daysCount = isoDates.length;
  const plannedBudget = daysCount * safeCap;

  let allocatedSpend = 0;
  let emptyDays = 0;
  let withinDays = 0;
  let overDays = 0;
  let overAmountTotal = 0;

  for (const iso of isoDates) {
    const day = dailyMap.get(iso);
    if (!day || day.totalSpend <= EPSILON) {
      emptyDays++;
      continue;
    }
    allocatedSpend += day.totalSpend;
    if (day.totalSpend > safeCap + EPSILON) {
      overDays++;
      overAmountTotal += day.totalSpend - safeCap;
    } else {
      withinDays++;
    }
  }

  const remainingBudget = plannedBudget - allocatedSpend;
  const utilizationRatio = plannedBudget > 0 ? allocatedSpend / plannedBudget : 0;

  return {
    daysCount,
    plannedBudget,
    allocatedSpend,
    remainingBudget,
    utilizationRatio,
    emptyDays,
    withinDays,
    overDays,
    overAmountTotal,
  };
}

export function formatSharePercent(pct: number): string {
  if (!Number.isFinite(pct) || pct <= 0) return '0%';
  if (pct < 0.1) return '<0.1%';
  const rounded = Math.round(pct * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(1)}%`;
}

export function computePeriodBudgetBreakdown(
  isoDates: string[],
  dailyMap: Map<string, DayBudgetSummary>
): PeriodBudgetBreakdown {
  const targetAmounts = new Map<string, number>();
  const targetCampaigns = new Map<string, Set<string>>();
  for (const t of CAMPAIGN_TARGETS) {
    targetAmounts.set(t, 0);
    targetCampaigns.set(t, new Set());
  }
  const unassignedTargetKey = '__unassigned_target__';
  targetAmounts.set(unassignedTargetKey, 0);
  targetCampaigns.set(unassignedTargetKey, new Set());

  const audienceAmounts = new Map<string, number>();
  const audienceCampaigns = new Map<string, Set<string>>();
  for (const a of CAMPAIGN_AUDIENCES) {
    audienceAmounts.set(a, 0);
    audienceCampaigns.set(a, new Set());
  }
  const unassignedAudienceKey = '__unassigned_audience__';
  audienceAmounts.set(unassignedAudienceKey, 0);
  audienceCampaigns.set(unassignedAudienceKey, new Set());

  let totalSpend = 0;

  for (const iso of isoDates) {
    const day = dailyMap.get(iso);
    if (!day || day.items.length === 0) continue;

    for (const item of day.items) {
      if (item.dailyCost <= EPSILON) continue;
      totalSpend += item.dailyCost;

      const normalizedTarget = normalizeTarget(item.sourceCampaign.target);
      const tKey = normalizedTarget || unassignedTargetKey;
      targetAmounts.set(tKey, (targetAmounts.get(tKey) || 0) + item.dailyCost);
      targetCampaigns.get(tKey)!.add(item.campaignId);

      const normalizedAudience = normalizeAudience(item.sourceCampaign.audience);
      const aKey = normalizedAudience || unassignedAudienceKey;
      audienceAmounts.set(aKey, (audienceAmounts.get(aKey) || 0) + item.dailyCost);
      audienceCampaigns.get(aKey)!.add(item.campaignId);
    }
  }

  const toPercentage = (amount: number) =>
    totalSpend > EPSILON ? (amount / totalSpend) * 100 : 0;

  const byTarget: BudgetBreakdownItem[] = CAMPAIGN_TARGETS.map((t) => {
    const amount = targetAmounts.get(t) || 0;
    return {
      key: t,
      label: t,
      amount,
      percentage: toPercentage(amount),
      campaignsCount: targetCampaigns.get(t)?.size || 0,
    };
  });

  const unassignedTargetAmount = targetAmounts.get(unassignedTargetKey) || 0;
  if (unassignedTargetAmount > EPSILON) {
    byTarget.push({
      key: unassignedTargetKey,
      label: 'Непосочен обект',
      amount: unassignedTargetAmount,
      percentage: toPercentage(unassignedTargetAmount),
      campaignsCount: targetCampaigns.get(unassignedTargetKey)?.size || 0,
      isUnassigned: true,
    });
  }

  const byAudience: BudgetBreakdownItem[] = CAMPAIGN_AUDIENCES.map((a) => {
    const amount = audienceAmounts.get(a) || 0;
    return {
      key: a,
      label: a,
      amount,
      percentage: toPercentage(amount),
      campaignsCount: audienceCampaigns.get(a)?.size || 0,
    };
  });

  const unassignedAudienceAmount = audienceAmounts.get(unassignedAudienceKey) || 0;
  if (unassignedAudienceAmount > EPSILON) {
    byAudience.push({
      key: unassignedAudienceKey,
      label: 'Непосочена аудитория',
      amount: unassignedAudienceAmount,
      percentage: toPercentage(unassignedAudienceAmount),
      campaignsCount: audienceCampaigns.get(unassignedAudienceKey)?.size || 0,
      isUnassigned: true,
    });
  }

  return {
    totalSpend,
    byTarget,
    byAudience,
  };
}

