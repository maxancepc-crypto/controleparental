import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  Timestamp,
} from 'firebase/firestore';
import { db } from './firebase';
import { AppUsage, ExtensionRequest, Family, FamilyMember, Profile, Rule, UsageDay } from './types';

function firestore() {
  if (!db) throw new Error('Firebase n’est pas configuré.');
  return db;
}

function profileFrom(data: DocumentData | undefined): Profile | null {
  if (!data) return null;
  return {
    id: String(data.id ?? ''),
    email: String(data.email ?? ''),
    display_name: String(data.display_name ?? ''),
    role: data.role === 'child' ? 'child' : 'parent',
    family_id: typeof data.family_id === 'string' ? data.family_id : null,
    avatar_url: typeof data.avatar_url === 'string' ? data.avatar_url : null,
    created_at: String(data.created_at ?? ''),
  };
}

function familyFrom(data: DocumentData | undefined): Family | null {
  if (!data) return null;
  return {
    id: String(data.id ?? ''),
    name: String(data.name ?? 'Ma famille'),
    created_by: String(data.created_by ?? ''),
    created_at: String(data.created_at ?? ''),
  };
}

function ruleFrom(data: DocumentData | undefined, id: string): Rule | null {
  if (!data) return null;
  return {
    id,
    child_id: String(data.child_id ?? id),
    family_id: String(data.family_id ?? ''),
    daily_limit_minutes: Math.max(0, Number(data.daily_limit_minutes ?? 120)),
    bedtime_start: String(data.bedtime_start ?? '21:00'),
    bedtime_end: String(data.bedtime_end ?? '07:00'),
    blocked_apps: Array.isArray(data.blocked_apps) ? data.blocked_apps.map(String) : [],
    is_paused: Boolean(data.is_paused),
    updated_at: String(data.updated_at ?? ''),
  };
}

function usageFrom(data: DocumentData | undefined, id: string): UsageDay | null {
  if (!data) return null;
  const byPackage: AppUsage[] = Array.isArray(data.by_package)
    ? data.by_package.map((item: DocumentData) => ({
        package_name: String(item.package_name ?? ''),
        app_name: String(item.app_name ?? 'Application'),
        minutes: Math.max(0, Number(item.minutes ?? 0)),
      }))
    : [];
  return {
    id,
    child_id: String(data.child_id ?? ''),
    family_id: String(data.family_id ?? ''),
    date: String(data.date ?? id),
    total_minutes: Math.max(0, Number(data.total_minutes ?? 0)),
    by_package: byPackage,
    source: data.source === 'manual' ? 'manual' : 'android',
    updated_at: String(data.updated_at ?? ''),
  };
}

export function localDayKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export async function getProfile(userId: string): Promise<Profile | null> {
  const snapshot = await getDoc(doc(firestore(), 'profiles', userId));
  return snapshot.exists() ? profileFrom(snapshot.data()) : null;
}

export async function getFamily(familyId: string): Promise<Family | null> {
  const snapshot = await getDoc(doc(firestore(), 'families', familyId));
  return snapshot.exists() ? familyFrom(snapshot.data()) : null;
}

export async function joinFamily(userId: string, inviteCode: string): Promise<void> {
  const database = firestore();
  const code = inviteCode.trim().toUpperCase();
  if (!code || code.length !== 16) throw new Error('Le code familial doit contenir 16 caractères.');
  const profileRef = doc(database, 'profiles', userId);
  const inviteRef = doc(database, 'inviteCodes', code);
  const createdAt = new Date().toISOString();

  await runTransaction(database, async (transaction) => {
    const [profileSnapshot, inviteSnapshot] = await Promise.all([
      transaction.get(profileRef),
      transaction.get(inviteRef),
    ]);
    if (!profileSnapshot.exists()) throw new Error('Profil introuvable.');
    const current = profileSnapshot.data();
    if (current.role !== 'child') throw new Error('Seul un compte enfant peut rejoindre une famille.');
    if (current.family_id) throw new Error('Ce compte est déjà associé à une famille.');
    if (!inviteSnapshot.exists()) throw new Error('Code familial invalide, expiré ou révoqué.');
    const invite = inviteSnapshot.data();
    const familyId = String(invite.family_id ?? '');
    if (!familyId || invite.code !== code || !invite.expires_at || invite.expires_at.toMillis() <= Date.now() || invite.revoked_at) {
      throw new Error('Code familial invalide, expiré ou révoqué.');
    }
    const memberRef = doc(database, 'families', familyId, 'members', userId);
    // Ne pas lire families/{familyId} ici : l’enfant n’est pas encore membre.
    // La règle de création du membre vérifie l’existence de la famille via getAfter.
    const memberSnapshot = await transaction.get(memberRef);
    if (memberSnapshot.exists()) throw new Error('Ce compte est déjà membre de cette famille.');
    const proofRef = doc(database, 'families', familyId, 'joinProofs', userId);
    transaction.set(proofRef, {
      user_id: userId,
      family_id: familyId,
      code,
      created_at: createdAt,
    });
    transaction.set(memberRef, {
      id: userId,
      family_id: familyId,
      user_id: userId,
      role: 'child',
      created_at: createdAt,
    });
    transaction.update(profileRef, { family_id: familyId });
  });
}

