import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { AlertTriangle, Bell, Loader2, Menu, Plus, Search, Trash2, X } from 'lucide-react';
import { auth, googleProvider } from './lib/firebase';
import {
  copyCampaignsToYear,
  createCampaign,
  deleteAllCampaigns,
  deleteCampaign,
  ensureNotificationSettings,
  ensureUserProfile,
  importPdfCalendar2027,
  saveCampaignVisualization,
  saveNotificationSettings,
  subscribeToNotificationSettings,
  subscribeToTeamCampaigns,
  updateCampaign,
} from './lib/campaignService';
import {
  createTask,
  deleteTask,
  subscribeToTeamTasks,
  updateTask,
} from './lib/taskService';
import {
  cleanupMistypedOwnerRecords,
  completeFirstLoginPasswordChange,
  createStaffMember,
  deleteStaffMember,
  handoverStaffResponsibilities,
  isUserRevoked,
  reactivateStaffMember,
  renameOwnerAcrossWorkspace,
  resolveLoginRouteEmail,
  skipFirstLoginPasswordChange,
  subscribeToStaffDirectory,
  subscribeToStaffMembers,
  syncStaffDirectoryFromMembers,
  updateStaffMember,
} from './lib/staffService';
import { computeCampaignAlerts, dispatchBrowserAlerts } from './lib/notifications';
import { exportWorkspaceJsonBackup } from './lib/workspaceBackup';
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  buildLoginEmailCandidates,
  formatBgDate,
  getTodayIso,
  hasOwnerNameCorrection,
  normalizeOwnerName,
  ownerComparisonKey,
  projectTaskForYear,
  type Campaign,
  type CampaignInput,
  type CampaignVisualizationInput,
  type HotelTask,
  type HotelTaskInput,
  type NotificationSettings,
  type StaffDirectoryEntry,
  type StaffMember,
  type StaffMemberInput,
  type ViewMode,
} from './types/campaign';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthScreen } from './components/AuthScreen';
import { Sidebar } from './components/Sidebar';
import { AnnualCalendarView } from './components/AnnualCalendarView';
import { YearTimelineView } from './components/YearTimelineView';
import { TableView } from './components/TableView';
import { TasksTableView } from './components/TasksTableView';
import { UsersTableView } from './components/UsersTableView';
import { NotificationsView } from './components/NotificationsView';
import { CampaignDrawer } from './components/CampaignDrawer';
import { TaskDrawer } from './components/TaskDrawer';
import { UserDrawer } from './components/UserDrawer';
import { HandoverStaffModal, type HandoverTarget } from './components/HandoverStaffModal';
import { CopyYearCampaignsModal } from './components/CopyYearCampaignsModal';
import { FirstLoginPasswordModal } from './components/FirstLoginPasswordModal';
import { ToastContainer, type ToastItem } from './components/ToastContainer';

function LandmarkCalendarApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [campaignsLoaded, setCampaignsLoaded] = useState(false);
  const [tasks, setTasks] = useState<HotelTask[]>([]);
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>([]);
  const [staffDirectory, setStaffDirectory] = useState<StaffDirectoryEntry[]>([]);
  const [clearingCampaigns, setClearingCampaigns] = useState(false);
  const [copyingFromYear, setCopyingFromYear] = useState(false);
  const [copyModalOpen, setCopyModalOpen] = useState(false);
  const [confirmClearYear, setConfirmClearYear] = useState(false);
  const pdfAutoImportStartedRef = useRef(false);

  const [settings, setSettings] = useState<NotificationSettings>({
    userId: '',
    ...DEFAULT_NOTIFICATION_SETTINGS,
  });

  const [activeView, setActiveView] = useState<ViewMode>('table');
  const initialYear = Math.min(2035, Math.max(2025, new Date().getFullYear()));
  const [selectedYear, setSelectedYear] = useState<number | 'all'>(initialYear);
  const [calendarYear, setCalendarYear] = useState<number>(initialYear);
  const [searchQuery, setSearchQuery] = useState('');
  const [referenceDate, setReferenceDate] = useState<string>(() => getTodayIso());
  const [dailyBudgetCapsByYear, setDailyBudgetCapsByYear] = useState<Record<number, number>>(
    () => {
      try {
        const savedMap = window.localStorage.getItem('landmark_daily_ad_budget_by_year_v1');
        if (savedMap) {
          const parsed = JSON.parse(savedMap) as Record<string, unknown>;
          if (parsed && typeof parsed === 'object') {
            const result: Record<number, number> = {};
            for (const [k, v] of Object.entries(parsed)) {
              const yr = Number(k);
              const val = Number(v);
              if (
                Number.isInteger(yr) &&
                yr >= 2020 &&
                yr <= 2100 &&
                Number.isFinite(val) &&
                val >= 0 &&
                val <= 100000
              ) {
                result[yr] = Math.round(val * 100) / 100;
              }
            }
            return result;
          }
        }
        const legacy = window.localStorage.getItem('landmark_daily_ad_budget_eur_v1');
        if (legacy !== null) {
          const parsed = Number(legacy);
          if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100000) {
            const rounded = Math.round(parsed * 100) / 100;
            return { 2026: rounded, 2027: rounded, 2028: rounded };
          }
        }
      } catch {
        // Ignore storage access restrictions
      }
      return {};
    }
  );

  const getDailyBudgetCapForYear = useCallback(
    (year: number): number => {
      const val = dailyBudgetCapsByYear[year];
      return typeof val === 'number' && Number.isFinite(val) ? val : 10;
    },
    [dailyBudgetCapsByYear]
  );

  const handleChangeDailyBudgetCapForYear = useCallback((year: number, nextCap: number) => {
    const clamped = Number.isFinite(nextCap) ? Math.min(100000, Math.max(0, nextCap)) : 10;
    const rounded = Math.round(clamped * 100) / 100;
    setDailyBudgetCapsByYear((prev) => {
      const updated = { ...prev, [year]: rounded };
      try {
        window.localStorage.setItem('landmark_daily_ad_budget_by_year_v1', JSON.stringify(updated));
      } catch {
        // Ignore storage access restrictions
      }
      return updated;
    });
  }, []);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState<Campaign | null>(null);
  const [createInitialDate, setCreateInitialDate] = useState<string | undefined>(undefined);
  const [taskDrawerOpen, setTaskDrawerOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<HotelTask | null>(null);
  const [userDrawerOpen, setUserDrawerOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<StaffMember | null>(null);
  const [handoverModalOpen, setHandoverModalOpen] = useState(false);
  const [handoverSourceMember, setHandoverSourceMember] = useState<StaffMember | null>(null);
  const [handingOver, setHandingOver] = useState(false);
  const [exportingBackup, setExportingBackup] = useState(false);

  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback((type: ToastItem['type'], message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setCampaigns([]);
        setTasks([]);
        setStaffMembers([]);
        setStaffDirectory([]);
        setCampaignsLoaded(false);
      }
    });
    return unsub;
  }, []);

  // Bootstrap profile, notification settings & real-time Firestore subscriptions
  useEffect(() => {
    if (!authReady || !user) return;

    let unsubCampaigns: (() => void) | null = null;
    let unsubTasks: (() => void) | null = null;
    let unsubStaff: (() => void) | null = null;
    let unsubDirectory: (() => void) | null = null;
    let unsubSettings: (() => void) | null = null;
    let cancelled = false;

    const init = async () => {
      const isBootstrapAdminSession =
        user.email === 'd.vankov@outlook.com' && user.emailVerified;

      if (!isBootstrapAdminSession) {
        const revoked = await isUserRevoked(user.uid);
        if (cancelled) return;
        if (revoked) {
          setAuthError(
            'Този потребителски профил е деактивиран (напуснал служител) и няма достъп до системата.'
          );
          await signOut(auth).catch(() => {});
          return;
        }
      }

      try {
        await ensureUserProfile(user);
        await ensureNotificationSettings(user.uid);
      } catch (err) {
        console.error('Error initializing user profile/settings:', err);
      }
      if (cancelled) return;

      unsubSettings = subscribeToNotificationSettings(user.uid, (nextSettings) => {
        setSettings(nextSettings);
      });

      unsubCampaigns = subscribeToTeamCampaigns((items) => {
        setCampaigns(items);
        setCampaignsLoaded(true);
      });

      unsubTasks = subscribeToTeamTasks((items) => {
        setTasks(items);
      });

      unsubStaff = subscribeToStaffMembers(user, (items) => {
        if (!isBootstrapAdminSession) {
          const ownProfile = items.find((m) => m.authUid === user.uid);
          if (ownProfile && ownProfile.isActive === false) {
            setAuthError(
              'Този потребителски профил е деактивиран (напуснал служител) и няма достъп до системата.'
            );
            void signOut(auth).catch(() => {});
            return;
          }
        }
        setStaffMembers(items);
      });

      unsubDirectory = subscribeToStaffDirectory((entries) => {
        setStaffDirectory(entries);
      });
    };

    void init();

    return () => {
      cancelled = true;
      unsubCampaigns?.();
      unsubTasks?.();
      unsubStaff?.();
      unsubDirectory?.();
      unsubSettings?.();
    };
  }, [authReady, user]);

  // Keep non-PII staffDirectory in sync with staffMembers for team-wide owner dropdowns
  useEffect(() => {
    if (!user || !user.emailVerified || staffMembers.length === 0) return;
    const isAdminSession = user.email === 'd.vankov@outlook.com' && user.emailVerified;
    void syncStaffDirectoryFromMembers(staffMembers, staffDirectory, isAdminSession);
  }, [user, staffMembers, staffDirectory]);

  // Automatically repair mistyped owner names (e.g. Любомир Христев -> Любомир Христов) in Firestore
  const ownerCleanupRunningRef = useRef(false);
  useEffect(() => {
    if (!user || !campaignsLoaded || ownerCleanupRunningRef.current) return;
    const isAdminSession = user.email === 'd.vankov@outlook.com' && user.emailVerified;
    const needsCleanup =
      campaigns.some((c) => hasOwnerNameCorrection(c.owner) && (isAdminSession || c.status !== 'Отменена')) ||
      tasks.some((t) => hasOwnerNameCorrection(t.owner)) ||
      (isAdminSession && staffMembers.some((m) => hasOwnerNameCorrection(m.fullName)));
    if (!needsCleanup) return;

    ownerCleanupRunningRef.current = true;
    void cleanupMistypedOwnerRecords({
      campaigns,
      tasks,
      staffMembers,
      isAdmin: isAdminSession,
    }).finally(() => {
      ownerCleanupRunningRef.current = false;
    });
  }, [user, campaignsLoaded, campaigns, tasks, staffMembers]);

  // One-time automatic import of the 67 campaigns from the uploaded 2027 PDF when calendar is empty
  useEffect(() => {
    if (!user || !campaignsLoaded || clearingCampaigns || pdfAutoImportStartedRef.current) return;
    if (campaigns.length > 0) return;

    const storageKey = 'landmark_pdf2027_imported_v1';
    try {
      if (window.localStorage.getItem(storageKey) === '1') return;
    } catch {
      // Ignore storage access restrictions
    }

    pdfAutoImportStartedRef.current = true;

    void importPdfCalendar2027(user.uid, campaigns).then((added) => {
      try {
        window.localStorage.setItem(storageKey, '1');
      } catch {
        // Ignore storage access restrictions
      }
      if (added > 0) {
        pushToast(
          'success',
          `Импортирани са ${added} кампании от PDF календара за 2027 г.`
        );
      }
    });
  }, [user, campaignsLoaded, campaigns, clearingCampaigns, pushToast]);

  // Compute automatic alerts across all campaigns
  const allAlerts = useMemo(
    () => computeCampaignAlerts(campaigns, settings, referenceDate),
    [campaigns, settings, referenceDate]
  );

  const unreadAlerts = useMemo(
    () => allAlerts.filter((a) => !a.isRead && !a.snoozedUntil),
    [allAlerts]
  );

  const criticalAlertsCount = useMemo(
    () => unreadAlerts.filter((a) => a.priority === 'critical').length,
    [unreadAlerts]
  );

  // Automatic Browser Notification dispatcher (on load/changes + every 5 minutes)
  useEffect(() => {
    if (!user || !campaignsLoaded) return;
    const runDispatch = () => {
      dispatchBrowserAlerts(allAlerts, settings.browserEnabled);
    };
    runDispatch();
    const timer = window.setInterval(runDispatch, 5 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [user, campaignsLoaded, allAlerts, settings.browserEnabled]);

  // Global search filter (year-agnostic for Calendar/YearTimeline recurrence projection)
  const searchFilteredCampaigns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return campaigns;
    return campaigns.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.department.toLowerCase().includes(q) ||
        c.owner.toLowerCase().includes(q) ||
        c.eventType.toLowerCase().includes(q) ||
        c.goal.toLowerCase().includes(q) ||
        c.channels.some((ch) => ch.toLowerCase().includes(q))
    );
  }, [campaigns, searchQuery]);

  // Year-scoped list (saved campaigns for the selected year + search query)
  const visibleCampaigns = useMemo(() => {
    const base =
      selectedYear === 'all' ? campaigns : campaigns.filter((c) => c.year === selectedYear);
    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.department.toLowerCase().includes(q) ||
        c.owner.toLowerCase().includes(q) ||
        c.eventType.toLowerCase().includes(q) ||
        c.goal.toLowerCase().includes(q) ||
        c.channels.some((ch) => ch.toLowerCase().includes(q))
    );
  }, [campaigns, selectedYear, searchQuery]);

  const visibleTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery = (t: HotelTask) =>
      !q ||
      t.title.toLowerCase().includes(q) ||
      t.goal.toLowerCase().includes(q) ||
      t.department.toLowerCase().includes(q) ||
      t.owner.toLowerCase().includes(q) ||
      t.notes.toLowerCase().includes(q) ||
      (t.stages || []).some((st) => st.title.toLowerCase().includes(q));

    if (selectedYear === 'all') {
      return tasks.filter(matchesQuery);
    }

    const result: HotelTask[] = [];
    const seenIds = new Set<string>();
    for (const t of tasks) {
      if (!matchesQuery(t)) continue;
      if (t.year === selectedYear) {
        result.push(t);
        seenIds.add(t.id);
      } else if (t.recurringYearly && selectedYear > t.year && !seenIds.has(t.id)) {
        result.push(projectTaskForYear(t, selectedYear));
        seenIds.add(t.id);
      }
    }
    return result;
  }, [tasks, selectedYear, searchQuery]);

  const visibleStaff = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return staffMembers;
    return staffMembers.filter(
      (m) =>
        m.fullName.toLowerCase().includes(q) ||
        m.department.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q) ||
        m.email1.toLowerCase().includes(q) ||
        m.email2.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q) ||
        m.username.toLowerCase().includes(q)
    );
  }, [staffMembers, searchQuery]);

  const activeStaffMembers = useMemo(
    () => staffMembers.filter((m) => m.isActive !== false),
    [staffMembers]
  );

  const staffOwnerOptions = useMemo(() => {
    const isAdminSession = Boolean(user && user.email === 'd.vankov@outlook.com' && user.emailVerified);
    const byKey = new Map<string, { fullName: string; department: string }>();

    const addEntry = (rawName: string, department: string) => {
      const name = normalizeOwnerName(rawName);
      if (!name) return;
      const key = ownerComparisonKey(name);
      byKey.set(key, { fullName: name, department });
    };

    // For admin sessions with staffMembers loaded, treat active staffMembers as the authoritative list
    if (!isAdminSession || staffMembers.length === 0) {
      for (const entry of staffDirectory) {
        addEntry(entry.fullName, entry.department);
      }
    }
    for (const member of activeStaffMembers) {
      addEntry(member.fullName, member.department);
    }

    return Array.from(byKey.values()).sort((a, b) => a.fullName.localeCompare(b.fullName, 'bg'));
  }, [user, staffMembers.length, activeStaffMembers, staffDirectory]);

  const staffOwnerNames = useMemo(
    () => staffOwnerOptions.map((o) => o.fullName),
    [staffOwnerOptions]
  );

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const msg =
        code === 'auth/popup-closed-by-user'
          ? 'Прозорецът за вход беше затворен преди завършване.'
          : code === 'auth/popup-blocked'
            ? 'Браузърът блокира прозореца за вход с Google. Разрешете изскачащите прозорци и опитайте отново.'
            : 'Неуспешен вход с Google. Моля, опитайте отново.';
      setAuthError(msg);
    }
  };

  const handlePasswordSignIn = async (username: string, password: string) => {
    setAuthError(null);
    const hasCyrillic = /[а-яА-ЯёЁ]/.test(username);

    // Check hashed /loginRoutes first (supports shared company phone reuse & password rotations)
    const routedEmail = await resolveLoginRouteEmail(username);
    const emailCandidates = routedEmail ? [routedEmail] : buildLoginEmailCandidates(username);

    if (emailCandidates.length === 0) {
      setAuthError(
        hasCyrillic
          ? 'Потребителското име трябва да е на латиница или цифри (проверете клавиатурната подредба).'
          : 'Моля, въведете валидно потребителско име.'
      );
      return;
    }

    const trimmedPassword = password.trim();
    const passwordCandidates = trimmedPassword
      ? trimmedPassword === password
        ? [trimmedPassword]
        : [trimmedPassword, password]
      : [password];

    let lastCode = '';
    for (const candidateEmail of emailCandidates) {
      for (const candidatePassword of passwordCandidates) {
        try {
          await signInWithEmailAndPassword(auth, candidateEmail, candidatePassword);
          return;
        } catch (err) {
          const code = (err as { code?: string })?.code || '';
          lastCode = code;
          if (
            code === 'auth/operation-not-allowed' ||
            code === 'auth/admin-restricted-operation' ||
            code === 'auth/too-many-requests' ||
            code === 'auth/user-disabled' ||
            code === 'auth/network-request-failed'
          ) {
            break;
          }
        }
      }
      if (
        lastCode === 'auth/operation-not-allowed' ||
        lastCode === 'auth/admin-restricted-operation' ||
        lastCode === 'auth/too-many-requests' ||
        lastCode === 'auth/user-disabled' ||
        lastCode === 'auth/network-request-failed'
      ) {
        break;
      }
    }

    if (lastCode === 'auth/operation-not-allowed' || lastCode === 'auth/admin-restricted-operation') {
      setAuthError(
        'Входът с потребителско име и парола все още не е активиран във Firebase Console (Authentication → Sign-in method → Email/Password).'
      );
    } else if (lastCode === 'auth/too-many-requests') {
      setAuthError('Твърде много неуспешни опити. Моля, опитайте отново след няколко минути.');
    } else if (lastCode === 'auth/user-disabled') {
      setAuthError('Този потребителски профил е деактивиран. Свържете се с управителя.');
    } else if (lastCode === 'auth/network-request-failed') {
      setAuthError('Няма връзка със сървъра за вход. Проверете интернет връзката и опитайте отново.');
    } else if (hasCyrillic) {
      setAuthError(
        'Грешно потребителско име или парола. Проверете дали клавиатурата е на латиница.'
      );
    } else {
      setAuthError('Грешно потребителско име или парола.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleChangeYear = (yr: number | 'all') => {
    setSelectedYear(yr);
    setConfirmClearYear(false);
    if (yr !== 'all') {
      setCalendarYear(yr);
    }
  };

  const yearCampaignsCount = useMemo(() => {
    if (selectedYear === 'all') return 0;
    return campaigns.filter((c) => c.year === selectedYear).length;
  }, [campaigns, selectedYear]);

  const handleOpenCreate = (isoDate?: string) => {
    setEditingCampaign(null);
    setCreateInitialDate(isoDate);
    setDrawerOpen(true);
  };

  const handleOpenEdit = (campaign: Campaign) => {
    setEditingCampaign(campaign);
    setCreateInitialDate(undefined);
    setDrawerOpen(true);
  };

  const handleSaveCampaign = async (
    input: CampaignInput,
    existingId?: string,
    pendingVisualization?: CampaignVisualizationInput | null
  ) => {
    if (!user) return;
    if (existingId) {
      await updateCampaign(existingId, input);
      pushToast('success', 'Промените по кампанията са запазени.');
    } else {
      const newId = await createCampaign(input, user.uid);
      if (pendingVisualization) {
        await saveCampaignVisualization(newId, pendingVisualization, user.uid);
      }
      pushToast('success', 'Новата кампания е добавена в календара.');
    }
  };

  const handleDeleteCampaign = async (campaignId: string) => {
    await deleteCampaign(campaignId);
    pushToast('info', 'Кампанията беше изтрита.');
  };

  const handleOpenCreateTask = () => {
    setEditingTask(null);
    setTaskDrawerOpen(true);
  };

  const handleOpenEditTask = (task: HotelTask) => {
    setEditingTask(task);
    setTaskDrawerOpen(true);
  };

  const handleSaveTask = async (input: HotelTaskInput, existingId?: string) => {
    if (!user) return;
    if (existingId) {
      await updateTask(existingId, input);
      pushToast('success', 'Промените по задачата са запазени.');
    } else {
      await createTask(input, user.uid);
      pushToast('success', 'Новата задача е добавена в календара.');
    }
    if (selectedYear !== 'all' && input.year !== selectedYear) {
      setSelectedYear(input.year);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    await deleteTask(taskId);
    pushToast('info', 'Задачата беше изтрита.');
  };

  const handleOpenCreateMember = () => {
    setEditingMember(null);
    setUserDrawerOpen(true);
  };

  const handleOpenEditMember = (member: StaffMember) => {
    setEditingMember(member);
    setUserDrawerOpen(true);
  };

  const handleSaveMember = async (
    input: StaffMemberInput,
    password: string,
    existingId?: string
  ) => {
    if (!user) return;
    if (existingId) {
      const previousFullName = editingMember?.fullName || '';
      const result = await updateStaffMember(existingId, input, password, user.uid, {
        previousUsername: editingMember?.username,
        previousAuthUid: editingMember?.authUid,
      });
      const nextCleanFullName = normalizeOwnerName(input.fullName);
      if (previousFullName.trim() && nextCleanFullName && previousFullName.trim() !== nextCleanFullName) {
        const isAdminSession = user.email === 'd.vankov@outlook.com' && user.emailVerified;
        await renameOwnerAcrossWorkspace({
          previousName: previousFullName,
          nextName: nextCleanFullName,
          campaigns,
          tasks,
          isAdmin: isAdminSession,
        }).catch(() => {});
      }
      if (result.authStatus === 'provider-disabled') {
        pushToast(
          'info',
          'Данните са обновени. Активирайте Email/Password във Firebase Console за вход с парола.'
        );
      } else if (result.authStatus === 'created') {
        pushToast(
          'success',
          'Профилът за вход е активиран. Предайте временната парола на служителя — при първо влизане може да си я смени еднократно.'
        );
      } else if (result.authStatus === 'password-updated') {
        pushToast(
          'success',
          'Временната парола е обновена. Предайте я на служителя — при първо влизане може да си я смени еднократно.'
        );
      } else {
        pushToast('success', 'Данните на потребителя са обновени.');
      }
    } else {
      const result = await createStaffMember(input, password, user.uid);
      if (result.authStatus === 'provider-disabled') {
        pushToast(
          'info',
          'Потребителят е записан. Активирайте Email/Password във Firebase Console, за да влиза с парола.'
        );
      } else if (result.authStatus === 'created') {
        pushToast(
          'success',
          'Новият потребител е добавен. Предайте му временната парола — при първо влизане може да я смени еднократно.'
        );
      } else {
        pushToast('success', 'Новият потребител е добавен.');
      }
    }
  };

  const handleDeleteMember = async (memberId: string) => {
    await deleteStaffMember(memberId);
    pushToast('info', 'Потребителят беше изтрит.');
  };

  const handleOpenHandover = (fromMember?: StaffMember) => {
    setHandoverSourceMember(fromMember || null);
    setHandoverModalOpen(true);
  };

  const handleConfirmHandover = async (
    fromMember: StaffMember,
    target: HandoverTarget,
    handoverDate: string
  ) => {
    if (!user) return;
    setHandingOver(true);
    try {
      let toMember: StaffMember;
      if (target.mode === 'new') {
        const created = await createStaffMember(
          {
            fullName: target.fullName,
            department: fromMember.department,
            email1: fromMember.email1,
            email2: fromMember.email2,
            phone: target.phone,
            username: target.username,
            role: fromMember.role,
            hasPassword: true,
            isActive: true,
          },
          target.password,
          user.uid
        );
        toMember = {
          id: created.id,
          workspaceId: 'landmark-creek',
          fullName: target.fullName,
          department: fromMember.department,
          email1: fromMember.email1,
          email2: fromMember.email2,
          phone: target.phone,
          username: target.username,
          role: fromMember.role,
          hasPassword: true,
          authUid: created.authUid,
          isActive: true,
          createdBy: user.uid,
        };
      } else {
        toMember = target.toMember;
      }

      const { campaignsTransferred, tasksTransferred } = await handoverStaffResponsibilities({
        fromMember,
        toMember,
        handoverDate,
        campaigns,
        tasks,
        adminUid: user.uid,
      });
      pushToast(
        'success',
        `Прехвърлени са ${campaignsTransferred} ${campaignsTransferred === 1 ? 'кампания' : 'кампании'} и ${tasksTransferred} ${tasksTransferred === 1 ? 'задача' : 'задачи'} от ${formatBgDate(handoverDate)} към ${toMember.fullName}. ${fromMember.fullName} е в „Неактивни профили“.`
      );
    } finally {
      setHandingOver(false);
    }
  };

  const handleReactivateMember = async (member: StaffMember) => {
    await reactivateStaffMember(member);
    pushToast('success', `Профилът на ${member.fullName} е възстановен като активен.`);
  };

  const handleExportBackupJson = async () => {
    if (!user || exportingBackup) return;
    setExportingBackup(true);
    try {
      const counts = await exportWorkspaceJsonBackup({
        exportedBy: user.email || user.uid,
        campaigns,
        tasks,
        staffMembers,
        staffDirectory,
        notificationSettings: settings,
        dailyBudgetCapsByYear,
      });
      pushToast(
        'success',
        `Експортиран е пълен бекъп: ${counts.campaigns} кампании, ${counts.visualizations} макета, ${counts.tasks} задачи и ${counts.staff} потребители.`
      );
    } catch (err) {
      console.error('Error exporting JSON backup:', err);
      pushToast('error', 'Неуспешен експорт на бекъпа. Моля, опитайте отново.');
    } finally {
      setExportingBackup(false);
    }
  };

  const handleCopyCampaignsFromYear = async (sources: Campaign[], targetYear: number) => {
    if (!user || sources.length === 0) return;
    setCopyingFromYear(true);
    try {
      const copied = await copyCampaignsToYear(sources, targetYear, user.uid);
      if (copied > 0) {
        if (selectedYear !== 'all' && selectedYear !== targetYear) {
          handleChangeYear(targetYear);
        }
        pushToast(
          'success',
          `Копирани са ${copied} ${copied === 1 ? 'кампания' : 'кампании'} за ${targetYear} г.`
        );
      }
    } finally {
      setCopyingFromYear(false);
    }
  };

  const handleClearYearCampaigns = async (targetYear: number) => {
    if (!user) return;
    const targetCampaigns = campaigns.filter((c) => c.year === targetYear);
    if (targetCampaigns.length === 0) return;
    setClearingCampaigns(true);
    try {
      try {
        window.localStorage.setItem('landmark_pdf2027_imported_v1', '1');
      } catch {
        // Ignore storage access restrictions
      }
      const removed = await deleteAllCampaigns(targetCampaigns);
      if (removed > 0) {
        pushToast(
          'info',
          `Изпразнени са ${removed} ${removed === 1 ? 'кампания' : 'кампании'} за ${targetYear} г. Останалите години остават непроменени.`
        );
      }
    } finally {
      setClearingCampaigns(false);
    }
  };

  const handleUpdateSettings = async (next: NotificationSettings) => {
    if (!user) return;
    setSettings(next);
    await saveNotificationSettings(user.uid, next);
  };

  const handleManualNotificationCheck = () => {
    const sent = dispatchBrowserAlerts(allAlerts, settings.browserEnabled);
    if (unreadAlerts.length === 0) {
      pushToast('info', 'Няма нови спешни или предстоящи известия за избраната дата.');
    } else if (sent > 0) {
      pushToast('success', `Изпратени са ${sent} браузър известия.`);
    } else {
      pushToast(
        'info',
        `Намерени са ${unreadAlerts.length} активни известия в календара (${criticalAlertsCount} спешни).`
      );
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FAF8F4] flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-[#5A6577]">
          <Loader2 className="w-5 h-5 animate-spin text-[#B8924A]" />
          <span>Зареждане на Landmark Creek Календар...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        onGoogleSignIn={handleGoogleSignIn}
        onPasswordSignIn={handlePasswordSignIn}
        error={authError}
      />
    );
  }

  const isBootstrapAdmin = user.email === 'd.vankov@outlook.com' && user.emailVerified;
  const currentStaffProfile = staffMembers.find((m) => m.authUid === user.uid);
  const canManageUsers = isBootstrapAdmin || currentStaffProfile?.role === 'Управител';

  if (!isBootstrapAdmin && currentStaffProfile && currentStaffProfile.mustChangePassword) {
    return (
      <>
        <FirstLoginPasswordModal
          member={currentStaffProfile}
          onChangePassword={async (newPass, currPass) => {
            await completeFirstLoginPasswordChange({
              user,
              staffId: currentStaffProfile.id,
              newPassword: newPass,
              currentPassword: currPass,
            });
            pushToast('success', 'Личната ви парола е запазена успешно.');
          }}
          onSkip={async () => {
            await skipFirstLoginPasswordChange(currentStaffProfile.id);
            pushToast('info', 'Продължавате с временната парола.');
          }}
          onSignOut={() => void handleSignOut()}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const viewTitleMap: Record<ViewMode, string> = {
    'annual-calendar': 'Годишен календар',
    year: 'Годишен бюджет',
    table: 'Рекламни кампании',
    tasks: 'Календар със задачи',
    notifications: 'Автоматични известия',
    users: 'Потребители',
  };

  return (
    <div className="min-h-screen bg-[#FAF8F4] flex">
      <Sidebar
        activeView={activeView}
        onChangeView={setActiveView}
        selectedYear={selectedYear}
        onChangeYear={handleChangeYear}
        unreadAlertsCount={unreadAlerts.length}
        criticalAlertsCount={criticalAlertsCount}
        totalCampaignsInYear={visibleCampaigns.length}
        totalAllCampaigns={campaigns.length}
        yearCampaignsCount={yearCampaignsCount}
        copyingFromYear={copyingFromYear}
        clearingCampaigns={clearingCampaigns}
        exportingBackup={exportingBackup}
        onOpenCopyFromYear={() => setCopyModalOpen(true)}
        onOpenClearYear={() => setConfirmClearYear(true)}
        onExportBackupJson={() => void handleExportBackupJson()}
        totalTasksInYear={visibleTasks.length}
        totalUsersCount={activeStaffMembers.length}
        canManageUsers={canManageUsers}
        user={user}
        staffDisplayName={currentStaffProfile?.fullName}
        staffSubtitle={
          currentStaffProfile
            ? `${currentStaffProfile.role} · ${currentStaffProfile.department}`
            : undefined
        }
        onSignOut={() => void handleSignOut()}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Top Header Bar */}
        <header className="sticky top-0 z-30 bg-[#FAF8F4]/95 backdrop-blur-sm border-b border-[#E5DFD3] px-5 sm:px-8 h-[68px] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Отвори меню"
              className="lg:hidden p-2 -ml-2 text-[#132238] hover:bg-[#F3EFE7] rounded-lg cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 whitespace-nowrap">
              <span className="hidden sm:inline text-[#5A6577]">Landmark Creek</span>
              <span className="hidden sm:inline text-[#C5BEB0]">/</span>
              <h1 className="font-sans text-sm sm:text-base font-semibold text-[#132238] truncate">
                {viewTitleMap[activeView]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Global Live Search */}
            <div className="relative hidden md:block w-64 xl:w-80">
              <Search className="w-4 h-4 text-[#7A8494] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  activeView === 'tasks'
                    ? 'Търси задача, отдел, отговорник...'
                    : activeView === 'users'
                      ? 'Търси име, отдел, мейл, потребител...'
                      : 'Търси кампания, отдел, канал...'
                }
                className="w-full text-xs bg-white border border-[#E5DFD3] rounded-lg pl-9 pr-8 py-2 text-[#132238] placeholder:text-[#8E96A4] focus:outline-none focus:border-[#B8924A]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Изчисти търсенето"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7A8494] hover:text-[#132238] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Active Notifications Shortcut */}
            <button
              type="button"
              onClick={() => setActiveView('notifications')}
              aria-label={`Известия (${unreadAlerts.length} непрочетени)`}
              className={`relative inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                activeView === 'notifications'
                  ? 'bg-[#132238] text-white border-[#132238]'
                  : 'bg-white text-[#132238] border-[#E5DFD3] hover:bg-[#F3EFE7]'
              }`}
            >
              <Bell className="w-4 h-4" />
              <span className="font-mono tabular-nums">{unreadAlerts.length}</span>
            </button>

            {/* Primary CTA */}
            {activeView !== 'users' && (
              <button
                type="button"
                onClick={() =>
                  activeView === 'tasks' ? handleOpenCreateTask() : handleOpenCreate()
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#132238] hover:bg-[#1E3352] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>{activeView === 'tasks' ? 'Нова задача' : 'Нова кампания'}</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Workspace Viewport */}
        <main className="flex-1 px-5 sm:px-8 py-6 max-w-[1720px] w-full mx-auto">
          {!campaignsLoaded ? (
            <div className="bg-white border border-[#E5DFD3] rounded-xl p-10 space-y-4">
              <div className="flex items-center gap-3 text-sm text-[#5A6577]">
                <Loader2 className="w-4 h-4 animate-spin text-[#B8924A]" />
                <span>Зареждане на кампаниите от облачната база...</span>
              </div>
              <div className="space-y-2.5 pt-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <div key={n} className="h-10 rounded-lg bg-[#FAF8F4] animate-pulse" />
                ))}
              </div>
            </div>
          ) : (
            <>
              {activeView === 'annual-calendar' && (() => {
                const activeAnnualYear = selectedYear === 'all' ? calendarYear : selectedYear;
                return (
                  <AnnualCalendarView
                    campaigns={searchFilteredCampaigns}
                    displayYear={activeAnnualYear}
                    onSelectCampaign={handleOpenEdit}
                    onCreateOnDate={(iso) => handleOpenCreate(iso)}
                  />
                );
              })()}

              {activeView === 'year' && (() => {
                const activeBudgetYear = selectedYear === 'all' ? calendarYear : selectedYear;
                return (
                  <YearTimelineView
                    campaigns={searchFilteredCampaigns}
                    displayYear={activeBudgetYear}
                    dailyBudgetCap={getDailyBudgetCapForYear(activeBudgetYear)}
                    onChangeDailyBudgetCap={(nextCap) =>
                      handleChangeDailyBudgetCapForYear(activeBudgetYear, nextCap)
                    }
                    onSelectCampaign={handleOpenEdit}
                  />
                );
              })()}

              {activeView === 'table' && (
                <TableView
                  campaigns={visibleCampaigns}
                  selectedYear={selectedYear}
                  totalAllCampaigns={campaigns.length}
                  ownerOptions={staffOwnerNames}
                  onSelectCampaign={handleOpenEdit}
                  onCreateCampaign={() => handleOpenCreate()}
                  onOpenCopyFromYear={() => setCopyModalOpen(true)}
                  copyingFromYear={copyingFromYear}
                />
              )}

              {activeView === 'tasks' && (
                <TasksTableView
                  tasks={visibleTasks}
                  ownerOptions={staffOwnerNames}
                  onSelectTask={(item) => {
                    const original = tasks.find((t) => t.id === item.id) || item;
                    handleOpenEditTask(original);
                  }}
                  onCreateTask={handleOpenCreateTask}
                />
              )}

              {activeView === 'notifications' && (
                <NotificationsView
                  alerts={allAlerts}
                  campaigns={campaigns}
                  settings={settings}
                  referenceDate={referenceDate}
                  onChangeReferenceDate={setReferenceDate}
                  onUpdateSettings={handleUpdateSettings}
                  onOpenCampaign={handleOpenEdit}
                  onRunManualCheck={handleManualNotificationCheck}
                  onNotifyToast={pushToast}
                />
              )}

              {activeView === 'users' && (
                <UsersTableView
                  members={visibleStaff}
                  totalActiveCount={activeStaffMembers.length}
                  onSelectMember={handleOpenEditMember}
                  onCreateMember={handleOpenCreateMember}
                  onStartHandover={handleOpenHandover}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Campaign Detail / Create Drawer */}
      <CampaignDrawer
        open={drawerOpen}
        campaign={editingCampaign}
        initialDate={createInitialDate}
        defaultYear={calendarYear}
        defaultMonth={new Date().getMonth() + 1}
        ownerOptions={staffOwnerOptions}
        currentUserId={user?.uid}
        onNotify={pushToast}
        onClose={() => setDrawerOpen(false)}
        onSave={handleSaveCampaign}
        onDelete={handleDeleteCampaign}
      />

      {/* Hotel Task Detail / Create Drawer */}
      <TaskDrawer
        open={taskDrawerOpen}
        task={editingTask}
        defaultYear={calendarYear}
        defaultMonth={new Date().getMonth() + 1}
        ownerOptions={staffOwnerOptions}
        onClose={() => setTaskDrawerOpen(false)}
        onSave={handleSaveTask}
        onDelete={handleDeleteTask}
      />

      {/* Staff User Detail / Create Drawer */}
      <UserDrawer
        open={userDrawerOpen}
        member={editingMember}
        existingUsernames={activeStaffMembers.map((m) => ({ id: m.id, username: m.username }))}
        onClose={() => setUserDrawerOpen(false)}
        onSave={handleSaveMember}
        onDelete={handleDeleteMember}
        onReactivate={handleReactivateMember}
      />

      {/* Employee Offboarding & Handover Modal */}
      <HandoverStaffModal
        open={handoverModalOpen}
        initialFromMember={handoverSourceMember}
        activeMembers={activeStaffMembers}
        campaigns={campaigns}
        tasks={tasks}
        submitting={handingOver}
        onClose={() => setHandoverModalOpen(false)}
        onConfirm={handleConfirmHandover}
      />

      {/* Copy Campaigns From Another Year Modal */}
      <CopyYearCampaignsModal
        open={copyModalOpen}
        allCampaigns={campaigns}
        selectedYear={selectedYear}
        copying={copyingFromYear}
        onClose={() => setCopyModalOpen(false)}
        onConfirmCopy={handleCopyCampaignsFromYear}
      />

      {/* Confirm Clear Year Campaigns Dialog */}
      {confirmClearYear && selectedYear !== 'all' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-[#0D1829]/45 backdrop-blur-[1px]"
            onClick={() => !clearingCampaigns && setConfirmClearYear(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-clear-year-title"
            className="relative z-10 w-full max-w-md bg-white border border-[#E5DFD3] rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="px-6 pt-6 pb-5 flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-[#FDF0F0] border border-[#EBBEC0] flex items-center justify-center text-[#B4343B] shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <h3
                    id="confirm-clear-year-title"
                    className="font-display text-xl font-semibold text-[#132238] leading-tight"
                  >
                    Потвърждение за изтриване
                  </h3>
                  <button
                    type="button"
                    disabled={clearingCampaigns}
                    onClick={() => setConfirmClearYear(false)}
                    aria-label="Затвори"
                    className="p-1 -mr-1 -mt-1 text-[#5A6577] hover:text-[#132238] hover:bg-[#FAF8F4] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-xs text-[#5A6577] leading-relaxed mt-2">
                  Сигурни ли сте, че искате да изтриете всички{' '}
                  <strong className="font-mono tabular-nums text-[#132238]">
                    {yearCampaignsCount}
                  </strong>{' '}
                  {yearCampaignsCount === 1 ? 'кампания' : 'кампании'} за{' '}
                  <strong className="font-mono tabular-nums text-[#132238]">
                    {selectedYear} г.
                  </strong>
                  ? Действието е необратимо.
                </p>
                <p className="text-[12px] text-[#7A8494] mt-2">
                  Кампаниите в останалите години няма да бъдат засегнати.
                </p>
              </div>
            </div>

            <div className="px-6 py-4 bg-[#FAF8F4] border-t border-[#EFEAE0] flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={clearingCampaigns}
                onClick={() => setConfirmClearYear(false)}
                className="px-4 py-2 text-xs font-medium text-[#5A6577] hover:text-[#132238] bg-white border border-[#E5DFD3] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                Отказ
              </button>
              <button
                type="button"
                disabled={clearingCampaigns}
                onClick={async () => {
                  await handleClearYearCampaigns(selectedYear);
                  setConfirmClearYear(false);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#B4343B] hover:bg-[#99282E] text-white rounded-lg transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                {clearingCampaigns ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                {clearingCampaigns
                  ? 'Изтриване...'
                  : `Да, изтрий за ${selectedYear} г. (${yearCampaignsCount})`}
              </button>
            </div>
          </div>
        </div>
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LandmarkCalendarApp />
    </ErrorBoundary>
  );
}
