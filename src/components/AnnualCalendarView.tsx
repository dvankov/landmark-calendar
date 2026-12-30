import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Plus, RotateCcw, X } from 'lucide-react';
import {
  CAMPAIGN_TARGETS,
  MONTHS_BG,
  formatBgDate,
  getTodayIso,
  normalizeOwnerName,
  normalizeTarget,
  ownerComparisonKey,
  type Campaign,
} from '../types/campaign';
import { formatEurFull, parseBudgetAmountEur } from '../lib/budgetAnalytics';

interface AnnualCalendarViewProps {
  campaigns: Campaign[];
  displayYear: number;
  onSelectCampaign: (campaign: Campaign) => void;
  onCreateOnDate: (isoDate: string) => void;
}

const TOTAL_COLS = 37;
const WEEKDAYS_SHORT_BG = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'];
const HEADER_WEEKDAYS = Array.from(
  { length: TOTAL_COLS },
  (_, idx) => WEEKDAYS_SHORT_BG[idx % 7]
);

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

interface TargetVisualStyle {
  label: string;
  barClass: string;
  barHoverRing: string;
  swatchClass: string;
}

const TARGET_STYLES: Record<string, TargetVisualStyle> = {
  Комплекс: {
    label: 'Комплекс',
    barClass: 'bg-[#DBEAFE] border-[#93C5FD] text-[#1E3A8A] hover:bg-[#BFDBFE]',
    barHoverRing: 'ring-2 ring-[#3B82F6]/70 bg-[#BFDBFE]',
    swatchClass: 'bg-[#DBEAFE] border-[#93C5FD]',
  },
  Хотел: {
    label: 'Хотел',
    barClass: 'bg-[#FEF3C7] border-[#E8C56E] text-[#784A0C] hover:bg-[#FDE68A]',
    barHoverRing: 'ring-2 ring-[#B8924A]/70 bg-[#FDE68A]',
    swatchClass: 'bg-[#FEF3C7] border-[#E8C56E]',
  },
  Ресторант: {
    label: 'Ресторант',
    barClass: 'bg-[#DCFCE7] border-[#86EFAC] text-[#14532D] hover:bg-[#BBF7D0]',
    barHoverRing: 'ring-2 ring-[#22C55E]/70 bg-[#BBF7D0]',
    swatchClass: 'bg-[#DCFCE7] border-[#86EFAC]',
  },
  Уелнес: {
    label: 'Уелнес',
    barClass: 'bg-[#EDE9FE] border-[#C4B5FD] text-[#4C1D95] hover:bg-[#DDD6FE]',
    barHoverRing: 'ring-2 ring-[#8B5CF6]/70 bg-[#DDD6FE]',
    swatchClass: 'bg-[#EDE9FE] border-[#C4B5FD]',
  },
  __other__: {
    label: 'Други',
    barClass: 'bg-[#E7E5E4] border-[#C7C2BA] text-[#292524] hover:bg-[#D6D3D1]',
    barHoverRing: 'ring-2 ring-[#78716C]/70 bg-[#D6D3D1]',
    swatchClass: 'bg-[#E7E5E4] border-[#C7C2BA]',
  },
};

interface ResolvedCampaignSpan {
  campaign: Campaign;
  startIso: string;
  endIso: string;
  totalDays: number;
  targetKey: string;
  hasBudget: boolean;
}

interface MonthSegment {
  span: ResolvedCampaignSpan;
  startDay: number; // 1..daysInMonth
  endDay: number; // 1..daysInMonth
  colStart: number; // 0..36
  colEnd: number; // 0..36
  lane: number;
  continuesFromPrev: boolean;
  continuesToNext: boolean;
}

interface MonthRowModel {
  month: number; // 1..12
  shortName: string;
  fullName: string;
  firstDayOffset: number; // 0=Mon..6=Sun
  daysInMonth: number;
  segments: MonthSegment[];
  noBudgetByDay: Record<number, ResolvedCampaignSpan[]>;
  totalMonthCampaigns: number;
  laneCount: number;
}

function isValidIso(iso: string | undefined): iso is string {
  return Boolean(iso && ISO_DATE_RE.test(iso));
}

