import {
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signOut as firebaseSignOut,
  updatePassword,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  STAFF_ROLES,
  canonicalLoginKey,
  classifyTaskForHandover,
  getNextRecurringTaskYear,
  hasOwnerNameCorrection,
  normalizeDepartment,
  normalizeOwnerName,
  normalizeStaffRole,
  ownerComparisonKey,
  projectTaskForYear,
  sanitizeStaffPayload,
  sanitizeTaskPayload,
  sanitizeUsername,
  shouldHandoverCampaign,
  type Campaign,
  type HotelTask,
  type StaffDirectoryEntry,
  type StaffMember,
  type StaffMemberInput,
} from '../types/campaign';
import {
  db,
  getStaffProvisionerAuth,
  handleFirestoreError,
  OperationType,
} from './firebase';

function makeSafeStaffId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `stf-${Date.now().toString(36)}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function makeSafeTaskId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `tsk-${Date.now().toString(36)}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Derives a salted PBKDF2-SHA256 hash using the browser's Web Crypto API.
 * Plaintext passwords are never written to Firestore.
 */
export async function hashPasswordPbkdf2(password: string): Promise<string> {
  const iterations = 100000;
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);

  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );

  const hashHex = bytesToHex(new Uint8Array(derivedBits));
  const saltHex = bytesToHex(salt);
  return `pbkdf2$${iterations}$${saltHex}$${hashHex}`;
}

function makeUniqueStaffAuthEmail(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const randHex = bytesToHex(bytes);
  const ts = Date.now().toString(36);
  return `acct-${ts}-${randHex}@staff.landmarkcreek.local`;
}

/**
 * Computes a deterministic 64-char SHA-256 hex key for a canonical staff username / phone.
 * Used as the non-PII document ID in /loginRoutes/{aliasKey}.
 */
export async function computeLoginAliasKey(rawUsername: string): Promise<string> {
  const canonical = canonicalLoginKey(rawUsername);
  if (!canonical) return '';
  const enc = new TextEncoder();
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(`landmark-login-v1:${canonical}`));
  return bytesToHex(new Uint8Array(digest));
}

/**
 * Looks up the active opaque internal auth email for a company phone / username.
 * Returns null if no route exists yet (legacy accounts fall back to direct email candidates).
 */
export async function resolveLoginRouteEmail(rawUsername: string): Promise<string | null> {
  try {
    const aliasKey = await computeLoginAliasKey(rawUsername);
    if (!aliasKey) return null;
    const snap = await getDoc(doc(db, 'loginRoutes', aliasKey));
    if (!snap.exists()) return null;
    const authEmail = String(snap.data()?.authEmail || '').trim();
    return authEmail || null;
  } catch {
    return null;
  }
}

export type ProvisionAuthResult = {
  uid?: string;
  authEmail?: string;
  status:
    | 'created'
    | 'password-updated'
    | 'provider-disabled'
    | 'weak-password'
    | 'skipped'
    | 'error';
  errorCode?: string;
};

function describeProvisionError(result: ProvisionAuthResult): string {
  switch (result.status) {
    case 'weak-password':
      return 'Паролата трябва да съдържа поне 6 символа.';
    default:
      return `Неуспешно активиране на входа (${result.errorCode || 'грешка'}). Моля, опитайте отново.`;
  }
}

/**
 * Creates a fresh, unique opaque Firebase Auth account for the staff member.
 * Because each password assignment gets a fresh internal email (mapped via /loginRoutes),
 * reusing the same company phone across departing/new employees or resetting a forgotten
 * password never hits email-already-in-use and never requires knowing the old password.
 */
