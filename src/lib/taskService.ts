import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  MONTHS_BG,
  deriveMonthYearFromDate,
  formatBgDate,
  normalizeDepartment,
  normalizeTaskStages,
  sanitizeTaskPayload,
  type HotelTask,
  type HotelTaskInput,
} from '../types/campaign';
import { db, handleFirestoreError, OperationType } from './firebase';

function makeSafeTaskId(prefix = 'task'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function subscribeToTeamTasks(onData: (tasks: HotelTask[]) => void): Unsubscribe {
  const path = 'tasks';
  const q = query(collection(db, 'tasks'), where('visibility', '==', 'team'));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: HotelTask[] = snapshot.docs.map((d) => {
        const raw = d.data();
        const taskDate = String(raw.taskDate || '');
        const { month, year } = deriveMonthYearFromDate(
          taskDate,
          Number(raw.month) || 1,
          Number(raw.year) || 2027
        );
        return {
          id: d.id,
          workspaceId: 'landmark-creek',
          visibility: raw.visibility === 'private' ? 'private' : 'team',
          month,
          year,
          title: String(raw.title || ''),
          goal: String(raw.goal || ''),
          department: normalizeDepartment(raw.department),
          owner: String(raw.owner || ''),
          taskDate,
          recurringYearly: Boolean(raw.recurringYearly),
          stages: normalizeTaskStages(raw.stages),
          completed: Boolean(raw.completed),
          approved: Boolean(raw.approved),
          notes: String(raw.notes || ''),
          createdBy: String(raw.createdBy || ''),
          createdAt: raw.createdAt || null,
          updatedAt: raw.updatedAt || null,
        };
      });

      items.sort((a, b) => {
        if (a.year !== b.year) return a.year - b.year;
        if (a.month !== b.month) return a.month - b.month;
        const dateA = a.taskDate || '9999-99-99';
        const dateB = b.taskDate || '9999-99-99';
        if (dateA !== dateB) return dateA.localeCompare(dateB);
        return a.title.localeCompare(b.title, 'bg');
      });

      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createTask(input: HotelTaskInput, userId: string): Promise<string> {
  const id = makeSafeTaskId('task');
  const path = `tasks/${id}`;
  const clean = sanitizeTaskPayload(input);
  try {
    await setDoc(doc(db, 'tasks', id), {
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

export async function updateTask(taskId: string, input: HotelTaskInput): Promise<void> {
  const path = `tasks/${taskId}`;
  const clean = sanitizeTaskPayload(input);
  try {
    await updateDoc(doc(db, 'tasks', taskId), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTask(taskId: string): Promise<void> {
  const path = `tasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'tasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function exportTasksToCsv(tasks: HotelTask[], filename = 'landmark-creek-tasks.csv'): void {
  const headers = [
    'Месец',
    'Година',
    'Задача',
    'Цел на задачата',
    'Отдел',
    'Отговорник',
    'Влиза в сила',
    'Повтаря се ежегодно',
    'Подетапи',
    'Изпълнено',
    'Одобрено',
    'Бележки за екипа',
  ];

  const escapeCsv = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n\r;]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = tasks.map((t) => {
    const monthName = MONTHS_BG.find((m) => m.number === t.month)?.name || String(t.month);
    const stagesSummary = t.stages
      .map((st) => {
        const mark = st.done ? '[Готово]' : '[Предстои]';
        const dt = st.dueDate ? `${formatBgDate(st.dueDate)} ` : '';
        return `${mark} ${dt}${st.title}`.trim();
      })
      .join(' | ');
    return [
      monthName,
      t.year,
      t.title,
      t.goal,
      t.department,
      t.owner,
      t.taskDate ? formatBgDate(t.taskDate) : '',
      t.recurringYearly ? 'Да' : 'Не',
      stagesSummary,
      t.completed ? 'Да' : 'Не',
      t.approved ? 'Да' : 'Не',
      t.notes,
    ]
      .map(escapeCsv)
      .join(',');
  });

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