function daysBetweenInclusive(startIso: string, endIso: string): number {
  const [sy, sm, sd] = startIso.split('-').map(Number);
  const [ey, em, ed] = endIso.split('-').map(Number);
  const diff = Math.floor((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86_400_000);
  return Math.max(1, diff + 1);
}

function resolveCampaignSpan(campaign: Campaign): ResolvedCampaignSpan | null {
  let startIso = '';
  let endIso = '';

  if (isValidIso(campaign.launchDate)) {
    startIso = campaign.launchDate;
    if (isValidIso(campaign.campaignEndDate) && campaign.campaignEndDate >= startIso) {
      endIso = campaign.campaignEndDate;
    } else if (isValidIso(campaign.eventDate) && campaign.eventDate >= startIso) {
      endIso = campaign.eventDate;
    } else {
      endIso = startIso;
    }
  } else if (isValidIso(campaign.eventDate)) {
    startIso = campaign.eventDate;
    if (isValidIso(campaign.eventEndDate) && campaign.eventEndDate >= startIso) {
      endIso = campaign.eventEndDate;
    } else {
      endIso = startIso;
    }
  } else if (isValidIso(campaign.prepStartDate)) {
    startIso = campaign.prepStartDate;
    endIso = campaign.prepStartDate;
  } else {
    return null;
  }

  const normalizedTarget = normalizeTarget(campaign.target);
  return {
    campaign,
    startIso,
    endIso,
    totalDays: daysBetweenInclusive(startIso, endIso),
    targetKey: normalizedTarget || '__other__',
    hasBudget: parseBudgetAmountEur(campaign.budget) > 0,
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function AnnualCalendarView({
  campaigns,
  displayYear,
  onSelectCampaign,
  onCreateOnDate,
}: AnnualCalendarViewProps) {
  const [targetFilter, setTargetFilter] = useState<string>('all');
  const [ownerFilter, setOwnerFilter] = useState<string>('all');
  const [budgetFilter, setBudgetFilter] = useState<'all' | 'with-budget' | 'without-budget'>('all');
  const [hoveredCampaignId, setHoveredCampaignId] = useState<string | null>(null);
  const [dayPopover, setDayPopover] = useState<{
    iso: string;
    spans: ResolvedCampaignSpan[];
    top: number;
    left: number;
    placeAbove: boolean;
  } | null>(null);

  useEffect(() => {
    if (!dayPopover) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest('[data-day-popover="true"]')) {
        setDayPopover(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDayPopover(null);
    };
    const handleClose = () => setDayPopover(null);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleClose);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleClose);
    };
  }, [dayPopover]);

  const todayIso = getTodayIso();
  const yearStartIso = `${displayYear}-01-01`;
  const yearEndIso = `${displayYear}-12-31`;

  // Campaigns overlapping displayYear (including cross-year spans) + unscheduled campaigns for displayYear
  const { allOverlappingSpans, unscheduledInYear } = useMemo(() => {
    const overlapping: ResolvedCampaignSpan[] = [];
    const unscheduled: Campaign[] = [];

    for (const c of campaigns) {
      const span = resolveCampaignSpan(c);
      if (!span) {
        if (c.year === displayYear) {
          unscheduled.push(c);
        }
        continue;
      }
      if (span.endIso >= yearStartIso && span.startIso <= yearEndIso) {
        overlapping.push(span);
      }
    }

    return { allOverlappingSpans: overlapping, unscheduledInYear: unscheduled };
  }, [campaigns, displayYear, yearStartIso, yearEndIso]);

  const ownerOptions = useMemo(() => {
    const byKey = new Map<string, string>();
    for (const sp of allOverlappingSpans) {
      const normalized = normalizeOwnerName(sp.campaign.owner);
      if (normalized) {
        const key = ownerComparisonKey(normalized);
        if (!byKey.has(key)) byKey.set(key, normalized);
      }
    }
    return Array.from(byKey.values()).sort((a, b) => a.localeCompare(b, 'bg'));
  }, [allOverlappingSpans]);

  const filteredSpans = useMemo(() => {
    const ownerFilterKey = ownerFilter !== 'all' ? ownerComparisonKey(ownerFilter) : '';
    return allOverlappingSpans.filter((sp) => {
      if (targetFilter !== 'all') {
        const t = normalizeTarget(sp.campaign.target);
        if (targetFilter === '__other__') {
          if (t) return false;
        } else if (t !== targetFilter) {
          return false;
        }
      }
      if (ownerFilterKey) {
        if (ownerComparisonKey(sp.campaign.owner) !== ownerFilterKey) return false;
      }
      if (budgetFilter !== 'all') {
        const hasBudget = parseBudgetAmountEur(sp.campaign.budget) > 0;
        if (budgetFilter === 'with-budget' && !hasBudget) return false;
        if (budgetFilter === 'without-budget' && hasBudget) return false;
      }
      return true;
    });
  }, [allOverlappingSpans, targetFilter, ownerFilter, budgetFilter]);

  const hasActiveFilters =
    targetFilter !== 'all' || ownerFilter !== 'all' || budgetFilter !== 'all';

  const { paidCount, freeCount } = useMemo(() => {
    let paid = 0;
    for (const sp of filteredSpans) {
      if (sp.hasBudget) paid++;
    }
    return { paidCount: paid, freeCount: filteredSpans.length - paid };
  }, [filteredSpans]);

  // Build 12 month rows: paid campaigns render as horizontal swimlane bars;
  // no-budget campaigns highlight their active day numbers in yellow so rows stay compact.
  const monthRows = useMemo<MonthRowModel[]>(() => {
    return MONTHS_BG.map((meta) => {
      const m = meta.number;
      const firstDayOffset = (new Date(displayYear, m - 1, 1).getDay() + 6) % 7; // 0=Mon..6=Sun
      const daysInMonth = new Date(displayYear, m, 0).getDate();
      const monthStartIso = `${displayYear}-${pad2(m)}-01`;
      const monthEndIso = `${displayYear}-${pad2(m)}-${pad2(daysInMonth)}`;

      const rawSegments: Omit<MonthSegment, 'lane'>[] = [];
      const noBudgetByDay: Record<number, ResolvedCampaignSpan[]> = {};
      const monthCampaignIds = new Set<string>();

      for (const sp of filteredSpans) {
        if (sp.endIso < monthStartIso || sp.startIso > monthEndIso) continue;
        monthCampaignIds.add(sp.campaign.id);
        const continuesFromPrev = sp.startIso < monthStartIso;
        const continuesToNext = sp.endIso > monthEndIso;
        const startDay = continuesFromPrev ? 1 : Number(sp.startIso.slice(8, 10));
        const endDay = continuesToNext ? daysInMonth : Number(sp.endIso.slice(8, 10));

        if (!sp.hasBudget) {
          for (let d = startDay; d <= endDay; d++) {
            if (!noBudgetByDay[d]) noBudgetByDay[d] = [];
            noBudgetByDay[d].push(sp);
          }
          continue;
        }

        rawSegments.push({
          span: sp,
          startDay,
          endDay,
          colStart: firstDayOffset + (startDay - 1),
          colEnd: firstDayOffset + (endDay - 1),
          continuesFromPrev,
          continuesToNext,
        });
      }

      for (const daySpans of Object.values(noBudgetByDay)) {
        daySpans.sort((a, b) => a.campaign.title.localeCompare(b.campaign.title, 'bg'));
      }

      // Sort by earliest start day, then longest span in month (and overall), then alphabetical
      rawSegments.sort((a, b) => {
        if (a.startDay !== b.startDay) return a.startDay - b.startDay;
        const lenA = a.endDay - a.startDay;
        const lenB = b.endDay - b.startDay;
        if (lenA !== lenB) return lenB - lenA;
        if (a.span.totalDays !== b.span.totalDays) return b.span.totalDays - a.span.totalDays;
        return a.span.campaign.title.localeCompare(b.span.campaign.title, 'bg');
      });

      // Greedy interval lane packing so no two bars overlap horizontally
      const laneEndDays: number[] = [];
      const segments: MonthSegment[] = rawSegments.map((seg) => {
        let assignedLane = -1;
        for (let i = 0; i < laneEndDays.length; i++) {
          if (laneEndDays[i] < seg.startDay) {
            assignedLane = i;
            laneEndDays[i] = seg.endDay;
            break;
          }
        }
        if (assignedLane === -1) {
          assignedLane = laneEndDays.length;
          laneEndDays.push(seg.endDay);
        }
        return { ...seg, lane: assignedLane };
      });

      return {
        month: m,
        shortName: meta.short,
        fullName: meta.name,
        firstDayOffset,
        daysInMonth,
        segments,
        noBudgetByDay,
        totalMonthCampaigns: monthCampaignIds.size,
        laneCount: laneEndDays.length,
      };
    });
  }, [displayYear, filteredSpans]);

  const LANE_HEIGHT = 20;
  const LANE_GAP = 4;
  const DAY_HEADER_OFFSET = 26;
  const MIN_ROW_HEIGHT = 54;

  return (
    <div className="space-y-5">
      {/* Header + Toolbar */}
      <div className="bg-white border border-[#E5DFD3] rounded-xl p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#EFEAE0]">
          <div>
            <p className="text-xs font-medium text-[#8F6D2E] mb-1">
              Рекламна програма Landmark Creek Hotel
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#132238]">
              Годишен календар {displayYear}
            </h2>
            <p className="text-xs text-[#5A6577] mt-1">
              Визуален график на планираните и активните кампании по месеци и дни
            </p>
          </div>
          <p className="text-sm text-[#5A6577] shrink-0">
            Общо{' '}
            <span className="font-mono tabular-nums font-semibold text-[#132238]">
              {filteredSpans.length}
            </span>{' '}
            {filteredSpans.length === 1 ? 'кампания' : 'кампании'}
            {hasActiveFilters ? ` от ${allOverlappingSpans.length}` : ''}{' '}
            <span className="text-xs text-[#7A8494]">
              (
              <span className="font-mono tabular-nums font-medium text-[#132238]">
                {paidCount}
              </span>{' '}
              {paidCount === 1 ? 'платена' : 'платени'},{' '}
              <span className="font-mono tabular-nums font-medium text-[#132238]">
                {freeCount}
              </span>{' '}
              {freeCount === 1 ? 'безплатна' : 'безплатни'})
            </span>
          </p>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={targetFilter}
            onChange={(e) => setTargetFilter(e.target.value)}
            aria-label="Филтър по обект"
            className="text-xs font-medium bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-2.5 py-2 text-[#132238] focus:outline-none focus:border-[#B8924A] cursor-pointer"
          >
            <option value="all">Обекти</option>
            {CAMPAIGN_TARGETS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
            <option value="__other__">Без обект</option>
          </select>

          <select
            value={ownerFilter}
            onChange={(e) => setOwnerFilter(e.target.value)}
            aria-label="Филтър по отговорник"
            className="text-xs font-medium bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-2.5 py-2 text-[#132238] focus:outline-none focus:border-[#B8924A] cursor-pointer"
          >
            <option value="all">Отговорници</option>
            {ownerOptions.map((owner) => (
              <option key={owner} value={owner}>
                {owner}
              </option>
            ))}
          </select>

          <select
            value={budgetFilter}
            onChange={(e) =>
              setBudgetFilter(e.target.value as 'all' | 'with-budget' | 'without-budget')
            }
            aria-label="Филтър по бюджет"
            className="text-xs font-medium bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-2.5 py-2 text-[#132238] focus:outline-none focus:border-[#B8924A] cursor-pointer"
          >
            <option value="all">Бюджети</option>
            <option value="with-budget">С бюджет</option>
            <option value="without-budget">Без бюджет</option>
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setTargetFilter('all');
                setOwnerFilter('all');
                setBudgetFilter('all');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8F6D2E] hover:text-[#132238] px-2.5 py-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Изчисти
            </button>
          )}
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[#5A6577]">
          {(['Комплекс', 'Хотел', 'Ресторант', 'Уелнес', '__other__'] as const).map((key) => {
            const st = TARGET_STYLES[key];
            const active = targetFilter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setTargetFilter((prev) => (prev === key ? 'all' : key))}
                className={`inline-flex items-center gap-1.5 transition-opacity cursor-pointer ${
                  targetFilter !== 'all' && !active ? 'opacity-40 hover:opacity-80' : 'opacity-100'
                }`}
              >
                <span
                  className={`w-3 h-2.5 rounded-[3px] border shrink-0 ${st.swatchClass}`}
                  aria-hidden="true"
                />
                <span className={active ? 'font-semibold text-[#132238]' : ''}>{st.label}</span>
              </button>
            );
          })}

          <span className="h-3.5 w-px bg-[#DFD7C8]" aria-hidden="true" />

          <button
            type="button"
            onClick={() =>
              setBudgetFilter((prev) => (prev === 'without-budget' ? 'all' : 'without-budget'))
            }
            className={`inline-flex items-center gap-1.5 transition-opacity cursor-pointer ${
              budgetFilter === 'with-budget' ? 'opacity-40 hover:opacity-80' : 'opacity-100'
            }`}
          >
            <span
              className="inline-flex items-center justify-center px-1 py-0.5 rounded-[3px] bg-[#FEF08A] border border-[#EAB308]/80 font-mono tabular-nums text-[9.5px] font-bold leading-none text-[#713F12] shrink-0"
              aria-hidden="true"
            >
              08
            </span>
            <span className={budgetFilter === 'without-budget' ? 'font-semibold text-[#132238]' : ''}>
              Без бюджет
            </span>
          </button>
        </div>
      </div>

      {/* Linear 37-Column Weekday-Aligned Annual Calendar Grid */}
      <div className="bg-white border border-[#D7CFC0] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <div className="min-w-[820px] w-full">
            {/* Top Weekday Header */}
            <div className="flex border-b border-[#CFC6B4] bg-[#FAF8F4]">
              <div className="sticky left-0 z-20 w-[44px] shrink-0 bg-[#FAF8F4] border-r border-[#CFC6B4]" />
              <div
                className="flex-1 grid"
                style={{ gridTemplateColumns: `repeat(${TOTAL_COLS}, minmax(0, 1fr))` }}
              >
                {HEADER_WEEKDAYS.map((dayLabel, colIdx) => {
                  const isWeekend = colIdx % 7 === 5 || colIdx % 7 === 6;
                  return (
                    <div
                      key={`top-${colIdx}`}
                      className={`py-2 text-center text-[10px] font-semibold border-r border-[#E2DACB] last:border-r-0 select-none ${
                        isWeekend ? 'bg-[#EFECE4]/80 text-[#7A8494]' : 'text-[#5A6577]'
                      }`}
                    >
                      {dayLabel}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 12 Month Rows */}
            <div className="divide-y divide-[#CFC6B4]">
              {monthRows.map((row) => {
                const rowHeight = Math.max(
                  MIN_ROW_HEIGHT,
                  DAY_HEADER_OFFSET + row.laneCount * (LANE_HEIGHT + LANE_GAP) + 8
                );

                return (
                  <div key={row.month} className="flex" style={{ minHeight: `${rowHeight}px` }}>
                    {/* Sticky Month Label */}
                    <div
                      title={`${row.fullName} ${displayYear}`}
                      className="sticky left-0 z-20 w-[44px] shrink-0 bg-[#FAF8F4] border-r border-[#CFC6B4] flex flex-col items-center justify-center gap-0.5 select-none"
                    >
                      <span className="text-[11.5px] font-semibold text-[#132238]">
                        {row.shortName}
                      </span>
                      {row.totalMonthCampaigns > 0 && (
                        <span className="font-mono tabular-nums text-[10px] text-[#8E96A4]">
                          {row.totalMonthCampaigns}
                        </span>
                      )}
                    </div>

                    {/* 37-Column Day Grid + Overlaid Campaign Swimlane Bars */}
                    <div className="relative flex-1" style={{ height: `${rowHeight}px` }}>
                      {/* Background Day Columns */}
                      <div
                        className="absolute inset-0 grid"
                        style={{ gridTemplateColumns: `repeat(${TOTAL_COLS}, minmax(0, 1fr))` }}
                      >
                        {Array.from({ length: TOTAL_COLS }, (_, colIdx) => {
                          const dayNum = colIdx - row.firstDayOffset + 1;
                          const isValidDay = dayNum >= 1 && dayNum <= row.daysInMonth;
                          const isWeekend = colIdx % 7 === 5 || colIdx % 7 === 6;

                          if (!isValidDay) {
                            return (
                              <div
                                key={colIdx}
                                className={`border-r border-[#E2DACB] last:border-r-0 ${
                                  isWeekend ? 'bg-[#EFECE4]/70' : 'bg-[#F7F4EE]/75'
                                }`}
                              />
                            );
                          }

                          const iso = `${displayYear}-${pad2(row.month)}-${pad2(dayNum)}`;
                          const isToday = iso === todayIso;
                          const dayNoBudgetSpans = row.noBudgetByDay[dayNum] || [];
                          const hasNoBudget = dayNoBudgetSpans.length > 0;
                          const isPopoverOpenForDay = dayPopover?.iso === iso;

                          const noBudgetTooltip = hasNoBudget
                            ? dayNoBudgetSpans
                                .map((sp) => {
                                  const parts = [
                                    sp.campaign.title,
                                    sp.endIso !== sp.startIso
                                      ? `${formatBgDate(sp.startIso)} – ${formatBgDate(sp.endIso)}`
                                      : formatBgDate(sp.startIso),
                                    sp.campaign.target || '',
                                    sp.campaign.owner || '',
                                  ].filter(Boolean);
                                  return `• ${parts.join(' · ')}`;
                                })
                                .join('\n')
                            : '';

                          return (
                            <div
                              key={colIdx}
                              className={`relative border-r border-[#E2DACB] last:border-r-0 transition-colors group ${
                                isToday
                                  ? 'bg-[#EFF6FF]/75 ring-1 ring-inset ring-[#3B74B5]'
                                  : isWeekend
                                    ? 'bg-[#F4F1EA]/75 hover:bg-[#ECE7DC]/80'
                                    : 'bg-white hover:bg-[#FAF8F4]'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => onCreateOnDate(iso)}
                                title={`Добави кампания на ${formatBgDate(iso)}`}
                                aria-label={`Добави кампания на ${formatBgDate(iso)}`}
                                className="absolute inset-0 w-full h-full cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[#132238]"
                              />

                              {hasNoBudget ? (
                                <button
                                  type="button"
                                  data-day-popover="true"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (dayNoBudgetSpans.length === 1) {
                                      setDayPopover(null);
                                      onSelectCampaign(dayNoBudgetSpans[0].campaign);
                                      return;
                                    }
                                    if (isPopoverOpenForDay) {
                                      setDayPopover(null);
                                      return;
                                    }
                                    const rect = e.currentTarget.getBoundingClientRect();
                                    const popoverWidth = 280;
                                    const left = Math.min(
                                      window.innerWidth - popoverWidth - 12,
                                      Math.max(12, rect.left + rect.width / 2 - popoverWidth / 2)
                                    );
                                    const placeAbove = rect.bottom + 220 > window.innerHeight;
                                    setDayPopover({
                                      iso,
                                      spans: dayNoBudgetSpans,
                                      top: placeAbove ? rect.top - 6 : rect.bottom + 6,
                                      left,
                                      placeAbove,
                                    });
                                  }}
                                  title={`Без бюджет (${dayNoBudgetSpans.length}):\n${noBudgetTooltip}`}
                                  aria-label={`${formatBgDate(iso)} — ${dayNoBudgetSpans.length} ${
                                    dayNoBudgetSpans.length === 1
                                      ? 'кампания без бюджет'
                                      : 'кампании без бюджет'
                                  }`}
                                  className={`absolute top-0.5 left-1/2 -translate-x-1/2 z-10 inline-flex items-center justify-center min-w-[20px] h-[18px] px-1 rounded-[4px] border font-mono tabular-nums text-[10px] font-bold leading-none transition-colors cursor-pointer select-none ${
                                    isPopoverOpenForDay
                                      ? 'bg-[#FACC15] border-[#CA8A04] text-[#422006] ring-2 ring-[#EAB308]/50'
                                      : 'bg-[#FEF08A] hover:bg-[#FDE047] border-[#EAB308]/80 text-[#713F12]'
                                  }`}
                                >
                                  {pad2(dayNum)}
                                  {dayNoBudgetSpans.length > 1 && (
                                    <span
                                      className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-[#B45309] ring-1 ring-white"
                                      aria-hidden="true"
                                    />
                                  )}
                                </button>
                              ) : (
                                <span
                                  className={`pointer-events-none absolute top-1 inset-x-0 text-center font-mono tabular-nums text-[10px] leading-none select-none ${
                                    isToday
                                      ? 'font-bold text-[#1D4ED8]'
                                      : 'text-[#8E96A4] group-hover:text-[#132238]'
                                  }`}
                                >
                                  {pad2(dayNum)}
                                </span>
                              )}

                              {isToday && (
                                <span
                                  className="pointer-events-none absolute top-0 inset-x-0 h-[2px] bg-[#2563EB]"
                                  aria-hidden="true"
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Campaign Horizontal Bars Overlay */}
                      {row.segments.length > 0 && (
                        <div
                          className="absolute inset-x-0 bottom-0 pointer-events-none"
                          style={{ top: `${DAY_HEADER_OFFSET}px` }}
                        >
                          {row.segments.map((seg) => {
                            const { campaign, startIso, endIso, totalDays, targetKey } = seg.span;
                            const visual = TARGET_STYLES[targetKey] || TARGET_STYLES.__other__;
                            const spanCols = seg.colEnd - seg.colStart + 1;
                            const isHovered = hoveredCampaignId === campaign.id;
                            const leftOffsetPx = seg.continuesFromPrev ? 0 : 2;
                            const rightOffsetPx = seg.continuesToNext ? 0 : 2;
                            const budgetAmt = parseBudgetAmountEur(campaign.budget);

                            const tooltipParts = [
                              campaign.title,
                              `${formatBgDate(startIso)}${endIso !== startIso ? ` – ${formatBgDate(endIso)}` : ''} (${totalDays} ${totalDays === 1 ? 'ден' : 'дни'})`,
                              campaign.target ? `Обект: ${campaign.target}` : '',
                              campaign.owner ? `Отговорник: ${campaign.owner}` : '',
                              budgetAmt > 0 ? `Бюджет: ${formatEurFull(budgetAmt)}` : '',
                              campaign.channels.length > 0
                                ? `Канали: ${campaign.channels.join(', ')}`
                                : '',
                            ].filter(Boolean);

                            const radiusClass =
                              seg.continuesFromPrev && seg.continuesToNext
                                ? 'rounded-none border-x-0'
                                : seg.continuesFromPrev
                                  ? 'rounded-r-[5px] rounded-l-none border-l-0'
                                  : seg.continuesToNext
                                    ? 'rounded-l-[5px] rounded-r-none border-r-0'
                                    : 'rounded-[5px]';

                            return (
                              <button
                                key={`${row.month}-${campaign.id}`}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectCampaign(campaign);
                                }}
                                onMouseEnter={() => setHoveredCampaignId(campaign.id)}
                                onMouseLeave={() =>
                                  setHoveredCampaignId((prev) =>
                                    prev === campaign.id ? null : prev
                                  )
                                }
                                onFocus={() => setHoveredCampaignId(campaign.id)}
                                onBlur={() =>
                                  setHoveredCampaignId((prev) =>
                                    prev === campaign.id ? null : prev
                                  )
                                }
                                title={tooltipParts.join('\n')}
                                style={{
                                  left: `calc(${(seg.colStart / TOTAL_COLS) * 100}% + ${leftOffsetPx}px)`,
                                  width: `calc(${(spanCols / TOTAL_COLS) * 100}% - ${leftOffsetPx + rightOffsetPx}px)`,
                                  top: `${seg.lane * (LANE_HEIGHT + LANE_GAP)}px`,
                                  height: `${LANE_HEIGHT}px`,
                                }}
                                className={`pointer-events-auto absolute z-10 flex items-center px-1.5 border text-[11px] font-medium leading-none overflow-hidden transition-colors cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#132238] ${radiusClass} ${visual.barClass} ${
                                  campaign.status === 'Отменена' ? 'opacity-55 line-through' : ''
                                } ${isHovered ? `${visual.barHoverRing} z-20` : ''}`}
                              >
                                <span className="truncate w-full">{campaign.title}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bottom Weekday Footer (mirrors top header for effortless reading of lower months) */}
            <div className="flex border-t border-[#CFC6B4] bg-[#FAF8F4]">
              <div className="sticky left-0 z-20 w-[44px] shrink-0 bg-[#FAF8F4] border-r border-[#CFC6B4]" />
              <div
                className="flex-1 grid"
                style={{ gridTemplateColumns: `repeat(${TOTAL_COLS}, minmax(0, 1fr))` }}
              >
                {HEADER_WEEKDAYS.map((dayLabel, colIdx) => {
                  const isWeekend = colIdx % 7 === 5 || colIdx % 7 === 6;
                  return (
                    <div
                      key={`bot-${colIdx}`}
                      className={`py-2 text-center text-[10px] font-semibold border-r border-[#E2DACB] last:border-r-0 select-none ${
                        isWeekend ? 'bg-[#EFECE4]/80 text-[#7A8494]' : 'text-[#5A6577]'
                      }`}
                    >
                      {dayLabel}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Empty State Banner when no campaigns match */}
      {filteredSpans.length === 0 && (
        <div className="bg-white border border-[#E5DFD3] rounded-xl px-6 py-8 text-center space-y-2">
          <CalendarDays className="w-6 h-6 text-[#B8924A] mx-auto" />
          <p className="text-sm font-medium text-[#132238]">
            {hasActiveFilters
              ? `Няма кампании за ${displayYear} г., отговарящи на избраните филтри.`
              : `Все още няма рекламни кампании с дати за ${displayYear} г.`}
          </p>
          <p className="text-xs text-[#5A6577]">
            {hasActiveFilters
              ? 'Изчистете филтрите, за да видите всички кампании за годината.'
              : 'Натиснете върху произволен ден в календара или бутона „Нова кампания“ горе вдясно.'}
          </p>
        </div>
      )}

      {/* Optional compact list of unscheduled campaigns (if any exist without dates in this year) */}
      {unscheduledInYear.length > 0 && !hasActiveFilters && (
        <div className="bg-white border border-[#E5DFD3] rounded-xl px-4 py-3 space-y-2">
          <p className="text-xs font-semibold text-[#132238]">
            Кампании за {displayYear} г. без зададени дати ({unscheduledInYear.length})
          </p>
          <div className="flex flex-wrap gap-2">
            {unscheduledInYear.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onSelectCampaign(c)}
                className="text-xs px-2.5 py-1 rounded-md bg-[#FAF8F4] hover:bg-[#F1ECE1] border border-[#E5DFD3] text-[#132238] transition-colors cursor-pointer"
              >
                {c.title} · {MONTHS_BG[c.month - 1]?.short}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Popover for days with multiple no-budget campaigns */}
      {dayPopover && (
        <div
          data-day-popover="true"
          role="dialog"
          aria-label={`Кампании без бюджет на ${formatBgDate(dayPopover.iso)}`}
          style={{
            top: `${dayPopover.top}px`,
            left: `${dayPopover.left}px`,
            transform: dayPopover.placeAbove ? 'translateY(-100%)' : undefined,
          }}
          className="fixed z-50 w-[280px] bg-white border border-[#D7CFC0] rounded-xl shadow-2xl overflow-hidden"
        >
          <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#FAF8F4] border-b border-[#EFEAE0]">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#132238] leading-tight">
                {formatBgDate(dayPopover.iso)}
              </p>
              <p className="text-[11px] text-[#5A6577]">
                {dayPopover.spans.length} кампании без бюджет
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDayPopover(null)}
              aria-label="Затвори"
              className="p-1 text-[#5A6577] hover:text-[#132238] hover:bg-white rounded-md transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="max-h-56 overflow-y-auto divide-y divide-[#F3EFE6] p-1">
            {dayPopover.spans.map((sp) => {
              const st = TARGET_STYLES[sp.targetKey] || TARGET_STYLES.__other__;
              return (
                <button
                  key={sp.campaign.id}
                  type="button"
                  onClick={() => {
                    setDayPopover(null);
                    onSelectCampaign(sp.campaign);
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-[#FAF8F4] transition-colors cursor-pointer flex items-start gap-2"
                >
                  <span
                    className={`mt-1 w-2.5 h-2.5 rounded-[3px] border shrink-0 ${st.swatchClass}`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-xs font-medium text-[#132238] leading-snug line-clamp-2 ${
                        sp.campaign.status === 'Отменена' ? 'line-through opacity-60' : ''
                      }`}
                    >
                      {sp.campaign.title}
                    </p>
                    {(sp.campaign.target || sp.campaign.owner) && (
                      <p className="text-[11px] text-[#5A6577] truncate mt-0.5">
                        {[sp.campaign.target, sp.campaign.owner].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="border-t border-[#EFEAE0] p-1.5 bg-[#FAF8F4]/70">
            <button
              type="button"
              onClick={() => {
                const targetIso = dayPopover.iso;
                setDayPopover(null);
                onCreateOnDate(targetIso);
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#8F6D2E] hover:text-[#132238] hover:bg-white rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Нова кампания на тази дата</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
