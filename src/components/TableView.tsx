import { useMemo, useState } from 'react';
import {
  Check,
  CheckCheck,
  Copy,
  Plus,
  RotateCcw,
} from 'lucide-react';
import {
  CAMPAIGN_TARGETS,
  DEPARTMENTS,
  MONTHS_BG,
  compareCampaignsChronologically,
  formatBgDate,
  formatBudgetEur,
  getCampaignDurationDays,
  getReadinessDeadlineIso,
  normalizeOwnerName,
  ownerComparisonKey,
  type Campaign,
} from '../types/campaign';

interface TableViewProps {
  campaigns: Campaign[];
  selectedYear: number | 'all';
  totalAllCampaigns: number;
  ownerOptions: string[];
  onSelectCampaign: (campaign: Campaign) => void;
  onCreateCampaign: () => void;
  onOpenCopyFromYear: () => void;
  copyingFromYear: boolean;
}

function hasPaidBudget(rawBudget?: string): boolean {
  const trimmed = (rawBudget || '').trim();
  if (!trimmed) return false;
  const numericCandidate = trimmed
    .replace(/(€|eur|лв\.?|bgn|usd|\$)/gi, '')
    .replace(/\s+/g, '')
    .replace(',', '.');
  if (/^-?\d+(\.\d+)?$/.test(numericCandidate)) {
    return Number(numericCandidate) > 0;
  }
  return true;
}