export async function getCurrentInviteCode(familyId: string): Promise<string | null> {
  const snapshot = await getDoc(doc(firestore(), 'families', familyId, 'private', 'invite'));
  if (!snapshot.exists()) return null;
  const data = snapshot.data();
  if (typeof data.code !== 'string' || !data.expires_at || data.expires_at.toMillis() <= Date.now()) return null;
  return data.code;
}

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
async function randomInviteCode(): Promise<string> {
  const { getRandomBytesAsync } = await import('expo-crypto');
  const bytes = await getRandomBytesAsync(16);
  return Array.from(bytes, (byte) => INVITE_ALPHABET[byte % INVITE_ALPHABET.length]).join('');
}
export async function rotateInviteCode(familyId: string): Promise<string> {
  const database = firestore();
  const privateRef = doc(database, 'families', familyId, 'private', 'invite');
  const newCode = await randomInviteCode();
  const now = new Date();
  const expiresAt = Timestamp.fromMillis(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  await runTransaction(database, async (transaction) => {
    const current = await transaction.get(privateRef);
    if (!current.exists()) throw new Error('Invitation introuvable.');
    const oldCode = String(current.data().code ?? '');
    if (!oldCode) throw new Error('Invitation introuvable.');
    transaction.update(doc(database, 'inviteCodes', oldCode), { revoked_at: Timestamp.fromDate(now) });
    transaction.set(doc(database, 'inviteCodes', newCode), {
      code: newCode, family_id: familyId, created_by: current.data().created_by,
      created_at: now.toISOString(), expires_at: expiresAt,
    });
    transaction.update(privateRef, { code: newCode, expires_at: expiresAt, updated_at: now.toISOString() });
  });
  return newCode;
}

export async function getChildOverviews(familyId: string): Promise<Array<{
  profile: Profile;
  rule: Rule | null;
  todayMinutes: number;
  todayUsage: UsageDay | null;
}>> {
  const database = firestore();
  const memberQuery = query(
    collection(database, 'families', familyId, 'members'),
    where('role', '==', 'child'),
  );
  const membersSnapshot = await getDocs(memberQuery);
  const today = localDayKey();
  return Promise.all(membersSnapshot.docs.map(async (memberDoc) => {
    const childId = memberDoc.id;
    const [profileSnap, ruleSnap, usageSnap] = await Promise.all([
      getDoc(doc(database, 'profiles', childId)),
      getDoc(doc(database, 'families', familyId, 'rules', childId)),
      getDoc(doc(database, 'families', familyId, 'usage', childId, 'days', today)),
    ]);
    const profile = profileFrom(profileSnap.data());
    if (!profile) return null;
    const usage = usageFrom(usageSnap.data(), today);
    return {
      profile,
      rule: ruleFrom(ruleSnap.data(), childId),
      todayMinutes: usage?.total_minutes ?? 0,
      todayUsage: usage,
    };
  })).then((values) => values.filter((value): value is NonNullable<typeof value> => value !== null));
}

export async function getRule(familyId: string, childId: string): Promise<Rule | null> {
  const snapshot = await getDoc(doc(firestore(), 'families', familyId, 'rules', childId));
  return snapshot.exists() ? ruleFrom(snapshot.data(), childId) : null;
}

export async function saveRule(familyId: string, childId: string, fields: Omit<Rule, 'id' | 'child_id' | 'family_id' | 'updated_at'>): Promise<void> {
  const updatedAt = new Date().toISOString();
  await setDoc(doc(firestore(), 'families', familyId, 'rules', childId), {
    child_id: childId,
    family_id: familyId,
    ...fields,
    updated_at: updatedAt,
  });
}

export async function removeChild(familyId: string, childId: string): Promise<void> {
  const database = firestore();
  const batch = writeBatch(database);
  batch.delete(doc(database, 'families', familyId, 'members', childId));
  batch.delete(doc(database, 'families', familyId, 'rules', childId));
  // Garder le profil cohérent avec l’adhésion supprimée permet à l’enfant de rejoindre
  // une autre famille ensuite. Les règles imposent cette mise à jour atomique.
  batch.update(doc(database, 'profiles', childId), { family_id: null });
  await batch.commit();
}

export async function leaveFamily(familyId: string, userId: string): Promise<void> {
  const database = firestore();
  const batch = writeBatch(database);
  batch.delete(doc(database, 'families', familyId, 'members', userId));
  batch.update(doc(database, 'profiles', userId), { family_id: null });
  await batch.commit();
}

export async function getUsageDay(familyId: string, childId: string, date: string): Promise<UsageDay | null> {
  const snapshot = await getDoc(doc(firestore(), 'families', familyId, 'usage', childId, 'days', date));
  return snapshot.exists() ? usageFrom(snapshot.data(), date) : null;
}

export async function getUsageDays(familyId: string, childId: string, count = 7): Promise<UsageDay[]> {
  const results = await Promise.all(Array.from({ length: count }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - index);
    const key = localDayKey(date);
    return getUsageDay(familyId, childId, key);
  }));
  return results.filter((day): day is UsageDay => day !== null).reverse();
}

