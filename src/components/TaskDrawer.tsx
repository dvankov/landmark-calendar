import { useEffect, useState } from 'react';
import { Check, CheckCheck, Loader2, Plus, Repeat, Save, Trash2, X } from 'lucide-react';
import {
  DEPARTMENTS,
  deriveMonthYearFromDate,
  getTodayIso,
  normalizeDepartment,
  ownerComparisonKey,
  type HotelTask,
  type HotelTaskInput,
  type TaskStage,
} from '../types/campaign';
import { BgDateInput } from './BgDateInput';
import type { OwnerOption } from './CampaignDrawer';

interface TaskDrawerProps {
  open: boolean;
  task: HotelTask | null; // null = create mode
  defaultYear: number;
  defaultMonth: number;
  ownerOptions: OwnerOption[];
  onClose: () => void;
  onSave: (input: HotelTaskInput, existingId?: string) => Promise<void>;
  onDelete?: (taskId: string) => Promise<void>;
}

function makeStageId(): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `st-${Date.now().toString(36)}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function buildEmptyTaskForm(defaultYear: number, defaultMonth: number): HotelTaskInput {
  const todayIso = getTodayIso();
  const todayYear = Number(todayIso.slice(0, 4));
  const initialDate =
    todayYear === defaultYear
      ? todayIso
      : `${defaultYear}-${String(defaultMonth).padStart(2, '0')}-01`;
  const derived = deriveMonthYearFromDate(initialDate, defaultMonth, defaultYear);
  return {
    visibility: 'team',
    month: derived.month,
    year: derived.year,
    title: '',
    goal: '',
    department: DEPARTMENTS[0],
    owner: '',
    taskDate: initialDate,
    recurringYearly: false,
    stages: [],
    completed: false,
    approved: false,
    notes: '',
  };
}

export function TaskDrawer({
  open,
  task,
  defaultYear,
  defaultMonth,
  ownerOptions,
  onClose,
  onSave,
  onDelete,
}: TaskDrawerProps) {
  const [form, setForm] = useState<HotelTaskInput>(() =>
    buildEmptyTaskForm(defaultYear, defaultMonth)
  );
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setConfirmDelete(false);
    if (task) {
      setForm({
        visibility: task.visibility,
        month: task.month,
        year: task.year,
        title: task.title,
        goal: task.goal,
        department: normalizeDepartment(task.department),
        owner: task.owner,
        taskDate: task.taskDate,
        recurringYearly: Boolean(task.recurringYearly),
        stages: (task.stages || []).map((st) => ({ ...st })),
        completed: Boolean(task.completed) && (task.stages || []).every((st) => st.done),
        approved: Boolean(task.approved),
        notes: task.notes,
      });
    } else {
      setForm(buildEmptyTaskForm(defaultYear, defaultMonth));
    }
  }, [open, task, defaultYear, defaultMonth]);

  if (!open) return null;

  const handleAddStage = () => {
    if (form.stages.length >= 20) return;
    const nextStage: TaskStage = {
      id: makeStageId(),
      title: '',
      dueDate: '',
      done: false,
    };
    setForm((prev) => ({
      ...prev,
      stages: [...prev.stages, nextStage],
      completed: false,
    }));
  };

  const handleUpdateStage = (stageId: string, patch: Partial<TaskStage>) => {
    setForm((prev) => {
      const nextStages = prev.stages.map((st) =>
        st.id === stageId ? { ...st, ...patch } : st
      );
      const hasIncomplete = nextStages.some((st) => !st.done);
      return {
        ...prev,
        stages: nextStages,
        completed: hasIncomplete ? false : prev.completed,
      };
    });
  };

  const handleRemoveStage = (stageId: string) => {
    setForm((prev) => ({
      ...prev,
      stages: prev.stages.filter((st) => st.id !== stageId),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setError('Моля, въведете наименование на задачата.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const derived = deriveMonthYearFromDate(form.taskDate, form.month, form.year);
      await onSave({ ...form, ...derived }, task?.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Грешка при запис на задачата.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!task || !onDelete) return;
    setSaving(true);
    try {
      await onDelete(task.id);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const completedCount = form.stages.filter((s) => s.done).length;
  const hasIncompleteStages = form.stages.some((s) => !s.done);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-[#0D1829]/45 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-drawer-title"
        className="relative z-10 w-full max-w-2xl bg-[#FAF8F4] h-full shadow-2xl border-l border-[#E5DFD3] flex flex-col"
      >
        {/* Header */}
        <div className="px-6 py-5 bg-white border-b border-[#E5DFD3] flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#8F6D2E]">
              {task ? 'Редакция на задача' : 'Нова задача за хотела'}
            </p>
            <h2
              id="task-drawer-title"
              className="font-display text-2xl font-semibold text-[#132238] mt-0.5 leading-tight"
            >
              {task ? task.title : 'Добавяне в календара със задачи'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Затвори панела"
            className="p-2 text-[#5A6577] hover:text-[#132238] hover:bg-[#FAF8F4] rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
          {error && (
            <div className="text-xs text-[#B4343B] bg-[#FDF0F0] border border-[#EBBEC0] rounded-lg px-4 py-3">
              {error}
            </div>
          )}

          {/* Core Task Details Card */}
          <div className="bg-white border border-[#E5DFD3] rounded-xl p-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#132238] mb-1.5">
                Задача *
              </label>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                <input
                  type="text"
                  required
                  maxLength={200}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Напр. Лятно меню в ресторанта"
                  className="flex-1 min-w-0 text-sm bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3.5 py-2.5 text-[#132238] focus:outline-none focus:border-[#B8924A]"
                />
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={hasIncompleteStages}
                    title={
                      hasIncompleteStages
                        ? 'Отбележете всички подетапи като готови, за да маркирате задачата като изпълнена.'
                        : undefined
                    }
                    onClick={() => {
                      if (hasIncompleteStages) return;
                      setForm((prev) => ({ ...prev, completed: !prev.completed }));
                    }}
                    aria-pressed={form.completed}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      hasIncompleteStages
                        ? 'bg-[#FAF8F4] text-[#8E96A4] border-[#E5DFD3] opacity-55 cursor-not-allowed'
                        : form.completed
                          ? 'bg-[#111111] text-white border-[#111111] cursor-pointer'
                          : 'bg-[#FAF8F4] text-[#5A6577] border-[#E5DFD3] hover:text-[#132238] cursor-pointer'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    Изпълнено
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, approved: !prev.approved }))}
                    aria-pressed={form.approved}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                      form.approved
                        ? 'bg-[#1E7A55] text-white border-[#1E7A55]'
                        : 'bg-[#FAF8F4] text-[#5A6577] border-[#E5DFD3] hover:text-[#132238]'
                    }`}
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    Одобрено
                  </button>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#132238] mb-1.5">
                Цел на задачата
              </label>
              <textarea
                rows={2}
                maxLength={600}
                value={form.goal}
                onChange={(e) => setForm({ ...form, goal: e.target.value })}
                placeholder="Какъв резултат трябва да постигне екипът?"
                className="w-full text-xs bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3.5 py-2.5 text-[#132238] focus:outline-none focus:border-[#B8924A]"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#132238] mb-1.5">
                  Отдел
                </label>
                <select
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                  className="w-full text-xs bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3 py-2.5 text-[#132238] focus:outline-none focus:border-[#B8924A]"
                >
                  {DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#132238] mb-1.5">
                  Отговорник
                </label>
                {(() => {
                  const matchedOwner = form.owner
                    ? ownerOptions.find(
                        (o) => ownerComparisonKey(o.fullName) === ownerComparisonKey(form.owner)
                      )
                    : undefined;
                  const selectValue = matchedOwner ? matchedOwner.fullName : form.owner;
                  return (
                    <select
                      value={selectValue}
                      onChange={(e) => setForm({ ...form, owner: e.target.value })}
                      className="w-full text-xs bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3 py-2.5 text-[#132238] focus:outline-none focus:border-[#B8924A]"
                    >
                      <option value="">— Изберете —</option>
                      {form.owner && !matchedOwner && (
                        <option value={form.owner}>{form.owner}</option>
                      )}
                      {ownerOptions.map((o) => (
                        <option key={o.fullName} value={o.fullName}>
                          {o.fullName}
                        </option>
                      ))}
                    </select>
                  );
                })()}
                {ownerOptions.length === 0 && (
                  <p className="text-[12.5px] text-[#7A8494] mt-1">
                    Добавете хора в раздел „Потребители“.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Target Effective Date + Annual Recurrence */}
          <div className="bg-white border border-[#E5DFD3] rounded-xl p-5 space-y-4">
            <div>
              <h3 className="text-xs font-semibold text-[#132238]">
                Влиза в сила / Крайна дата (дд.мм.гггг)
              </h3>
              <p className="text-[12.5px] text-[#5A6577] mt-0.5">
                Основната дата, на която задачата трябва да е напълно завършена и въведена.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-4 items-center">
              <BgDateInput
                ariaLabel="Влиза в сила / Крайна дата"
                value={form.taskDate}
                onChange={(nextDate) => {
                  if (/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
                    const [y, m] = nextDate.split('-').map(Number);
                    setForm({ ...form, taskDate: nextDate, year: y, month: m });
                  } else {
                    setForm({ ...form, taskDate: nextDate });
                  }
                }}
              />

              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form.recurringYearly}
                  onChange={(e) => setForm({ ...form, recurringYearly: e.target.checked })}
                  className="mt-0.5 h-4 w-4 rounded border-[#C5BEB0] accent-[#132238] cursor-pointer shrink-0"
                />
                <span className="text-xs text-[#132238] leading-snug">
                  <span className="font-medium inline-flex items-center gap-1.5">
                    <Repeat className="w-3.5 h-3.5 text-[#8F6D2E]" />
                    Повтаря се всяка година
                  </span>
                  <span className="block text-[12.5px] text-[#5A6577] mt-0.5">
                    Автоматично прехвърля задачата и подетапите за следващата година.
                  </span>
                </span>
              </label>
            </div>
          </div>

          {/* Sub-stages / Milestones Card */}
          <div className="bg-white border border-[#E5DFD3] rounded-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-semibold text-[#132238]">
                    Подетапи
                  </h3>
                  {form.stages.length > 0 && (
                    <span className="font-mono tabular-nums text-[12.5px] font-medium text-[#8F6D2E]">
                      {completedCount}/{form.stages.length} готови
                    </span>
                  )}
                </div>
                <p className="text-[12.5px] text-[#5A6577] mt-0.5">
                  Разбийте по-големи задачи на последователни стъпки (подготовка, дегустация,
                  одобрение, печат).
                </p>
              </div>

              <button
                type="button"
                onClick={handleAddStage}
                disabled={form.stages.length >= 20}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#132238] bg-[#FAF8F4] hover:bg-[#F3EFE7] border border-[#E5DFD3] rounded-lg transition-colors cursor-pointer whitespace-nowrap disabled:opacity-40 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Добави етап
              </button>
            </div>

            {form.stages.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#DDD5C7] bg-[#FAF8F4]/70 px-4 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-[#5A6577]">
                  Няма добавени подетапи. Добавете стъпки, ако задачата започва по-рано и минава
                  през одобрение.
                </p>
                <button
                  type="button"
                  onClick={handleAddStage}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8F6D2E] hover:text-[#132238] transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Добави първи етап
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {form.stages.map((stage, idx) => (
                  <div
                    key={stage.id}
                    className={`flex items-center gap-2.5 p-2.5 rounded-lg border transition-colors ${
                      stage.done
                        ? 'bg-[#FAF8F4]/60 border-[#EFEAE0]'
                        : 'bg-[#FAF8F4] border-[#E5DFD3]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={stage.done}
                      onChange={(e) =>
                        handleUpdateStage(stage.id, { done: e.target.checked })
                      }
                      aria-label={`Отбележи етап ${idx + 1} като готов`}
                      className="h-4 w-4 rounded border-[#C5BEB0] accent-[#1E7A55] cursor-pointer shrink-0"
                    />
                    <span className="font-mono tabular-nums text-[12.5px] text-[#8E96A4] w-5 shrink-0">
                      {idx + 1}.
                    </span>
                    <input
                      type="text"
                      maxLength={160}
                      value={stage.title}
                      onChange={(e) =>
                        handleUpdateStage(stage.id, { title: e.target.value })
                      }
                      placeholder={
                        idx === 0
                          ? 'Напр. Рецепти и калкулации'
                          : idx === 1
                            ? 'Напр. Дегустация и одобрение'
                            : 'Наименование на етапа...'
                      }
                      className={`flex-1 min-w-0 text-xs bg-white border border-[#E5DFD3] rounded-lg px-2.5 py-2 focus:outline-none focus:border-[#B8924A] ${
                        stage.done ? 'line-through text-[#7A8494]' : 'text-[#132238]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveStage(stage.id)}
                      aria-label="Премахни етапа"
                      title="Премахни етапа"
                      className="p-1.5 text-[#7A8494] hover:text-[#B4343B] hover:bg-[#FDF0F0] rounded-lg transition-colors cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Team Notes Card */}
          <div className="bg-white border border-[#E5DFD3] rounded-xl p-5 space-y-3">
            <div>
              <label className="block text-xs font-semibold text-[#132238] mb-1.5">
                Бележки за екипа
              </label>
              <textarea
                rows={3}
                maxLength={1000}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Допълнителни инструкции, ресурси, координация между отделите..."
                className="w-full text-xs bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3.5 py-2.5 text-[#132238] focus:outline-none focus:border-[#B8924A]"
              />
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 pb-4">
            <div>
              {task && onDelete && (
                <>
                  {!confirmDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#B4343B] hover:bg-[#FDF0F0] rounded-lg transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Изтрий задачата
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleDelete()}
                        disabled={saving}
                        className="px-3 py-2 text-xs font-medium bg-[#B4343B] text-white rounded-lg hover:bg-[#99282E] transition-colors cursor-pointer"
                      >
                        Потвърди изтриване
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="px-3 py-2 text-xs font-medium text-[#5A6577] hover:text-[#132238] cursor-pointer"
                      >
                        Отказ
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 text-xs font-medium text-[#5A6577] hover:text-[#132238] bg-white border border-[#E5DFD3] rounded-lg transition-colors cursor-pointer"
              >
                Отказ
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium text-white bg-[#132238] hover:bg-[#1E3352] disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                {task ? 'Запази промените' : 'Създай задача'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