async function provisionFreshStaffAuthAccount(
  password: string,
  fullName: string
): Promise<ProvisionAuthResult> {
  const trimmedPassword = password.trim();
  if (!trimmedPassword || trimmedPassword.length < 6) {
    return { status: trimmedPassword ? 'weak-password' : 'skipped' };
  }

  const authEmail = makeUniqueStaffAuthEmail();
  const secondaryAuth = getStaffProvisionerAuth();
  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, authEmail, trimmedPassword);
    if (fullName.trim()) {
      await updateProfile(cred.user, { displayName: fullName.trim().slice(0, 120) });
    }
    return { uid: cred.user.uid, authEmail, status: 'created' };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
      return { status: 'provider-disabled' };
    }
    if (code === 'auth/weak-password') {
      return { status: 'weak-password' };
    }
    console.warn('Staff auth provisioning notice:', code || err);
    return { status: 'error', errorCode: code };
  } finally {
    await firebaseSignOut(secondaryAuth).catch(() => {});
  }
}

export async function sendStaffPasswordReset(username: string): Promise<void> {
  const clean = sanitizeUsername(username);
  if (!clean.includes('@') || clean.endsWith('@staff.landmarkcreek.local')) {
    throw new Error('Имейл за възстановяване може да се изпрати само ако потребителското име е реален имейл адрес.');
  }
  const secondaryAuth = getStaffProvisionerAuth();
  await sendPasswordResetEmail(secondaryAuth, clean);
}

