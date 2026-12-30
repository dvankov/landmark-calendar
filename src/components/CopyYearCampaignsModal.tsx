import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, Copy, Loader2, X } from 'lucide-react';
import {
  MONTHS_BG,
  compareCampaignsChronologically,
  formatBgDate,
  formatBudgetEur,
  shiftIsoYear,
  type Campaign,
} from '../types/campaign';

interface CopyYearCampaignsModalProps {
  open: boolean;
  allCampaigns: Campaign[];
  selectedYear: number | 'all';
  copying: boolean;
  onClose: () => void;
  onConfirmCopy: (sources: Campaign[], targetYear: number) => Promise<void>;
}

const BASE_YEARS = [2026, 2027, 2028];

function makeDuplicateKey(c: Pick<Campaign, 'month' | 'title'>): string {
  return `${c.month}__${c.title.trim().toLowerCase()}`;
}

export function CopyYearCampaignsModal({
  open,
  allCampaigns,
  selectedYear,
  copying,
  onClose,
  onConfirmCopy,
}: CopyYearCampaignsModalProps) {
  const populatedYears = useMemo(() => {
    const set = new Set<number>();
    for (const c of allCampaigns) {
      if (c.year >= 2025 && c.year <= 2035) set.add(c.year);
    }
    return Array.from(set).sort((a, b) => a - b);
  }, [allCampaigns]);

  const targetYearOptions = useMemo(() => {
    const set = new Set<number>(BASE_YEARS);
    for (const y of populatedYears) {
      set.add(y);
      if (y + 1 <= 2035) set.add(y + 1);
    }
    if (selectedYear !== 'all') set.add(selectedYear);
    return Array.from(set).sort((a, b) => a - b);
  }, [populatedYears, selectedYear]);

  const [targetYear, setTargetYear] = useState<number>(2028);
  const [sourceYear, setSourceYear] = useState<number>(2027);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const sourceYearOptions = useMemo(() => {
    const set = new Set<number>(populatedYears);
    if (targetYear - 1 >= 2025) set.add(targetYear - 1);
    for (const y of BASE_YEARS) {
      if (y !== targetYear) set.add(y);
    }
    set.delete(targetYear);
    return Array.from(set).sort((a, b) => b - a);
  }, [populatedYears, targetYear]);

  // Initialize sensible defaults whenever modal opens
  useEffect(() => {
    if (!open) return;
    const latestPopulated =
      populatedYears.length > 0 ? populatedYears[populatedYears.length - 1] : 2027;
    const nextTarget =
      selectedYear !== 'all' ? selectedYear : Math.min(2035, latestPopulated + 1);
    const prevYear = nextTarget - 1;
    const hasPrevYearCampaigns = allCampaigns.some((c) => c.year === prevYear);
    const fallbackSource =
      populatedYears.filter((y) => y < nextTarget).pop() ??
      populatedYears.find((y) => y !== nextTarget) ??
      prevYear;

    setTargetYear(nextTarget);
    setSourceYear(hasPrevYearCampaigns ? prevYear : fallbackSource);
  }, [open, selectedYear, populatedYears, allCampaigns]);

  const sourceCampaigns = useMemo(() => {
    return allCampaigns
      .filter((c) => c.year === sourceYear)
      .sort(compareCampaignsChronologically);
  }, [allCampaigns, sourceYear]);

  const existingKeysInTarget = useMemo(() => {
    const set = new Set<string>();
    for (const c of allCampaigns) {
      if (c.year === targetYear) {
        set.add(makeDuplicateKey(c));
      }
    }
    return set;
  }, [allCampaigns, targetYear]);

  // Pre-select all non-duplicate source campaigns when source/target year changes
  useEffect(() => {
    if (!open) return;
    const next = new Set<string>();
    for (const c of sourceCampaigns) {
      if (!existingKeysInTarget.has(makeDuplicateKey(c))) {
        next.add(c.id);
      }
    }
    setSelectedIds(next);
  }, [open, sourceCampaigns, existingKeysInTarget]);

  if (!open) return null;

  const yearDelta = targetYear - sourceYear;
  const duplicatesCount = sourceCampaigns.filter((c) =>
    existingKeysInTarget.has(makeDuplicateKey(c))
  ).length;
  const newOnlyCount = sourceCampaigns.length - duplicatesCount;

  const toggleId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const selectOnlyNew = () => {
    setSelectedIds(
      new Set(
        sourceCampaigns
          .filter((c) => !existingKeysInTarget.has(makeDuplicateKey(c)))
          .map((c) => c.id)
      )
    );
  };

  const selectAll = () => {
    setSelectedIds(new Set(sourceCampaigns.map((c) => c.id)));
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  const handleConfirm = async () => {
    if (copying || selectedIds.size === 0 || sourceYear === targetYear) return;
    const chosen = sourceCampaigns.filter((c) => selectedIds.has(c.id));
    await onConfirmCopy(chosen, targetYear);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-[#0D1829]/45 backdrop-blur-[1px]"
        onClick={() => !copying && onClose()}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="copy-year-modal-title"
        className="relative z-10 w-full max-w-2xl max-h-[88vh] bg-[#FAF8F4] border border-[#E5DFD3] rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-5 bg-white border-b border-[#E5DFD3] flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#8F6D2E]">
              Прехвърляне на годишен план
            </p>
            <h2
              id="copy-year-modal-title"
              className="font-display text-2xl font-semibold text-[#132238] mt-0.5 leading-tight"
            >
              Копирай от друга година
            </h2>
            <p className="text-xs text-[#5A6577] mt-1">
              Избраните кампании се копират като независими записи с обновени дати за новата
              година. Миналите периоди остават непроменени.
            </p>
          </div>
          <button
            type="button"
            disabled={copying}
            onClick={onClose}
            aria-label="Затвори прозореца"
            className="p-2 text-[#5A6577] hover:text-[#132238] hover:bg-[#FAF8F4] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Year selectors */}
        <div className="px-6 py-4 bg-white border-b border-[#EFEAE0] flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label
                htmlFor="copy-source-year"
                className="text-xs font-medium text-[#5A6577] whitespace-nowrap"
              >
                От година:
              </label>
              <select
                id="copy-source-year"
                value={sourceYear}
                disabled={copying}
                onChange={(e) => setSourceYear(Number(e.target.value))}
                className="text-xs font-mono tabular-nums font-semibold bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3 py-2 text-[#132238] focus:outline-none focus:border-[#B8924A] cursor-pointer"
              >
                {sourceYearOptions.map((y) => {
                  const count = allCampaigns.filter((c) => c.year === y).length;
                  return (
                    <option key={y} value={y}>
                      {y} г. ({count})
                    </option>
                  );
                })}
              </select>
            </div>

            <ArrowRight className="w-4 h-4 text-[#8F6D2E] shrink-0" />

            <div className="flex items-center gap-2">
              <label
                htmlFor="copy-target-year"
                className="text-xs font-medium text-[#5A6577] whitespace-nowrap"
              >
                Към година:
              </label>
              <select
                id="copy-target-year"
                value={targetYear}
                disabled={copying}
                onChange={(e) => {
                  const nextTarget = Number(e.target.value);
                  setTargetYear(nextTarget);
                  const prev = nextTarget - 1;
                  if (sourceYear === nextTarget || allCampaigns.some((c) => c.year === prev)) {
                    setSourceYear(prev);
                  }
                }}
                className="text-xs font-mono tabular-nums font-semibold bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3 py-2 text-[#132238] focus:outline-none focus:border-[#B8924A] cursor-pointer"
              >
                {targetYearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y} г.
                  </option>
                ))}
              </select>
            </div>
          </div>

          {sourceCampaigns.length > 0 && (
            <div className="flex items-center gap-2 text-xs">
              {duplicatesCount > 0 && newOnlyCount > 0 && (
                <button
                  type="button"
                  disabled={copying}
                  onClick={selectOnlyNew}
                  className="font-medium text-[#8F6D2E] hover:text-[#132238] transition-colors cursor-pointer"
                >
                  Само нови ({newOnlyCount})
                </button>
              )}
              <button
                type="button"
                disabled={copying}
                onClick={selectedIds.size === sourceCampaigns.length ? clearSelection : selectAll}
                className="font-medium text-[#132238] hover:text-[#8F6D2E] transition-colors cursor-pointer"
              >
                {selectedIds.size === sourceCampaigns.length ? 'Изчисти всички' : 'Избери всички'}
              </button>
            </div>
          )}
        </div>

        {/* Campaigns Checklist */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-2">
          {sourceCampaigns.length === 0 ? (
            <div className="bg-white border border-[#E5DFD3] rounded-xl p-10 text-center">
              <p className="text-sm font-medium text-[#132238]">
                Няма записани кампании за {sourceYear} г.
              </p>
              <p className="text-xs text-[#5A6577] mt-1">
                Изберете друга изходна година от списъка по-горе, за да копирате нейните кампании.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5A6577] pb-1">
                <span>
                  Избрани{' '}
                  <strong className="font-mono tabular-nums text-[#132238]">
                    {selectedIds.size}
                  </strong>{' '}
                  от{' '}
                  <strong className="font-mono tabular-nums text-[#132238]">
                    {sourceCampaigns.length}
                  </strong>{' '}
                  кампании
                </span>
                {duplicatesCount > 0 && (
                  <span className="text-[#8F6D2E]">
                    {duplicatesCount}{' '}
                    {duplicatesCount === 1
                      ? 'кампания вече съществува'
                      : 'кампании вече съществуват'}{' '}
                    за {targetYear} г.
                  </span>
                )}
              </div>

              <div className="bg-white border border-[#E5DFD3] rounded-xl divide-y divide-[#EFEAE0] overflow-hidden">
                {sourceCampaigns.map((c) => {
                  const checked = selectedIds.has(c.id);
                  const alreadyExists = existingKeysInTarget.has(makeDuplicateKey(c));
                  const monthMeta = MONTHS_BG[c.month - 1];
                  const shiftedDate = shiftIsoYear(c.eventDate || c.launchDate, yearDelta);

                  return (
                    <label
                      key={c.id}
                      className={`flex items-start gap-3 px-4 py-3 cursor-pointer transition-colors select-none ${
                        checked ? 'bg-[#FAF8F4]' : 'hover:bg-[#FAF8F4]/60'
                      }`}
                    >
                      <span
                        className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                          checked
                            ? 'bg-[#132238] border-[#132238] text-white'
                            : 'bg-white border-[#C5BEB0]'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3 stroke-[2.5]" />}
                      </span>
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={copying}
                        onChange={() => toggleId(c.id)}
                        className="sr-only"
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-medium text-[#132238] leading-snug">
                            {c.title}
                          </span>
                          {alreadyExists && (
                            <span className="text-[11px] font-medium text-[#8F6D2E] bg-[#FAF4E8] border border-[#E3D1AE] rounded px-1.5 py-0.5 whitespace-nowrap">
                              Вече е в {targetYear} г.
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] text-[#5A6577] mt-0.5">
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: monthMeta?.accentHex || '#132238' }}
                            />
                            {monthMeta?.name}
                          </span>
                          {shiftedDate && (
                            <span className="font-mono tabular-nums text-[#132238]">
                              {formatBgDate(shiftedDate)}
                            </span>
                          )}
                          {c.target && <span>{c.target}</span>}
                          {c.budget && (
                            <span className="font-mono tabular-nums text-[#8F6D2E]">
                              {formatBudgetEur(c.budget)}
                            </span>
                          )}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-white border-t border-[#E5DFD3] flex flex-wrap items-center justify-between gap-3">
          <p className="text-[12px] text-[#7A8494]">
            Статусите „Изпълнено“ и „Одобрено“ се нулират за новата година.
          </p>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={copying}
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[#5A6577] hover:text-[#132238] bg-white border border-[#E5DFD3] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              Отказ
            </button>
            <button
              type="button"
              disabled={copying || selectedIds.size === 0 || sourceYear === targetYear}
              onClick={() => void handleConfirm()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#132238] hover:bg-[#1E3352] disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              {copying ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copying
                ? 'Копиране...'
                : `Копирай (${selectedIds.size}) за ${targetYear} г.`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
