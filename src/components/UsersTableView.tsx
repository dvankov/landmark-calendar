import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  KeyRound,
  Plus,
  RotateCcw,
  Shield,
  UserX,
} from 'lucide-react';
import {
  DEPARTMENTS,
  STAFF_ROLES,
  formatBgDate,
  type StaffMember,
  type StaffRole,
} from '../types/campaign';

interface UsersTableViewProps {
  members: StaffMember[];
  totalActiveCount: number;
  onSelectMember: (member: StaffMember) => void;
  onCreateMember: () => void;
  onStartHandover: (fromMember?: StaffMember) => void;
}

type ProfileStatusFilter = 'all' | 'active' | 'inactive';

const ROLE_TEXT_CLASS: Record<StaffRole, string> = {
  Управител: 'text-[#8F6D2E] font-semibold',
  Мениджър: 'text-[#132238] font-medium',
  Служител: 'text-[#5A6577] font-medium',
};

export function UsersTableView({
  members,
  totalActiveCount,
  onSelectMember,
  onCreateMember,
  onStartHandover,
}: UsersTableViewProps) {
  const [statusFilter, setStatusFilter] = useState<ProfileStatusFilter>('all');
  const [deptFilter, setDeptFilter] = useState<string>('all');
  const [roleFilter, setRoleFilter] = useState<string>('all');

  const activeMembers = useMemo(
    () => members.filter((m) => m.isActive !== false),
    [members]
  );

  const inactiveMembers = useMemo(
    () => members.filter((m) => m.isActive === false),
    [members]
  );

  const filtered = useMemo(() => {
    const list = members.filter((m) => {
      const isActive = m.isActive !== false;
      if (statusFilter === 'active' && !isActive) return false;
      if (statusFilter === 'inactive' && isActive) return false;
      if (deptFilter !== 'all' && m.department !== deptFilter) return false;
      if (roleFilter !== 'all' && m.role !== roleFilter) return false;
      return true;
    });

    if (statusFilter === 'all') {
      return [...list].sort((a, b) => {
        const aInactive = a.isActive === false ? 1 : 0;
        const bInactive = b.isActive === false ? 1 : 0;
        return aInactive - bInactive;
      });
    }

    return list;
  }, [members, statusFilter, deptFilter, roleFilter]);

  const hasFilters =
    statusFilter !== 'all' || deptFilter !== 'all' || roleFilter !== 'all';
  const inactiveLoginCount = useMemo(
    () => activeMembers.filter((m) => !m.authUid).length,
    [activeMembers]
  );

  const resetFilters = () => {
    setStatusFilter('all');
    setDeptFilter('all');
    setRoleFilter('all');
  };

  return (
    <div className="space-y-5">
      {/* Filters + Actions Toolbar */}
      <div className="bg-white border border-[#E5DFD3] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Филтър по статус"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as ProfileStatusFilter)}
            className="text-xs font-medium bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3 py-2 text-[#132238] focus:outline-none focus:border-[#B8924A] cursor-pointer"
          >
            <option value="all">Статуси</option>
            <option value="active">Активни ({activeMembers.length})</option>
            <option value="inactive">Неактивни ({inactiveMembers.length})</option>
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
            aria-label="Филтър по права"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="text-xs font-medium bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3 py-2 text-[#132238] focus:outline-none focus:border-[#B8924A] cursor-pointer"
          >
            <option value="all">Права</option>
            {STAFF_ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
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

        <div className="flex items-center gap-2 shrink-0">
          {totalActiveCount >= 1 && (
            <button
              type="button"
              onClick={() => onStartHandover()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#8F6D2E] bg-[#FAF3E0] hover:bg-[#F3E7C8] border border-[#DFC68E] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              Прехвърли
            </button>
          )}
          <button
            type="button"
            onClick={onCreateMember}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#132238] hover:bg-[#1E3352] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Нов потребител
          </button>
        </div>
      </div>

      {statusFilter !== 'inactive' && inactiveLoginCount > 0 && (
        <div className="bg-[#FEF6E8] border border-[#F0D39E] rounded-xl px-4 py-3 flex items-start gap-3 text-xs text-[#8F4D0F]">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#C27815]" />
          <p className="leading-relaxed">
            <strong className="font-semibold text-[#132238]">
              {inactiveLoginCount}{' '}
              {inactiveLoginCount === 1 ? 'потребител няма' : 'потребители нямат'} активиран профил
              за вход.
            </strong>{' '}
            Кликнете върху реда с червен статус „Неактивен логин“, въведете парола и запазете, за
            да могат да влизат в системата.
          </p>
        </div>
      )}

      {statusFilter === 'inactive' && (
        <div className="bg-[#FAF8F4] border border-[#E5DFD3] rounded-xl px-4 py-3 flex items-start gap-3 text-xs text-[#5A6577]">
          <UserX className="w-4 h-4 shrink-0 mt-0.5 text-[#8F6D2E]" />
          <p className="leading-relaxed">
            Тук се съхраняват профилите на напусналите служители. Имената им се запазват в
            историята на миналите кампании и задачи, но нямат достъп за вход в системата и не се
            появяват при създаване на нови записи.
          </p>
        </div>
      )}

      {/* Results count */}
      <div className="flex items-center justify-between text-xs text-[#5A6577] px-1">
        <span>
          Показани{' '}
          <strong className="font-mono tabular-nums text-[#132238]">{filtered.length}</strong> от{' '}
          <strong className="font-mono tabular-nums text-[#132238]">{members.length}</strong>{' '}
          {members.length === 1 ? 'потребител' : 'потребители'}
        </span>
        <span>
          {statusFilter === 'inactive'
            ? 'Кликнете върху ред за преглед или възстановяване на профила'
            : 'Кликнете върху ред за редакция'}
        </span>
      </div>

      {/* Staff Directory Table */}
      <div className="bg-white border border-[#E5DFD3] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[820px]">
            <thead>
              <tr className="bg-[#FAF8F4] border-b border-[#E5DFD3] text-[13px] font-semibold text-[#5A6577]">
                <th className="py-3.5 px-4 min-w-[170px]">Двете имена</th>
                <th className="py-3.5 px-3 w-32">Отдел</th>
                <th className="py-3.5 px-3 w-32">Права</th>
                <th className="py-3.5 px-3 min-w-[180px]">Мейл за известяване</th>
                <th className="py-3.5 px-3 w-36">Телефон</th>
                <th className="py-3.5 px-4 w-52">
                  {statusFilter === 'inactive' ? 'Прехвърляне / Статус' : 'Логин / Парола'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEAE0] text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-14 text-center">
                    <p className="text-sm text-[#5A6577] mb-3">
                      {members.length === 0
                        ? 'Все още няма добавени потребители.'
                        : statusFilter === 'inactive' && inactiveMembers.length === 0
                          ? 'Няма неактивни профили.'
                          : 'Няма потребители, отговарящи на избраните филтри.'}
                    </p>
                    {members.length === 0 && (
                      <button
                        type="button"
                        onClick={onCreateMember}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#132238] hover:bg-[#1E3352] rounded-lg transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Добави първи потребител
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filtered.map((m) => {
                  const isInactive = m.isActive === false;
                  return (
                    <tr
                      key={m.id}
                      onClick={() => onSelectMember(m)}
                      className="hover:bg-[#FAF8F4] transition-colors cursor-pointer align-middle"
                    >
                      <td className="py-3 px-4">
                        <p
                          className={`font-medium leading-snug ${
                            isInactive ? 'text-[#5A6577]' : 'text-[#132238]'
                          }`}
                        >
                          {m.fullName}
                        </p>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap text-[#132238]">
                        {m.department}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs ${ROLE_TEXT_CLASS[m.role]}`}
                        >
                          <Shield className="w-3.5 h-3.5 shrink-0" />
                          {m.role}
                        </span>
                      </td>

                      <td className="py-3 px-3 text-[#132238]">
                        {m.email1 ? (
                          <span className="truncate block max-w-[220px]">{m.email1}</span>
                        ) : (
                          <span className="text-[#8E96A4]">—</span>
                        )}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap font-mono tabular-nums text-[#132238]">
                        {m.phone || <span className="font-sans text-[#8E96A4]">—</span>}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        {isInactive ? (
                          <div>
                            <p className="text-[12px] font-medium text-[#8F6D2E]">
                              Неактивен
                              {m.deactivatedAt ? ` от ${formatBgDate(m.deactivatedAt)}` : ''}
                            </p>
                            {m.handedOverToName ? (
                              <p className="text-[11.5px] text-[#5A6577] mt-0.5 truncate max-w-[200px]">
                                Към: <span className="text-[#132238]">{m.handedOverToName}</span>
                              </p>
                            ) : (
                              <p className="text-[11.5px] text-[#8E96A4] mt-0.5">Спрян достъп</p>
                            )}
                          </div>
                        ) : (
                          <>
                            <p className="font-mono text-[#132238] truncate max-w-[180px]">
                              {m.username}
                            </p>
                            {m.authUid ? (
                              m.mustChangePassword ? (
                                <p className="inline-flex items-center gap-1 text-[12.5px] mt-0.5 text-[#C27815]">
                                  <KeyRound className="w-3.5 h-3.5 shrink-0" />
                                  Временна парола
                                </p>
                              ) : (
                                <p className="inline-flex items-center gap-1 text-[12.5px] mt-0.5 text-[#1E7A55]">
                                  <KeyRound className="w-3.5 h-3.5 shrink-0" />
                                  Активен логин
                                </p>
                              )
                            ) : m.hasPassword ? (
                              <p className="inline-flex items-center gap-1 text-[12.5px] font-medium mt-0.5 text-[#B4343B]">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                Неактивен логин
                              </p>
                            ) : (
                              <p className="inline-flex items-center gap-1 text-[12.5px] mt-0.5 text-[#8E96A4]">
                                <KeyRound className="w-3.5 h-3.5 shrink-0" />
                                Без парола
                              </p>
                            )}
                          </>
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
