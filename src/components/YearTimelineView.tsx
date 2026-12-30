import { useEffect, useMemo, useState } from 'react';
import {
  MONTHS_BG,
  formatBgDate,
  type Campaign,
} from '../types/campaign';
import {
  buildDailyBudgetMap,
  computePeriodBudgetBreakdown,
  formatEurCompact,
  formatEurFull,
  formatSharePercent,
  getDayBudgetOrEmpty,
  getMonthIsoDates,
  getYearIsoDates,
  parseBudgetAmountEur,
  summarizePeriodBudget,
  type BudgetBreakdownItem,
} from '../lib/budgetAnalytics';

interface YearTimelineViewProps {
  campaigns: Campaign[];
  displayYear: number;
  dailyBudgetCap: number;
  onChangeDailyBudgetCap: (nextCap: number) => void;
  onSelectCampaign: (campaign: Campaign) => void;
}

const DAY_NUMBERS_31 = Array.from({ length: 31 }, (_, i) => i + 1);

const TARGET_BAR_COLORS: Record<string, string> = {
  Комплекс: '#132238',
  Хотел: '#B8924A',
  Ресторант: '#165B40',
  Уелнес: '#3B74B5',
  __unassigned_target__: '#B9B2A5',
};

const AUDIENCE_BAR_COLORS: Record<string, string> = {
  'Бизнес пакетни': '#132238',
  'Бизнес индивидуални': '#4A6FA5',
  'Лични пакетни': '#8F6D2E',
  'Лични индивидуални': '#1E7A55',
  __unassigned_audience__: '#B9B2A5',
};

