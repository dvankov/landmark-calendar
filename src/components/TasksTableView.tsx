import { useMemo, useState } from 'react';
import { Check, CheckCheck, Plus, Repeat, RotateCcw } from 'lucide-react';
import {
  DEPARTMENTS,
  MONTHS_BG,
  formatBgDate,
  normalizeOwnerName,
  ownerComparisonKey,
  type HotelTask,
} from '../types/campaign';

interface TasksTableViewProps {
  tasks: HotelTask[];
  ownerOptions: string[];
  onSelectTask: (task: HotelTask) => void;
  onCreateTask: () => void;
}

export function TasksTableView({
  tasks,
  ownerOptions,
  onSelectTask,
  onCreateTask,
}: TasksTableViewProps) {
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [deptFilter, setDeptFilter] = useState<string>('all');
  const [ownerFilter, setOwnerFilter] = useState<string>('all');

  const uniqueOwners = useMemo(() => {
    const byKey = new Map<string, string>();
    for (const o of ownerOptions) {
      const clean = normalizeOwnerName(o);
      if (clean) byKey.set(ownerComparisonKey(clean), clean);
    }
    for (const t of tasks) {
      const clean = normalizeOwnerName(t.owner);
      if (clean) {
        const key = ownerComparisonKey(clean);
        if (!byKey.has(key)) byKey.set(key, clean);
      }
    }
    return Array.from(byKey.values()).sort((a, b) => a.localeCompare(b, 'bg'));
  }, [tasks, ownerOptions]);

  const filtered = useMemo(() => {
    const ownerFilterKey = ownerFilter !== 'all' ? ownerComparisonKey(ownerFilter) : '';
    return tasks.filter((t) => {
      if (monthFilter !== 'all' && String(t.month) !== monthFilter) return false;
      if (deptFilter !== 'all' && t.department !== deptFilter) return false;
      if (ownerFilterKey && ownerComparisonKey(t.owner) !== ownerFilterKey) return false;
      return true;
    });
  }, [tasks, monthFilter, deptFilter, ownerFilter]);

  const hasFilters =
    monthFilter !== 'all' || deptFilter !== 'all' || ownerFilter !== 'all';

  const resetFilters = () => {
    setMonthFilter('all');
    setDeptFilter('all');
    setOwnerFilter('all');
  };

  return (
    <div className="space-y-5">
      {/* Filter & Actions Toolbar */}
      <div className="bg-white border border-[#E5DFD3] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Филтър по месец"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="text-xs font-medium bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3 py-2 text-[#132238] focus:outline-none focus:border-[#B8924A] cursor-pointer"
          >
            <option value="all">Месеци</option>
            {MONTHS_BG.map((m) => (
              <option key={m.number} value={String(m.number)}>
                {m.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Филтър по отдел"
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="text-xs font-medium bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3 py-2 text-[#132238] focus:outline-none focus:border-[#B8924A] cursor-pointer"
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
            className="text-xs font-medium bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3 py-2 text-[#132238] focus:outline-none focus:border-[#B8924A] cursor-pointer"
          >
            <option value="all">Отговорници</option>
            {uniqueOwners.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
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

      {/* Results count */}
      <div className="flex items-center justify-between text-xs text-[#5A6577] px-1">
        <span>
          Показани{' '}
          <strong className="font-mono tabular-nums text-[#132238]">{filtered.length}</strong> от{' '}
          <strong className="font-mono tabular-nums text-[#132238]">{tasks.length}</strong>{' '}
          {tasks.length === 1 ? 'задача' : 'задачи'}
        </span>
        <span>Кликнете върху ред за редакция, подетапи и бележки</span>
      </div>

      {/* High-density hotel tasks table */}
      <div className="bg-white border border-[#E5DFD3] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="bg-[#FAF8F4] border-b border-[#E5DFD3] text-[12.5px] font-semibold text-[#5A6577]">
                <th className="py-3.5 pl-3.5 pr-2 w-[78px]">Месец</th>
                <th className="py-3.5 px-2.5 min-w-[180px]">Задача</th>
                <th className="py-3.5 px-2.5 w-[156px]">Отдел / Отговорник</th>
                <th className="py-3.5 px-2.5 w-[112px]">Подетапи</th>
                <th className="py-3.5 px-2.5 w-[112px]">Влиза в сила</th>
                <th className="py-3.5 pl-2.5 pr-3.5 min-w-[140px]">Бележки за екипа</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEAE0] text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-14 text-center">
                    <p className="text-sm text-[#5A6577] mb-3">
                      {tasks.length === 0
                        ? 'Все още няма добавени задачи за избрания период.'
                        : 'Няма задачи, отговарящи на избраните филтри.'}
                    </p>
                    {tasks.length === 0 && (
                      <button
                        type="button"
                        onClick={onCreateTask}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#132238] hover:bg-[#1E3352] rounded-lg transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Добави първа задача
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filtered.map((t) => {
                  const monthMeta = MONTHS_BG[t.month - 1];
                  const stages = t.stages || [];
                  const doneCount = stages.filter((s) => s.done).length;
                  const allDone = stages.length > 0 && doneCount === stages.length;

                  return (
                    <tr
                      key={t.id}
                      onClick={() => onSelectTask(t)}
                      className="hover:bg-[#FAF8F4] transition-colors cursor-pointer align-middle"
                    >
                      <td
                        className="py-3 pl-3.5 pr-2 whitespace-nowrap"
                        title={`${monthMeta?.name || ''} ${t.year}`.trim()}
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: monthMeta?.accentHex || '#132238' }}
                            aria-hidden="true"
                          />
                          <span className="font-medium text-[#132238]">{monthMeta?.short}</span>
                        </div>
                        {t.recurringYearly && (
                          <p className="inline-flex items-center gap-1 text-[12px] font-medium text-[#8F6D2E] mt-1">
                            <Repeat className="w-3.5 h-3.5" />
                            Ежегодно
                          </p>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <p className="font-medium text-[#132238] leading-snug">{t.title}</p>
                        {t.goal && (
                          <p className="text-[12.5px] text-[#5A6577] line-clamp-1 mt-0.5">{t.goal}</p>
                        )}
                        {(t.completed || t.approved) && (
                          <div className="flex flex-wrap items-center gap-3 mt-1">
                            {t.completed && (
                              <span className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#111111]">
                                <Check className="w-3.5 h-3.5" />
                                Изпълнено
                              </span>
                            )}
                            {t.approved && (
                              <span className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#1E7A55]">
                                <CheckCheck className="w-3.5 h-3.5" />
                                Одобрено
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <p className="font-medium text-[#132238] truncate">{t.department}</p>
                        {t.owner && (
                          <p className="text-[12.5px] text-[#5A6577] truncate mt-0.5">{t.owner}</p>
                        )}
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        {stages.length === 0 ? (
                          <span className="text-[#8E96A4]">—</span>
                        ) : (
                          <span
                            className={`font-mono tabular-nums text-[12.5px] font-medium ${
                              allDone ? 'text-[#1E7A55]' : 'text-[#132238]'
                            }`}
                          >
                            {doneCount}/{stages.length} готови
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap font-mono tabular-nums font-medium text-[#132238]">
                        {formatBgDate(t.taskDate)}
                      </td>

                      <td className="py-3 px-4 text-[#5A6577]">
                        {t.notes ? (
                          <span className="line-clamp-2 leading-relaxed">{t.notes}</span>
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