export function subscribeToStaffMembers(
  user: User,
  onData: (members: StaffMember[]) => void
): Unsubscribe {
  const path = 'staff';
  const isBootstrapAdmin = user.email === 'd.vankov@outlook.com' && user.emailVerified;
  const q = isBootstrapAdmin
    ? query(collection(db, path))
    : query(collection(db, path), where('authUid', '==', user.uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: StaffMember[] = snapshot.docs.map((d) => {
        const raw = d.data();
        return {
          id: d.id,
          workspaceId: 'landmark-creek',
          fullName: String(raw.fullName || ''),
          department: normalizeDepartment(raw.department),
          email1: String(raw.email1 || ''),
          email2: String(raw.email2 || ''),
          phone: String(raw.phone || ''),
          username: sanitizeUsername(String(raw.username || '')),
          role: normalizeStaffRole(raw.role),
          hasPassword: Boolean(raw.hasPassword),
          authUid: raw.authUid ? String(raw.authUid) : undefined,
          isActive: raw.isActive !== false,
          deactivatedAt: String(raw.deactivatedAt || ''),
          handedOverToStaffId: String(raw.handedOverToStaffId || ''),
          handedOverToName: String(raw.handedOverToName || ''),
          mustChangePassword: Boolean(raw.mustChangePassword),
          createdBy: String(raw.createdBy || ''),
          createdAt: raw.createdAt || null,
          updatedAt: raw.updatedAt || null,
        };
      });

      const roleOrder = new Map(STAFF_ROLES.map((r, i) => [r, i]));
      items.sort((a, b) => {
        const ra = roleOrder.get(a.role) ?? 99;
        const rb = roleOrder.get(b.role) ?? 99;
        if (ra !== rb) return ra - rb;
        return a.fullName.localeCompare(b.fullName, 'bg');
      });

      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeToStaffDirectory(
  onData: (entries: StaffDirectoryEntry[]) => void
): Unsubscribe {
  const path = 'staffDirectory';
  const q = query(collection(db, path), where('workspaceId', '==', 'landmark-creek'));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: StaffDirectoryEntry[] = snapshot.docs.map((d) => {
        const raw = d.data();
        return {
          id: d.id,
          workspaceId: 'landmark-creek',
          fullName: String(raw.fullName || ''),
          department: normalizeDepartment(raw.department),
          role: normalizeStaffRole(raw.role),
        };
      });

      items.sort((a, b) => a.fullName.localeCompare(b.fullName, 'bg'));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function syncStaffDirectoryFromMembers(
  members: StaffMember[],
  directory: StaffDirectoryEntry[],
  pruneOrphans = false
): Promise<void> {
  const dirMap = new Map(directory.map((d) => [d.id, d]));
  const activeMembers = members.filter((m) => m.isActive !== false);
  const activeMemberIds = new Set(activeMembers.map((m) => m.id));

  const toSync = activeMembers.filter((m) => {
    const cleanName = normalizeOwnerName(m.fullName);
    if (!cleanName) return false;
    const existing = dirMap.get(m.id);
    if (!existing) return true;
    return (
      existing.fullName !== cleanName ||
      existing.department !== m.department ||
      existing.role !== m.role
    );
  });

  for (const m of toSync) {
    try {
      await setDoc(doc(db, 'staffDirectory', m.id), {
        workspaceId: 'landmark-creek',
        fullName: normalizeOwnerName(m.fullName).slice(0, 120),
        department: normalizeDepartment(m.department),
        role: normalizeStaffRole(m.role),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Ignore silent backfill errors for non-admin sessions
    }
  }

  if (pruneOrphans) {
    const orphans = directory.filter((d) => !activeMemberIds.has(d.id));
    for (const orphan of orphans) {
      try {
        await deleteDoc(doc(db, 'staffDirectory', orphan.id));
      } catch {
        // Ignore silent cleanup errors
      }
    }
  }
}

export async function isUserRevoked(uid: string): Promise<boolean> {
  const cleanUid = String(uid || '').trim();
  if (!cleanUid) return false;
  try {
    const snap = await getDoc(doc(db, 'revokedUsers', cleanUid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function createStaffMember(
  input: StaffMemberInput,
  password: string,
  userId: string
): Promise<{ id: string; authUid?: string; authStatus: ProvisionAuthResult['status'] }> {
  const id = makeSafeStaffId();
  const staffPath = `staff/${id}`;
  const trimmedPassword = password.trim();

  const authProvision = await provisionFreshStaffAuthAccount(trimmedPassword, input.fullName);

  if (authProvision.status === 'weak-password' || authProvision.status === 'error') {
    throw new Error(describeProvisionError(authProvision));
  }

  const clean = sanitizeStaffPayload({
    ...input,
    hasPassword: Boolean(trimmedPassword),
    authUid: authProvision.uid || input.authUid,
    mustChangePassword: Boolean(trimmedPassword),
  });

  try {
    await setDoc(doc(db, 'staff', id), {
      workspaceId: 'landmark-creek',
      ...clean,
      createdBy: userId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (clean.isActive !== false) {
      await setDoc(doc(db, 'staffDirectory', id), {
        workspaceId: 'landmark-creek',
        fullName: clean.fullName,
        department: clean.department,
        role: clean.role,
        updatedAt: serverTimestamp(),
      });
    }

    if (authProvision.authEmail && clean.username) {
      const aliasKey = await computeLoginAliasKey(clean.username);
      if (aliasKey) {
        await setDoc(doc(db, 'loginRoutes', aliasKey), {
          authEmail: authProvision.authEmail,
          staffId: id,
          updatedBy: userId,
          updatedAt: serverTimestamp(),
        });
      }
    }

    if (trimmedPassword) {
      const passwordHash = await hashPasswordPbkdf2(trimmedPassword);
      await setDoc(doc(db, 'staff', id, 'credentials', 'login'), {
        staffId: id,
        username: clean.username,
        passwordHash,
        algorithm: 'PBKDF2-SHA256',
        updatedBy: userId,
        updatedAt: serverTimestamp(),
      });
    }

    return { id, authUid: clean.authUid, authStatus: authProvision.status };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, staffPath);
  }
}

export async function updateStaffMember(
  staffId: string,
  input: StaffMemberInput,
  newPassword: string,
  userId: string,
  options?: { previousUsername?: string; previousAuthUid?: string }
): Promise<{ authStatus: ProvisionAuthResult['status'] }> {
  const staffPath = `staff/${staffId}`;
  const trimmedPassword = newPassword.trim();
  const cleanUsername = sanitizeUsername(input.username);
  const previousCanonical = options?.previousUsername
    ? canonicalLoginKey(options.previousUsername)
    : canonicalLoginKey(cleanUsername);
  const nextCanonical = canonicalLoginKey(cleanUsername);
  const usernameChanged = Boolean(
    previousCanonical && nextCanonical && previousCanonical !== nextCanonical
  );

  let authStatus: ProvisionAuthResult['status'] = 'skipped';
  let nextAuthUid = input.authUid;
  let nextAuthEmail: string | undefined;
  const previousAuthUid = options?.previousAuthUid || input.authUid;

  if (trimmedPassword) {
    const authResult = await provisionFreshStaffAuthAccount(trimmedPassword, input.fullName);
    if (authResult.status === 'weak-password' || authResult.status === 'error') {
      throw new Error(describeProvisionError(authResult));
    }

    authStatus =
      authResult.status === 'created' && previousAuthUid
        ? 'password-updated'
        : authResult.status;

    if (authResult.uid) {
      nextAuthUid = authResult.uid;
      nextAuthEmail = authResult.authEmail;
    }
  }

  const clean = sanitizeStaffPayload({
    ...input,
    username: cleanUsername,
    hasPassword: Boolean(input.hasPassword || trimmedPassword),
    authUid: nextAuthUid,
    mustChangePassword: trimmedPassword ? true : Boolean(input.mustChangePassword),
  });

  try {
    await updateDoc(doc(db, 'staff', staffId), {
      ...clean,
      updatedAt: serverTimestamp(),
    });

    if (clean.isActive !== false) {
      await setDoc(doc(db, 'staffDirectory', staffId), {
        workspaceId: 'landmark-creek',
        fullName: clean.fullName,
        department: clean.department,
        role: clean.role,
        updatedAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(doc(db, 'staffDirectory', staffId)).catch(() => {});
    }

    if (nextAuthEmail && clean.username) {
      const aliasKey = await computeLoginAliasKey(clean.username);
      if (aliasKey) {
        await setDoc(doc(db, 'loginRoutes', aliasKey), {
          authEmail: nextAuthEmail,
          staffId,
          updatedBy: userId,
          updatedAt: serverTimestamp(),
        });
      }
    }

    // Revoke previous Firebase Auth UID when password was rotated so the old password stops working immediately
    if (previousAuthUid && nextAuthUid && previousAuthUid !== nextAuthUid) {
      await setDoc(doc(db, 'revokedUsers', previousAuthUid), {
        authUid: previousAuthUid,
        staffId,
        revokedBy: userId,
        revokedAt: serverTimestamp(),
      }).catch(() => {});
    }

    // If username changed and the old loginRoute still belongs to this staffId, clean it up
    if (usernameChanged && options?.previousUsername) {
      const oldAliasKey = await computeLoginAliasKey(options.previousUsername);
      if (oldAliasKey) {
        try {
          const oldSnap = await getDoc(doc(db, 'loginRoutes', oldAliasKey));
          if (oldSnap.exists() && oldSnap.data()?.staffId === staffId) {
            await deleteDoc(doc(db, 'loginRoutes', oldAliasKey));
          }
        } catch {
          // Ignore cleanup errors
        }
      }
    }

    if (trimmedPassword) {
      const passwordHash = await hashPasswordPbkdf2(trimmedPassword);
      await setDoc(doc(db, 'staff', staffId, 'credentials', 'login'), {
        staffId,
        username: clean.username,
        passwordHash,
        algorithm: 'PBKDF2-SHA256',
        updatedBy: userId,
        updatedAt: serverTimestamp(),
      });
    }

    return { authStatus };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, staffPath);
  }
}

export async function completeFirstLoginPasswordChange(params: {
  user: User;
  staffId: string;
  newPassword: string;
  currentPassword?: string;
}): Promise<void> {
  const { user, staffId, newPassword, currentPassword } = params;
  const trimmedNew = newPassword.trim();
  if (trimmedNew.length < 6) {
    throw new Error('Новата парола трябва да съдържа поне 6 символа.');
  }

  try {
    if (currentPassword && currentPassword.trim() && user.email) {
      const cred = EmailAuthProvider.credential(user.email, currentPassword.trim());
      await reauthenticateWithCredential(user, cred);
    }
    await updatePassword(user, trimmedNew);
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/requires-recent-login') {
      throw new Error('REAUTH_REQUIRED');
    }
    if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
      throw new Error('Временната парола е грешна. Моля, опитайте отново.');
    }
    if (code === 'auth/weak-password') {
      throw new Error('Новата парола е твърде слаба. Използвайте поне 6 символа.');
    }
    throw new Error('Неуспешна смяна на паролата. Моля, опитайте отново.');
  }

  const staffPath = `staff/${staffId}`;
  try {
    await updateDoc(doc(db, 'staff', staffId), {
      mustChangePassword: false,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, staffPath);
  }
}

export async function skipFirstLoginPasswordChange(staffId: string): Promise<void> {
  const staffPath = `staff/${staffId}`;
  try {
    await updateDoc(doc(db, 'staff', staffId), {
      mustChangePassword: false,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, staffPath);
  }
}

export async function handoverStaffResponsibilities(params: {
  fromMember: StaffMember;
  toMember: StaffMember;
  handoverDate: string;
  campaigns: Campaign[];
  tasks: HotelTask[];
  adminUid: string;
}): Promise<{ campaignsTransferred: number; tasksTransferred: number }> {
  const { fromMember, toMember, handoverDate, campaigns, tasks, adminUid } = params;
  if (fromMember.id === toMember.id) {
    throw new Error('Изберете различен служител, който да поеме задълженията.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(handoverDate)) {
    throw new Error('Моля, изберете валидна дата на прехвърляне.');
  }

  const nextOwnerName = normalizeOwnerName(toMember.fullName).slice(0, 100);
  if (!nextOwnerName) {
    throw new Error('Избраният служител няма валидно име.');
  }

  const campaignsToTransfer = campaigns.filter((c) =>
    shouldHandoverCampaign(c, fromMember.fullName, handoverDate)
  );

  const tasksToTransfer: HotelTask[] = [];
  const tasksToSplit: { original: HotelTask; nextYear: number }[] = [];
  for (const t of tasks) {
    const action = classifyTaskForHandover(t, fromMember.fullName, handoverDate);
    if (action === 'transfer') {
      tasksToTransfer.push(t);
    } else if (action === 'split-recurring') {
      const nextYear = getNextRecurringTaskYear(t, handoverDate);
      if (nextYear !== null) {
        tasksToSplit.push({ original: t, nextYear });
      }
    }
  }

  type BatchOp = (batch: ReturnType<typeof writeBatch>) => void;
  const ops: BatchOp[] = [];

  for (const c of campaignsToTransfer) {
    ops.push((batch) => {
      batch.update(doc(db, 'campaigns', c.id), {
        owner: nextOwnerName,
        updatedAt: serverTimestamp(),
      });
    });
  }

  for (const t of tasksToTransfer) {
    ops.push((batch) => {
      batch.update(doc(db, 'tasks', t.id), {
        owner: nextOwnerName,
        updatedAt: serverTimestamp(),
      });
    });
  }

  for (const { original, nextYear } of tasksToSplit) {
    // Keep historical task under the departing employee, stopping its automatic future recurrence
    ops.push((batch) => {
      batch.update(doc(db, 'tasks', original.id), {
        recurringYearly: false,
        updatedAt: serverTimestamp(),
      });
    });

    // Create a new recurring task from the next occurrence year onwards assigned to the successor
    const projected = projectTaskForYear(original, nextYear);
    const cleanNewTask = sanitizeTaskPayload({
      visibility: original.visibility,
      month: projected.month,
      year: projected.year,
      title: original.title,
      goal: original.goal,
      department: original.department,
      owner: nextOwnerName,
      taskDate: projected.taskDate,
      recurringYearly: true,
      stages: projected.stages,
      completed: false,
      approved: false,
      notes: original.notes,
    });
    const newTaskId = makeSafeTaskId();
    ops.push((batch) => {
      batch.set(doc(db, 'tasks', newTaskId), {
        workspaceId: 'landmark-creek',
        ...cleanNewTask,
        createdBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  }

  try {
    const CHUNK_SIZE = 35;
    for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const apply of ops.slice(i, i + CHUNK_SIZE)) {
        apply(batch);
      }
      await batch.commit();
    }

    // Mark departing employee inactive and record handover audit metadata
    await updateDoc(doc(db, 'staff', fromMember.id), {
      isActive: false,
      deactivatedAt: handoverDate,
      handedOverToStaffId: toMember.id,
      handedOverToName: nextOwnerName,
      updatedAt: serverTimestamp(),
    });

    // Remove from active team owner dropdowns
    await deleteDoc(doc(db, 'staffDirectory', fromMember.id)).catch(() => {});

    // Block departing employee's Firebase Auth UID from accessing the system
    if (fromMember.authUid) {
      await setDoc(doc(db, 'revokedUsers', fromMember.authUid), {
        authUid: fromMember.authUid,
        staffId: fromMember.id,
        revokedBy: adminUid,
        revokedAt: serverTimestamp(),
      });
    }

    return {
      campaignsTransferred: campaignsToTransfer.length,
      tasksTransferred: tasksToTransfer.length + tasksToSplit.length,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `staff/${fromMember.id}`);
  }
}

export async function reactivateStaffMember(member: StaffMember): Promise<void> {
  const staffPath = `staff/${member.id}`;
  try {
    await updateDoc(doc(db, 'staff', member.id), {
      isActive: true,
      deactivatedAt: '',
      handedOverToStaffId: '',
      handedOverToName: '',
      updatedAt: serverTimestamp(),
    });

    const cleanName = normalizeOwnerName(member.fullName).slice(0, 120);
    if (cleanName) {
      await setDoc(doc(db, 'staffDirectory', member.id), {
        workspaceId: 'landmark-creek',
        fullName: cleanName,
        department: normalizeDepartment(member.department),
        role: normalizeStaffRole(member.role),
        updatedAt: serverTimestamp(),
      });
    }

    if (member.authUid) {
      await deleteDoc(doc(db, 'revokedUsers', member.authUid)).catch(() => {});
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, staffPath);
  }
}

export async function deleteStaffMember(staffId: string): Promise<void> {
  const staffPath = `staff/${staffId}`;
  try {
    // Delete isolated credential record and directory mirror while parent staff doc exists for Master Gate check
    await deleteDoc(doc(db, 'staff', staffId, 'credentials', 'login')).catch(() => {});
    await deleteDoc(doc(db, 'staffDirectory', staffId)).catch(() => {});
    await deleteDoc(doc(db, 'staff', staffId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, staffPath);
  }
}

export async function renameOwnerAcrossWorkspace(params: {
  previousName: string;
  nextName: string;
  campaigns: Campaign[];
  tasks: HotelTask[];
  isAdmin?: boolean;
}): Promise<{ campaignsUpdated: number; tasksUpdated: number }> {
  const { previousName, nextName, campaigns, tasks, isAdmin = false } = params;
  const prevKey = ownerComparisonKey(previousName);
  const cleanNext = normalizeOwnerName(nextName).slice(0, 100);
  if (!prevKey || !cleanNext) return { campaignsUpdated: 0, tasksUpdated: 0 };

  const matchingCampaigns = campaigns.filter(
    (c) =>
      ownerComparisonKey(c.owner) === prevKey &&
      c.owner !== cleanNext &&
      (isAdmin || c.status !== 'Отменена')
  );
  const matchingTasks = tasks.filter(
    (t) => ownerComparisonKey(t.owner) === prevKey && t.owner !== cleanNext
  );

  type BatchOp = (batch: ReturnType<typeof writeBatch>) => void;
  const ops: BatchOp[] = [];

  for (const c of matchingCampaigns) {
    ops.push((batch) => {
      batch.update(doc(db, 'campaigns', c.id), {
        owner: cleanNext,
        updatedAt: serverTimestamp(),
      });
    });
  }

  for (const t of matchingTasks) {
    ops.push((batch) => {
      batch.update(doc(db, 'tasks', t.id), {
        owner: cleanNext,
        updatedAt: serverTimestamp(),
      });
    });
  }

  if (ops.length === 0) return { campaignsUpdated: 0, tasksUpdated: 0 };

  const CHUNK_SIZE = 35;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    for (const apply of ops.slice(i, i + CHUNK_SIZE)) {
      apply(batch);
    }
    await batch.commit();
  }

  return {
    campaignsUpdated: matchingCampaigns.length,
    tasksUpdated: matchingTasks.length,
  };
}

export async function cleanupMistypedOwnerRecords(params: {
  campaigns: Campaign[];
  tasks: HotelTask[];
  staffMembers: StaffMember[];
  isAdmin: boolean;
}): Promise<number> {
  const { campaigns, tasks, staffMembers, isAdmin } = params;

  type BatchOp = (batch: ReturnType<typeof writeBatch>) => void;
  const ops: BatchOp[] = [];

  for (const c of campaigns) {
    if (!hasOwnerNameCorrection(c.owner)) continue;
    if (!isAdmin && c.status === 'Отменена') continue;
    const corrected = normalizeOwnerName(c.owner).slice(0, 100);
    if (!corrected || corrected === c.owner) continue;
    ops.push((batch) => {
      batch.update(doc(db, 'campaigns', c.id), {
        owner: corrected,
        updatedAt: serverTimestamp(),
      });
    });
  }

  for (const t of tasks) {
    if (!hasOwnerNameCorrection(t.owner)) continue;
    const corrected = normalizeOwnerName(t.owner).slice(0, 100);
    if (!corrected || corrected === t.owner) continue;
    ops.push((batch) => {
      batch.update(doc(db, 'tasks', t.id), {
        owner: corrected,
        updatedAt: serverTimestamp(),
      });
    });
  }

  if (isAdmin) {
    for (const m of staffMembers) {
      if (!hasOwnerNameCorrection(m.fullName)) continue;
      const corrected = normalizeOwnerName(m.fullName).slice(0, 120);
      if (!corrected || corrected === m.fullName) continue;
      ops.push((batch) => {
        batch.update(doc(db, 'staff', m.id), {
          fullName: corrected,
          updatedAt: serverTimestamp(),
        });
      });
    }
  }

  if (ops.length === 0) return 0;

  const CHUNK_SIZE = 35;
  let updated = 0;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    try {
      const batch = writeBatch(db);
      const chunk = ops.slice(i, i + CHUNK_SIZE);
      for (const apply of chunk) {
        apply(batch);
      }
      await batch.commit();
      updated += chunk.length;
    } catch {
      // Ignore silent background cleanup permission errors
    }
  }

  return updated;
}

export function exportStaffToCsv(
  members: StaffMember[],
  filename = 'landmark-creek-users.csv'
): void {
  const headers = [
    'Двете имена',
    'Отдел',
    'Права',
    'Статус',
    'Мейл за известяване 1',
    'Мейл за известяване 2',
    'Телефон',
    'Потребителско име',
    'Парола',
  ];

  const escapeCsv = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n\r;]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = members.map((m) =>
    [
      m.fullName,
      m.department,
      m.role,
      m.isActive === false ? 'Неактивен' : 'Активен',
      m.email1,
      m.email2,
      m.phone,
      m.username,
      m.hasPassword ? 'Зададена' : 'Не е зададена',
    ]
      .map(escapeCsv)
      .join(',')
  );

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