function BudgetBreakdownCard({
  title,
  subtitle,
  items,
  totalSpend,
  colorMap,
  displayYear,
  footerNote,
}: {
  title: string;
  subtitle: string;
  items: BudgetBreakdownItem[];
  totalSpend: number;
  colorMap: Record<string, string>;
  displayYear: number;
  footerNote?: string | null;
}) {
  const hasSpend = totalSpend > 0.005;

  return (
    <div className="bg-white border border-[#E5DFD3] rounded-xl p-6 flex flex-col justify-between gap-5">
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-[#EFEAE0]">
          <div>
            <h3 className="font-display text-lg font-semibold text-[#132238] leading-tight">
              {title}
            </h3>
            <p className="text-xs text-[#5A6577] mt-0.5">{subtitle}</p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-[12px] text-[#7A8494]">Заложено общо</p>
            <p className="font-mono tabular-nums text-sm font-semibold text-[#132238]">
              {formatEurFull(totalSpend)}
            </p>
          </div>
        </div>

        {/* 100% Stacked Distribution Bar */}
        <div className="h-3 w-full rounded-full bg-[#EFEAE0] overflow-hidden flex gap-[2px]">
          {hasSpend ? (
            items
              .filter((it) => it.percentage > 0)
              .map((it) => (
                <div
                  key={it.key}
                  style={{
                    width: `${it.percentage}%`,
                    backgroundColor: colorMap[it.key] || '#94A3B8',
                  }}
                  title={`${it.label}: ${formatSharePercent(it.percentage)} (${formatEurFull(it.amount)})`}
                  className="h-full transition-all duration-300 first:rounded-l-full last:rounded-r-full"
                />
              ))
          ) : (
            <div className="h-full w-full bg-[#EFEAE0]" />
          )}
        </div>

        {/* Category Breakdown Rows */}
        <div className="space-y-3.5 pt-1">
          {items.map((item) => {
            const barColor = colorMap[item.key] || '#94A3B8';
            const clampedWidth = Math.min(100, Math.max(0, item.percentage));
            return (
              <div key={item.key} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                      style={{ backgroundColor: barColor }}
                      aria-hidden="true"
                    />
                    <span
                      className={`text-xs font-medium truncate ${
                        item.isUnassigned ? 'text-[#7A8494] italic' : 'text-[#132238]'
                      }`}
                    >
                      {item.label}
                    </span>
                    {item.campaignsCount > 0 && (
                      <span className="text-[12px] text-[#7A8494] whitespace-nowrap shrink-0">
                        ({item.campaignsCount}{' '}
                        {item.campaignsCount === 1 ? 'кампания' : 'кампании'})
                      </span>
                    )}
                  </div>

                  <div className="flex items-baseline gap-2.5 shrink-0 font-mono tabular-nums">
                    <span className="text-[12.5px] text-[#5A6577]">
                      {formatEurCompact(item.amount)}
                    </span>
                    <span
                      className={`text-xs font-semibold w-12 text-right ${
                        item.percentage > 0 ? 'text-[#132238]' : 'text-[#8E96A4]'
                      }`}
                    >
                      {formatSharePercent(item.percentage)}
                    </span>
                  </div>
                </div>

                <div className="h-2 w-full rounded-full bg-[#F3EFE7] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${clampedWidth}%`,
                      backgroundColor: barColor,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {hasSpend ? (
        footerNote ? (
          <div className="pt-3 border-t border-[#EFEAE0] text-[12.5px] text-[#5A6577]">
            {footerNote}
          </div>
        ) : null
      ) : (
        <div className="pt-3 border-t border-[#EFEAE0] text-[12.5px] text-[#7A8494]">
          Все още няма заложен рекламен бюджет за {displayYear} г.
        </div>
      )}
    </div>
  );
}

export function YearTimelineView({
  campaigns,
  displayYear,
  dailyBudgetCap,
  onChangeDailyBudgetCap,
  onSelectCampaign,
}: YearTimelineViewProps) {
  const [capInput, setCapInput] = useState<string>(() => String(dailyBudgetCap));
  const [hoveredIso, setHoveredIso] = useState<string | null>(null);

  useEffect(() => {
    setCapInput(String(dailyBudgetCap));
  }, [dailyBudgetCap, displayYear]);

  const handleCapInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setCapInput(raw);
    const normalized = raw.trim().replace(',', '.');
    if (normalized === '') return;
    if (/^\d+(\.\d{0,2})?$/.test(normalized)) {
      const parsed = Number(normalized);
      if (Number.isFinite(parsed)) {
        onChangeDailyBudgetCap(parsed);
      }
    }
  };

  const handleCapInputBlur = () => {
    const normalized = capInput.trim().replace(',', '.');
    const parsed = Number(normalized);
    if (!normalized || !Number.isFinite(parsed) || parsed < 0) {
      setCapInput(String(dailyBudgetCap));
      return;
    }
    onChangeDailyBudgetCap(parsed);
    setCapInput(String(Math.round(Math.min(100000, Math.max(0, parsed)) * 100) / 100));
  };

  const yearCampaigns = useMemo(
    () => campaigns.filter((c) => c.year === displayYear),
    [campaigns, displayYear]
  );

  const byMonth = useMemo(() => {
    const map = new Map<number, Campaign[]>();
    for (let m = 1; m <= 12; m++) map.set(m, []);
    for (const c of yearCampaigns) {
      const list = map.get(c.month) || [];
      list.push(c);
      map.set(c.month, list);
    }
    return map;
  }, [yearCampaigns]);

  const dailyBudgetMap = useMemo(
    () =>
      buildDailyBudgetMap(
        campaigns,
        [displayYear - 1, displayYear, displayYear + 1],
        dailyBudgetCap
      ),
    [campaigns, displayYear, dailyBudgetCap]
  );

  const allYearDates = useMemo(() => getYearIsoDates(displayYear), [displayYear]);

  const annualBudgetSummary = useMemo(() => {
    return summarizePeriodBudget(allYearDates, dailyBudgetMap, dailyBudgetCap);
  }, [allYearDates, dailyBudgetMap, dailyBudgetCap]);

  const annualBudgetBreakdown = useMemo(() => {
    return computePeriodBudgetBreakdown(allYearDates, dailyBudgetMap);
  }, [allYearDates, dailyBudgetMap]);

  const businessVsPersonalNote = useMemo(() => {
    if (annualBudgetBreakdown.totalSpend <= 0.005) return null;
    const findPct = (key: string) =>
      annualBudgetBreakdown.byAudience.find((it) => it.key === key)?.percentage || 0;
    const businessPct = findPct('Бизнес пакетни') + findPct('Бизнес индивидуални');
    const personalPct = findPct('Лични пакетни') + findPct('Лични индивидуални');
    const unassignedPct = findPct('__unassigned_audience__');
    const parts = [
      `Бизнес: ${formatSharePercent(businessPct)}`,
      `Лични: ${formatSharePercent(personalPct)}`,
    ];
    if (unassignedPct > 0.05) {
      parts.push(`Непосочена: ${formatSharePercent(unassignedPct)}`);
    }
    return `Обобщено — ${parts.join(' · ')}`;
  }, [annualBudgetBreakdown]);

  const monthBudgetData = useMemo(() => {
    const map = new Map<
      number,
      { dates: string[]; summary: ReturnType<typeof summarizePeriodBudget> }
    >();
    for (let m = 1; m <= 12; m++) {
      const dates = getMonthIsoDates(displayYear, m);
      map.set(m, {
        dates,
        summary: summarizePeriodBudget(dates, dailyBudgetMap, dailyBudgetCap),
      });
    }
    return map;
  }, [displayYear, dailyBudgetMap, dailyBudgetCap]);

  const hoveredDayBudget = hoveredIso
    ? getDayBudgetOrEmpty(hoveredIso, dailyBudgetMap, dailyBudgetCap)
    : null;

  const { paidCount, freeCount } = useMemo(() => {
    let paid = 0;
    for (const c of yearCampaigns) {
      if (parseBudgetAmountEur(c.budget) > 0) paid++;
    }
    return { paidCount: paid, freeCount: yearCampaigns.length - paid };
  }, [yearCampaigns]);

  const annualOverBudget = annualBudgetSummary.remainingBudget < -0.005;
  const annualPct = Math.round(annualBudgetSummary.utilizationRatio * 100);

  return (
    <div className="space-y-6">
      {/* Annual Ad Budget Balance + 365-Day Daily Heatmap */}
      <div className="bg-white border border-[#E5DFD3] rounded-xl p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#EFEAE0]">
          <div>
            <p className="text-xs font-medium text-[#8F6D2E] mb-1">
              Годишна стратегия Landmark Creek Hotel
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#132238]">
              Годишен бюджет {displayYear}
            </h2>
            <p className="text-xs text-[#5A6577] mt-1">
              Общо{' '}
              <span className="font-mono tabular-nums font-semibold text-[#132238]">
                {yearCampaigns.length}
              </span>{' '}
              {yearCampaigns.length === 1 ? 'кампания' : 'кампании'}{' '}
              <span className="text-[#7A8494]">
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

          <div className="flex items-center gap-2.5 shrink-0">
            <label
              htmlFor="year-daily-budget-cap"
              className="text-xs font-medium text-[#5A6577] whitespace-nowrap"
            >
              Дневен лимит ({displayYear})
            </label>
            <div className="inline-flex items-center bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-2.5 py-1.5 focus-within:border-[#B8924A]">
              <input
                id="year-daily-budget-cap"
                type="text"
                inputMode="decimal"
                value={capInput}
                onChange={handleCapInputChange}
                onBlur={handleCapInputBlur}
                className="w-14 text-right font-mono tabular-nums text-xs font-semibold text-[#132238] bg-transparent focus:outline-none"
              />
              <span className="ml-1 font-mono text-[12px] text-[#5A6577] whitespace-nowrap">
                €/ден
              </span>
            </div>
          </div>
        </div>

        {/* 4-column Annual KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 pb-4 border-b border-[#EFEAE0]">
          <div>
            <p className="text-xs text-[#5A6577]">
              Годишен бюджет ({annualBudgetSummary.daysCount} дни)
            </p>
            <p className="font-mono tabular-nums text-xl font-semibold text-[#132238] mt-1">
              {formatEurFull(annualBudgetSummary.plannedBudget)}
            </p>
          </div>

          <div>
            <p className="text-xs text-[#5A6577]">Заложено общо</p>
            <div className="flex items-baseline gap-2 mt-1">
              <p className="font-mono tabular-nums text-xl font-semibold text-[#8F6D2E]">
                {formatEurFull(annualBudgetSummary.allocatedSpend)}
              </p>
              <span className="font-mono tabular-nums text-xs text-[#5A6577]">{annualPct}%</span>
            </div>
          </div>

          <div>
            <p className="text-xs text-[#5A6577]">
              {annualOverBudget ? 'Годишен преразход' : 'Свободен остатък'}
            </p>
            <p
              className={`font-mono tabular-nums text-xl font-semibold mt-1 ${
                annualOverBudget ? 'text-[#B4343B]' : 'text-[#165B40]'
              }`}
            >
              {annualOverBudget ? '+' : ''}
              {formatEurFull(Math.abs(annualBudgetSummary.remainingBudget))}
            </p>
          </div>

          <div>
            <p className="text-xs text-[#5A6577]">Разпределение на дните</p>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs mt-1.5">
              <span className="text-[#165B40]">
                <span className="font-mono tabular-nums font-semibold">
                  {annualBudgetSummary.withinDays}
                </span>{' '}
                в норма
              </span>
              <span className="text-[#C5BEB0]" aria-hidden="true">
                ·
              </span>
              <span className="text-[#5A6577]">
                <span className="font-mono tabular-nums font-semibold">
                  {annualBudgetSummary.emptyDays}
                </span>{' '}
                без реклама
              </span>
              <span className="text-[#C5BEB0]" aria-hidden="true">
                ·
              </span>
              <span
                className={
                  annualBudgetSummary.overDays > 0
                    ? 'text-[#B4343B] font-medium'
                    : 'text-[#5A6577]'
                }
              >
                <span className="font-mono tabular-nums font-semibold">
                  {annualBudgetSummary.overDays}
                </span>{' '}
                над лимита
              </span>
            </div>
          </div>
        </div>

        {/* 365-Day Heatmap Matrix */}
        <div className="space-y-3">
          {/* Legend + Live Hovered Day Inspector */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px] text-[#5A6577]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded-[3px] bg-[#EFEAE0] border border-[#E5DFD3]" />
                0 € (без реклама)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded-[3px] bg-[#B8E3C9]" />
                до 50%
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded-[3px] bg-[#4BA378]" />
                50–75%
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded-[3px] bg-[#165B40]" />
                75–100%
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded-[3px] bg-[#B4343B]" />
                над {formatEurCompact(dailyBudgetCap)} (преразход)
              </span>
            </div>

            <div className="text-[12.5px] text-[#5A6577] min-h-[20px] flex items-center gap-2">
              {hoveredDayBudget ? (
                <>
                  <span className="font-mono tabular-nums font-semibold text-[#132238]">
                    {formatBgDate(hoveredDayBudget.iso)}
                  </span>
                  <span className="text-[#C5BEB0]" aria-hidden="true">
                    ·
                  </span>
                  <span
                    className={`font-mono tabular-nums font-semibold ${
                      hoveredDayBudget.status === 'over'
                        ? 'text-[#B4343B]'
                        : hoveredDayBudget.status === 'within'
                          ? hoveredDayBudget.ratio > 0.75 + 1e-6
                            ? 'text-[#165B40]'
                            : hoveredDayBudget.ratio > 0.5 + 1e-6
                              ? 'text-[#247A53]'
                              : 'text-[#3B8B63]'
                          : 'text-[#7A8494]'
                    }`}
                  >
                    {formatEurFull(hoveredDayBudget.totalSpend)} / {formatEurFull(dailyBudgetCap)}
                  </span>
                </>
              ) : null}
            </div>
          </div>

          <div className="overflow-x-auto pb-1">
            <div className="min-w-[820px] space-y-1.5">
              {/* Day number header (1..31) */}
              <div className="grid grid-cols-[48px_repeat(31,minmax(0,1fr))_152px] gap-1 items-center pb-1">
                <span />
                {DAY_NUMBERS_31.map((d) => (
                  <span
                    key={d}
                    className="font-mono tabular-nums text-[11px] text-[#7A8494] text-center select-none"
                  >
                    {d}
                  </span>
                ))}
                <span className="text-[12px] font-medium text-[#7A8494] text-right">
                  Заложено / План
                </span>
              </div>

              {MONTHS_BG.map((month) => {
                const mData = monthBudgetData.get(month.number)!;
                const daysInMonth = mData.dates.length;
                const mOver = mData.summary.remainingBudget < -0.005;

                return (
                  <div
                    key={month.number}
                    className="grid grid-cols-[48px_repeat(31,minmax(0,1fr))_152px] gap-1 items-center"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        document
                          .getElementById(`budget-month-${month.number}`)
                          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }}
                      title={`Превърти към ${month.name}`}
                      className="text-left text-[12.5px] font-medium text-[#132238] hover:text-[#8F6D2E] transition-colors cursor-pointer"
                    >
                      {month.short}
                    </button>

                    {DAY_NUMBERS_31.map((dayNum) => {
                      if (dayNum > daysInMonth) {
                        return <span key={dayNum} className="h-4 xl:h-5" aria-hidden="true" />;
                      }
                      const iso = mData.dates[dayNum - 1];
                      const dayBudget = getDayBudgetOrEmpty(iso, dailyBudgetMap, dailyBudgetCap);
                      const cellBg =
                        dayBudget.status === 'over'
                          ? 'bg-[#B4343B]'
                          : dayBudget.status === 'within'
                            ? dayBudget.ratio > 0.75 + 1e-6
                              ? 'bg-[#165B40]'
                              : dayBudget.ratio > 0.5 + 1e-6
                                ? 'bg-[#4BA378]'
                                : 'bg-[#B8E3C9]'
                            : 'bg-[#EFEAE0]';

                      const tooltipText =
                        dayBudget.items.length > 0
                          ? `${formatBgDate(iso)}: ${formatEurFull(
                              dayBudget.totalSpend
                            )} / ${formatEurFull(dailyBudgetCap)} — ${dayBudget.items
                              .map((it) => `${it.title} (${formatEurFull(it.dailyCost)})`)
                              .join(', ')}`
                          : `${formatBgDate(iso)}: 0.00 € / ${formatEurFull(
                              dailyBudgetCap
                            )} (без реклама)`;

                      return (
                        <button
                          key={iso}
                          type="button"
                          title={tooltipText}
                          aria-label={tooltipText}
                          onMouseEnter={() => setHoveredIso(iso)}
                          onMouseLeave={() =>
                            setHoveredIso((prev) => (prev === iso ? null : prev))
                          }
                          onFocus={() => setHoveredIso(iso)}
                          onClick={() => {
                            if (dayBudget.items.length === 1) {
                              onSelectCampaign(dayBudget.items[0].sourceCampaign);
                            } else {
                              setHoveredIso(iso);
                              document
                                .getElementById(`budget-month-${month.number}`)
                                ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                            }
                          }}
                          className={`h-4 xl:h-5 rounded-[3px] transition-opacity hover:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#132238] cursor-pointer ${cellBg}`}
                        />
                      );
                    })}

                    <div className="text-right font-mono tabular-nums text-[12.5px] whitespace-nowrap pl-2">
                      <span
                        className={
                          mOver
                            ? 'font-semibold text-[#B4343B]'
                            : mData.summary.allocatedSpend > 0.005
                              ? 'font-semibold text-[#132238]'
                              : 'text-[#8E96A4]'
                        }
                      >
                        {formatEurCompact(mData.summary.allocatedSpend)}
                      </span>
                      <span className="text-[#8E96A4]">
                        {' '}
                        / {formatEurCompact(mData.summary.plannedBudget)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Annual Budget Breakdown Statistics: by Object & by Target Audience */}
      <div className="grid lg:grid-cols-2 gap-5">
        <BudgetBreakdownCard
          title="Разпределение по обект"
          subtitle={`Процентен дял от похарчения бюджет за ${displayYear} г.`}
          items={annualBudgetBreakdown.byTarget}
          totalSpend={annualBudgetBreakdown.totalSpend}
          colorMap={TARGET_BAR_COLORS}
          displayYear={displayYear}
        />

        <BudgetBreakdownCard
          title="Разпределение по целева аудитория"
          subtitle={`Процентен дял от похарчения бюджет за ${displayYear} г.`}
          items={annualBudgetBreakdown.byAudience}
          totalSpend={annualBudgetBreakdown.totalSpend}
          colorMap={AUDIENCE_BAR_COLORS}
          displayYear={displayYear}
          footerNote={businessVsPersonalNote}
        />
      </div>

      {/* 12-Month Grid */}
      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-5">
        {MONTHS_BG.map((month) => {
          const list = byMonth.get(month.number) || [];
          const mSummary = monthBudgetData.get(month.number)!.summary;
          const mOver = mSummary.remainingBudget < -0.005;
          const mBarPct = Math.min(100, Math.max(0, Math.round(mSummary.utilizationRatio * 100)));

          return (
            <div
              key={month.number}
              id={`budget-month-${month.number}`}
              className="bg-white border border-[#E5DFD3] rounded-xl overflow-hidden flex flex-col"
            >
              <div className="px-5 py-4 border-b border-[#EFEAE0] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: month.accentHex }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <h3 className="font-display text-lg font-semibold text-[#132238] leading-tight">
                      {month.name}
                    </h3>
                    <p className="text-xs text-[#5A6577]">
                      <span className="font-mono tabular-nums">{list.length}</span> кампании
                    </p>
                  </div>
                </div>
              </div>

              {/* Per-month Ad Budget Progress Strip */}
              <div className="px-5 py-3 bg-[#FAF8F4]/70 border-b border-[#EFEAE0] space-y-1.5">
                <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                  <span className="text-[#5A6577]">Рекламен бюджет</span>
                  <span className="font-mono tabular-nums">
                    <strong className={mOver ? 'text-[#B4343B]' : 'text-[#132238]'}>
                      {formatEurCompact(mSummary.allocatedSpend)}
                    </strong>
                    <span className="text-[#7A8494]">
                      {' '}
                      / {formatEurCompact(mSummary.plannedBudget)}
                    </span>
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#EFEAE0] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      mOver ? 'bg-[#B4343B]' : 'bg-[#165B40]'
                    }`}
                    style={{ width: `${mBarPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between gap-2 text-[12px]">
                  <span
                    className={`font-mono tabular-nums ${
                      mOver ? 'text-[#B4343B] font-medium' : 'text-[#5A6577]'
                    }`}
                  >
                    {mOver
                      ? `Преразход +${formatEurCompact(Math.abs(mSummary.remainingBudget))}`
                      : `Остатък ${formatEurCompact(mSummary.remainingBudget)}`}
                  </span>
                  {mSummary.overDays > 0 ? (
                    <span className="font-medium text-[#B4343B]">
                      {mSummary.overDays}{' '}
                      {mSummary.overDays === 1 ? 'ден над лимита' : 'дни над лимита'}
                    </span>
                  ) : (
                    <span className="text-[#7A8494]">
                      {mSummary.emptyDays} свободни дни
                    </span>
                  )}
                </div>
              </div>

              <div className="divide-y divide-[#F5F1E9] flex-1">
                {list.length === 0 ? (
                  <p className="px-5 py-6 text-xs text-[#5A6577]">
                    Няма добавени кампании за този месец.
                  </p>
                ) : (
                  list.map((c) => {
                    return (
                      <button
                        key={`${c.id}-${c.year}`}
                        type="button"
                        onClick={() => onSelectCampaign(c)}
                        className="w-full text-left px-5 py-3 hover:bg-[#FAF8F4] transition-colors cursor-pointer flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-[#132238] truncate">
                            {c.title}
                          </p>
                          <p className="text-[12.5px] text-[#5A6577] truncate mt-0.5">
                            {c.department} · {c.owner}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-mono tabular-nums text-[12.5px] text-[#132238]">
                            {formatBgDate(c.eventDate || c.launchDate)}
                          </p>
                          {!c.eventDate &&
                            c.campaignEndDate &&
                            c.campaignEndDate !== c.launchDate && (
                              <p className="font-mono tabular-nums text-[12px] text-[#5A6577]">
                                {formatBgDate(c.campaignEndDate)}
                              </p>
                            )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