export async function saveUsageDay(familyId: string, childId: string, apps: AppUsage[]): Promise<void> {
  const date = localDayKey();
  const uniqueApps = new Map<string, AppUsage>();
  for (const app of apps) {
    const key = app.package_name || app.app_name;
    const previous = uniqueApps.get(key);
    uniqueApps.set(key, {
      package_name: app.package_name,
      app_name: app.app_name,
      minutes: (previous?.minutes ?? 0) + Math.max(0, Math.floor(app.minutes)),
    });
  }
  const normalized = [...uniqueApps.values()].filter((app) => app.minutes > 0).sort((a, b) => b.minutes - a.minutes);
  await setDoc(doc(firestore(), 'families', familyId, 'usage', childId, 'days', date), {
    child_id: childId,
    family_id: familyId,
    date,
    total_minutes: normalized.reduce((total, app) => total + app.minutes, 0),
    by_package: normalized.slice(0, 30),
    source: 'android',
    updated_at: new Date().toISOString(),
  });
}

export async function listRequests(familyId: string, isParent: boolean, childId: string): Promise<ExtensionRequest[]> {
  const database = firestore();
  const requestsRef = collection(database, 'families', familyId, 'requests');
  const requestQuery = isParent
    ? query(requestsRef, orderBy('created_at', 'desc'))
    : query(requestsRef, where('child_id', '==', childId));
  const snapshot = await getDocs(requestQuery);
  const requests = snapshot.docs.map((requestDoc) => ({ id: requestDoc.id, ...requestDoc.data() } as ExtensionRequest));
  return isParent ? requests : requests.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function createRequest(
  familyId: string,
  childId: string,
  requestedMinutes: number,
  reason: string,
): Promise<void> {
  const database = firestore();
  const requestRef = doc(collection(database, 'families', familyId, 'requests'));
  const createdAt = new Date().toISOString();
  await setDoc(requestRef, {
    id: requestRef.id,
    child_id: childId,
    family_id: familyId,
    requested_minutes: requestedMinutes,
    reason: reason.trim(),
    status: 'pending',
    responded_by: null,
    responded_at: null,
    created_at: createdAt,
  });
}

export async function respondToRequest(requestId: string, familyId: string, parentId: string, status: 'approved' | 'denied'): Promise<void> {
  await updateDoc(doc(firestore(), 'families', familyId, 'requests', requestId), {
    status,
    responded_by: parentId,
    responded_at: new Date().toISOString(),
  });
}

export async function getProfilesByIds(ids: string[]): Promise<Record<string, Profile>> {
  const database = firestore();
  const profiles = await Promise.all(ids.map(async (id) => {
    const snapshot = await getDoc(doc(database, 'profiles', id));
    const profile = snapshot.exists() ? profileFrom(snapshot.data()) : null;
    return profile ? [id, profile] as const : null;
  }));
  return Object.fromEntries(profiles.filter((item): item is NonNullable<typeof item> => item !== null));
}

export async function hasFamilyMembership(familyId: string, userId: string): Promise<boolean> {
  const snapshot = await getDoc(doc(firestore(), 'families', familyId, 'members', userId));
  return snapshot.exists();
}