export function TableView({
  campaigns,
  selectedYear,
  totalAllCampaigns,
  ownerOptions,
  onSelectCampaign,
  onCreateCampaign,
  onOpenCopyFromYear,
  copyingFromYear,
}: TableViewProps) {
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [targetFilter, setTargetFilter] = useState<string>('all');
  const [deptFilter, setDeptFilter] = useState<string>('all');
  const [ownerFilter, setOwnerFilter] = useState<string>('all');
  const [budgetFilter, setBudgetFilter] = useState<'all' | 'paid' | 'free'>('all');

  const uniqueOwners = useMemo(() => {
    const byKey = new Map<string, string>();
    for (const o of ownerOptions) {
      const clean = normalizeOwnerName(o);
      if (clean) byKey.set(ownerComparisonKey(clean), clean);
    }
    for (const c of campaigns) {
      const clean = normalizeOwnerName(c.owner);
      if (clean) {
        const key = ownerComparisonKey(clean);
        if (!byKey.has(key)) byKey.set(key, clean);
      }
    }
    return Array.from(byKey.values()).sort((a, b) => a.localeCompare(b, 'bg'));
  }, [campaigns, ownerOptions]);

  const filtered = useMemo(() => {
    const ownerFilterKey = ownerFilter !== 'all' ? ownerComparisonKey(ownerFilter) : '';
    return campaigns
      .filter((c) => {
        if (monthFilter !== 'all' && String(c.month) !== monthFilter) return false;
        if (targetFilter !== 'all' && c.target !== targetFilter) return false;
        if (deptFilter !== 'all' && c.department !== deptFilter) return false;
        if (ownerFilterKey && ownerComparisonKey(c.owner) !== ownerFilterKey) return false;
        if (budgetFilter === 'paid' && !hasPaidBudget(c.budget)) return false;
        if (budgetFilter === 'free' && hasPaidBudget(c.budget)) return false;
        return true;
      })
      .sort(compareCampaignsChronologically);
  }, [campaigns, monthFilter, targetFilter, deptFilter, ownerFilter, budgetFilter]);

  const { paidCount, freeCount } = useMemo(() => {
    let paid = 0;
    for (const c of campaigns) {
      if (hasPaidBudget(c.budget)) paid++;
    }
    return { paidCount: paid, freeCount: campaigns.length - paid };
  }, [campaigns]);

  const hasFilters =
    monthFilter !== 'all' ||
    targetFilter !== 'all' ||
    deptFilter !== 'all' ||
    ownerFilter !== 'all' ||
    budgetFilter !== 'all';

  const resetFilters = () => {
    setMonthFilter('all');
    setTargetFilter('all');
    setDeptFilter('all');
    setOwnerFilter('all');
    setBudgetFilter('all');
  };

  return (
    <div className="space-y-5">
      {/* Header + Filter & Actions Toolbar */}
      <div className="bg-white border border-[#E5DFD3] rounded-xl p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#EFEAE0]">
          <div>
            <p className="text-xs font-medium text-[#8F6D2E] mb-1">
              Рекламна програма Landmark Creek Hotel
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#132238]">
              {selectedYear === 'all'
                ? 'Рекламни кампании'
                : `Рекламни кампании ${selectedYear}`}
            </h2>
            <p className="text-xs text-[#5A6577] mt-1">
              Пълен регистър на планираните и активните кампании по обекти, канали, периоди и
              бюджети
            </p>
          </div>
          <p className="text-sm text-[#5A6577] shrink-0">
            Общо{' '}
            <span className="font-mono tabular-nums font-semibold text-[#132238]">
              {campaigns.length}
            </span>{' '}
            {campaigns.length === 1 ? 'кампания' : 'кампании'}{' '}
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

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Филтър по месец"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="text-xs font-medium bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-2.5 py-2 text-[#132238] focus:outline-none focus:border-[#B8924A] cursor-pointer"
          >
            <option value="all">Месеци</option>
            {MONTHS_BG.map((m) => (
              <option key={m.number} value={String(m.number)}>
                {m.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Филтър по обект"
            value={targetFilter}
            onChange={(e) => setTargetFilter(e.target.value)}
            className="text-xs font-medium bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-2.5 py-2 text-[#132238] focus:outline-none focus:border-[#B8924A] cursor-pointer"
          >
            <option value="all">Обекти</option>
            {CAMPAIGN_TARGETS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            aria-label="Филтър по отдел"
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="text-xs font-medium bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-2.5 py-2 text-[#132238] focus:outline-none focus:border-[#B8924A] cursor-pointer"
          >
            <option value="all">Отдели</option>
            {DEPARTMENTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            aria-label="Филтър по отговорник"
            value={ownerFilter}
            onChange={(e) => setOwnerFilter(e.target.value)}
            className="text-xs font-medium bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-2.5 py-2 text-[#132238] focus:outline-none focus:border-[#B8924A] cursor-pointer"
          >
            <option value="all">Отговорници</option>
            {uniqueOwners.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>

          <select
            aria-label="Филтър по бюджет"
            value={budgetFilter}
            onChange={(e) => setBudgetFilter(e.target.value as 'all' | 'paid' | 'free')}
            className="text-xs font-medium bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-2.5 py-2 text-[#132238] focus:outline-none focus:border-[#B8924A] cursor-pointer"
          >
            <option value="all">Бюджети</option>
            <option value="paid">Платени</option>
            <option value="free">Безплатни</option>
          </select>

          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8F6D2E] hover:text-[#132238] px-2.5 py-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Изчисти
            </button>
          )}
        </div>
        </div>
      </div>

      {/* Results count */}
      <div className="flex items-center justify-between text-xs text-[#5A6577] px-1">
        <span>
          Показани{' '}
          <strong className="font-mono tabular-nums text-[#132238]">{filtered.length}</strong> от{' '}
          <strong className="font-mono tabular-nums text-[#132238]">{campaigns.length}</strong>{' '}
          кампании
        </span>
        <span>Кликнете върху ред за пълна редакция и бележки</span>
      </div>

      {/* High-density data table */}
      <div className="bg-white border border-[#E5DFD3] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="bg-[#FAF8F4] border-b border-[#E5DFD3] text-[12.5px] font-semibold text-[#5A6577]">
                <th className="py-3.5 pl-3.5 pr-2 w-[70px]">Месец</th>
                <th className="py-3.5 px-2.5 min-w-[180px]">Кампания / Събитие</th>
                <th className="py-3.5 px-2.5 w-[100px]">Обект / Дата</th>
                <th className="py-3.5 px-2.5 w-[132px]">Отговорник / Срок</th>
                <th className="py-3.5 px-2.5 w-[112px]">Канали</th>
                <th className="py-3.5 px-2.5 w-[114px]">Кампания</th>
                <th className="py-3.5 pl-2 pr-3.5 w-[102px] text-right">Бюджет</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEAE0] text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-14 text-center">
                    <p className="text-sm text-[#5A6577] mb-3">
                      {campaigns.length === 0
                        ? 'Рекламният календар е празен.'
                        : 'Няма кампании, отговарящи на избраните филтри.'}
                    </p>
                    {campaigns.length === 0 && (
                      <div className="flex flex-wrap items-center justify-center gap-2.5">
                        <button
                          type="button"
                          onClick={onCreateCampaign}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#132238] hover:bg-[#1E3352] rounded-lg transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Добави първа кампания
                        </button>
                        {totalAllCampaigns > 0 && (
                          <button
                            type="button"
                            onClick={onOpenCopyFromYear}
                            disabled={copyingFromYear}
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#8F6D2E] bg-[#FAF4E8] hover:bg-[#F3E8D0] border border-[#E3D1AE] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            Копирай от
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ) : (
                filtered.map((c) => {
                  const monthMeta = MONTHS_BG[c.month - 1];
                  const isPaid = hasPaidBudget(c.budget);
                  const adDays = isPaid
                    ? getCampaignDurationDays(c.launchDate, c.campaignEndDate)
                    : null;

                  return (
                    <tr
                      key={c.id}
                      onClick={() => onSelectCampaign(c)}
                      className="hover:bg-[#FAF8F4] transition-colors cursor-pointer align-middle"
                    >
                      <td
                        className="py-3 pl-3.5 pr-2 whitespace-nowrap"
                        title={`${monthMeta?.name || ''} ${c.year}`.trim()}
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: monthMeta?.accentHex || '#132238' }}
                            aria-hidden="true"
                          />
                          <span className="font-medium text-[#132238]">{monthMeta?.short}</span>
                        </div>
                      </td>

                      <td className="py-3.5 px-2.5">
                        <p className="font-medium text-[#132238] leading-snug">{c.title}</p>
                        {c.goal && (
                          <p className="text-[12px] text-[#5A6577] line-clamp-1 mt-0.5">{c.goal}</p>
                        )}
                        {(c.completed || c.approved) && (
                          <div className="flex flex-wrap items-center gap-3 mt-1">
                            {c.completed && (
                              <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#111111]">
                                <Check className="w-3.5 h-3.5" />
                                Изпълнено
                              </span>
                            )}
                            {c.approved && (
                              <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#1E7A55]">
                                <CheckCheck className="w-3.5 h-3.5" />
                                Одобрено
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-2.5 whitespace-nowrap text-[#132238]">
                        <p className="font-medium">
                          {c.target || <span className="font-normal text-[#8E96A4]">—</span>}
                        </p>
                        {c.eventDate && (
                          <p className="font-mono tabular-nums text-[12px] text-[#5A6577] mt-0.5">
                            {formatBgDate(c.eventDate)}
                          </p>
                        )}
                      </td>

                      <td className="py-3.5 px-2.5 whitespace-nowrap">
                        <p className="font-medium text-[#132238] truncate max-w-[145px]">
                          {c.owner || <span className="font-normal text-[#8E96A4]">—</span>}
                        </p>
                        {c.launchDate && (
                          <p className="font-mono tabular-nums text-[12px] text-[#8F6D2E] mt-0.5">
                            <span className="font-sans text-[11.5px] text-[#7A8494] mr-1">срок:</span>
                            {formatBgDate(getReadinessDeadlineIso(c.launchDate))}
                          </p>
                        )}
                      </td>

                      <td className="py-3.5 px-2.5 text-[#5A6577]">
                        <span className="line-clamp-2 leading-relaxed">
                          {c.channels.length > 0 ? c.channels.join(' · ') : '—'}
                        </span>
                      </td>

                      <td className="py-3.5 px-2.5 whitespace-nowrap">
                        <div className="space-y-0.5 font-mono tabular-nums text-[12px]">
                          <p className="text-[#132238]">
                            <span className="font-sans text-[11.5px] text-[#7A8494] inline-block w-5">от:</span>
                            {formatBgDate(c.launchDate)}
                          </p>
                          <p className="text-[#5A6577]">
                            <span className="font-sans text-[11.5px] text-[#7A8494] inline-block w-5">до:</span>
                            {formatBgDate(c.campaignEndDate)}
                          </p>
                        </div>
                      </td>

                      <td className="py-3.5 pl-2 pr-3.5 whitespace-nowrap text-right">
                        {isPaid ? (
                          <div className="space-y-0.5">
                            <p className="font-mono tabular-nums font-medium text-[#8F6D2E]">
                              {formatBudgetEur(c.budget)}
                            </p>
                            {adDays !== null && (
                              <p className="text-[12px] text-[#5A6577]">
                                {adDays} {adDays === 1 ? 'ден' : 'дни'}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="text-[#8E96A4]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
