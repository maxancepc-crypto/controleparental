import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test, { after, before } from 'node:test';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  runTransaction,
  setDoc,
  where,
  writeBatch,
  Timestamp,
} from 'firebase/firestore';

const projectId = 'demo-parental-control';
const familyA = 'family-a';
const familyB = 'family-b';
const parentA = 'parent-a';
const parentB = 'parent-b';
const childA = 'child-a';
const childB = 'child-b';
const inviteA = 'ABCDEFGHJKLMNPQ2';
const inviteB = 'KLMNPQRS23456789';
const expiresAt = Timestamp.fromDate(new Date('2099-01-01T00:00:00.000Z'));
let testEnv;

const profile = (id, role, family_id = null) => ({
  id,
  email: `${id}@example.test`,
  display_name: id,
  role,
  family_id,
  avatar_url: null,
  created_at: '2026-01-01T00:00:00.000Z',
});

const family = (id, created_by) => ({
  id,
  name: `Famille ${id}`,
  created_by,
  created_at: '2026-01-01T00:00:00.000Z',
});

const member = (familyId, id, role) => ({
  id,
  family_id: familyId,
  user_id: id,
  role,
  created_at: '2026-01-01T00:00:00.000Z',
});

async function seedFamily(familyId, parentId, inviteCode, childId = null) {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const database = context.firestore();
    await setDoc(doc(database, 'families', familyId), family(familyId, parentId));
    await setDoc(doc(database, 'profiles', parentId), profile(parentId, 'parent', familyId));
    await setDoc(doc(database, 'families', familyId, 'members', parentId), member(familyId, parentId, 'parent'));
    await setDoc(doc(database, 'inviteCodes', inviteCode), {
      family_id: familyId,
      created_by: parentId,
      code: inviteCode,
      expires_at: expiresAt,
      created_at: '2026-01-01T00:00:00.000Z',
    });
    await setDoc(doc(database, 'families', familyId, 'private', 'invite'), {
      family_id: familyId, code: inviteCode, created_by: parentId, expires_at: expiresAt,
      updated_at: '2026-01-01T00:00:00.000Z',
    });
    if (childId) {
      await setDoc(doc(database, 'profiles', childId), profile(childId, 'child', familyId));
      await setDoc(doc(database, 'families', familyId, 'members', childId), member(familyId, childId, 'child'));
    }
  });
}

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId,
    firestore: {
      rules: readFileSync('firestore.rules', 'utf8'),
      host: '127.0.0.1',
      port: 8080,
    },
  });
});

after(async () => {
  await testEnv.cleanup();
});

test('reproduit le batch réel d’inscription parent et crée famille, membre, invitation et profil', async () => {
  await testEnv.clearFirestore();
  const parent = testEnv.authenticatedContext(parentA).firestore();
  const familyRef = doc(collection(parent, 'families'));
  const inviteCode = inviteA;
  const batch = writeBatch(parent);
  batch.set(familyRef, family(familyRef.id, parentA));
  batch.set(doc(parent, 'families', familyRef.id, 'members', parentA), member(familyRef.id, parentA, 'parent'));
  batch.set(doc(parent, 'inviteCodes', inviteCode), {
    code: inviteCode, family_id: familyRef.id, created_by: parentA,
    created_at: '2026-01-01T00:00:00.000Z', expires_at: expiresAt,
  });
  batch.set(doc(parent, 'families', familyRef.id, 'private', 'invite'), {
    family_id: familyRef.id, code: inviteCode, created_by: parentA, expires_at: expiresAt,
    updated_at: '2026-01-01T00:00:00.000Z',
  });
  batch.set(doc(parent, 'profiles', parentA), profile(parentA, 'parent', familyRef.id));

  await assertSucceeds(batch.commit());
  const storedFamily = await getDoc(doc(parent, 'families', familyRef.id));
  const storedProfile = await getDoc(doc(parent, 'profiles', parentA));
  assert.equal(storedFamily.data().created_by, parentA);
  assert.equal(storedProfile.data().family_id, familyRef.id);
});

test('un enfant ne lit pas la famille avant adhésion, mais une invitation valide permet l’adhésion atomique', async () => {
  await testEnv.clearFirestore();
  await seedFamily(familyA, parentA, inviteA);
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'profiles', childA), profile(childA, 'child'));
  });

  const child = testEnv.authenticatedContext(childA).firestore();
  await assertFails(getDoc(doc(child, 'families', familyA)));
  const batch = writeBatch(child);
  batch.set(doc(child, 'families', familyA, 'joinProofs', childA), { user_id: childA, family_id: familyA, code: inviteA, created_at: '2026-01-02T00:00:00.000Z' });
  batch.set(doc(child, 'families', familyA, 'members', childA), member(familyA, childA, 'child'));
  batch.update(doc(child, 'profiles', childA), { family_id: familyA });
  await assertSucceeds(batch.commit());
});

test('le parcours de saisie associe un enfant avec une transaction Firestore', async () => {
  await testEnv.clearFirestore();
  await seedFamily(familyA, parentA, inviteA);
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'profiles', childA), profile(childA, 'child'));
  });

  const child = testEnv.authenticatedContext(childA).firestore();
  const profileRef = doc(child, 'profiles', childA);
  const inviteRef = doc(child, 'inviteCodes', inviteA);
  const familyId = familyA;
  await runTransaction(child, async (transaction) => {
    const [profileSnapshot, inviteSnapshot] = await Promise.all([
      transaction.get(profileRef),
      transaction.get(inviteRef),
    ]);
    assert.equal(profileSnapshot.data().role, 'child');
    assert.equal(inviteSnapshot.data().family_id, familyId);
    const memberRef = doc(child, 'families', familyId, 'members', childA);
    const memberSnapshot = await transaction.get(memberRef);
    assert.equal(memberSnapshot.exists(), false);

    transaction.set(doc(child, 'families', familyId, 'joinProofs', childA), {
      user_id: childA, family_id: familyId, code: inviteA, created_at: '2026-01-02T00:00:00.000Z',
    });
    transaction.set(memberRef, member(familyId, childA, 'child'));
    transaction.update(profileRef, { family_id: familyId });
  });

  const storedProfile = await getDoc(profileRef);
  assert.equal(storedProfile.data().family_id, familyId);
  await assertSucceeds(getDoc(doc(child, 'families', familyId)));
});

test('un membre enfant seul est refusé et ne peut pas rattacher le profil', async () => {
  await testEnv.clearFirestore();
  await seedFamily(familyA, parentA, inviteA);
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'profiles', childA), profile(childA, 'child'));
  });
  const child = testEnv.authenticatedContext(childA).firestore();
  const batch = writeBatch(child);
  batch.set(doc(child, 'families', familyA, 'members', childA), member(familyA, childA, 'child'));
  await assertFails(batch.commit());
  const storedProfile = await getDoc(doc(child, 'profiles', childA));
  assert.equal(storedProfile.data().family_id, null);
});

test('une invitation invalide est refusée et ne permet pas de rattacher le profil', async () => {
  await testEnv.clearFirestore();
  await seedFamily(familyA, parentA, inviteA);
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'profiles', childA), profile(childA, 'child'));
  });

  const child = testEnv.authenticatedContext(childA).firestore();
  const batch = writeBatch(child);
  batch.set(doc(child, 'families', familyA, 'members', childA), member(familyA, childA, 'child', 'INVALID123'));
  batch.update(doc(child, 'profiles', childA), { family_id: familyA });
  await assertFails(batch.commit());
  const storedProfile = await getDoc(doc(child, 'profiles', childA));
  assert.equal(storedProfile.data().family_id, null);
});

test('deux familles sont isolées entre elles pour les familles, membres et profils', async () => {
  await testEnv.clearFirestore();
  await seedFamily(familyA, parentA, inviteA, childA);
  await seedFamily(familyB, parentB, inviteB, childB);

  const parent = testEnv.authenticatedContext(parentA).firestore();
  const child = testEnv.authenticatedContext(childA).firestore();
  await assertSucceeds(getDoc(doc(parent, 'families', familyA)));
  await assertFails(getDoc(doc(parent, 'families', familyB)));
  await assertSucceeds(getDoc(doc(parent, 'profiles', childA)));
  await assertFails(getDoc(doc(parent, 'profiles', childB)));
  await assertFails(getDocs(query(collection(parent, 'families', familyB, 'members'))));
  await assertSucceeds(getDoc(doc(child, 'families', familyA, 'members', childA)));
  await assertFails(getDoc(doc(child, 'families', familyB, 'members', childB)));
});

test('les requêtes parent et enfant ne voient que les demandes autorisées', async () => {
  await testEnv.clearFirestore();
  await seedFamily(familyA, parentA, inviteA, childA);
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const database = context.firestore();
    await setDoc(doc(database, 'families', familyA, 'requests', 'request-a'), {
      id: 'request-a', family_id: familyA, child_id: childA, requested_minutes: 15,
      reason: 'Devoirs', status: 'pending', responded_by: null, responded_at: null,
      created_at: '2026-01-02T00:00:00.000Z',
    });
    await setDoc(doc(database, 'families', familyA, 'requests', 'request-other'), {
      id: 'request-other', family_id: familyA, child_id: childB, requested_minutes: 20,
      reason: 'Lecture', status: 'pending', responded_by: null, responded_at: null,
      created_at: '2026-01-03T00:00:00.000Z',
    });
  });

  const parent = testEnv.authenticatedContext(parentA).firestore();
  const child = testEnv.authenticatedContext(childA).firestore();
  const parentRequests = await assertSucceeds(getDocs(query(
    collection(parent, 'families', familyA, 'requests'), orderBy('created_at', 'desc'),
  )));
  assert.equal(parentRequests.size, 2);
  const childRequests = await assertSucceeds(getDocs(query(
    collection(child, 'families', familyA, 'requests'), where('child_id', '==', childA),
  )));
  assert.deepEqual(childRequests.docs.map((item) => item.id), ['request-a']);
  await assertFails(getDocs(query(collection(child, 'families', familyA, 'requests'))));

  const response = writeBatch(parent);
  response.update(doc(parent, 'families', familyA, 'requests', 'request-a'), {
    status: 'approved', responded_by: parentA, responded_at: '2026-01-03T00:00:00.000Z',
  });
  await assertSucceeds(response.commit());
});

test('le parent retire un enfant et la dissociation atomique libère son profil', async () => {
  await testEnv.clearFirestore();
  await seedFamily(familyA, parentA, inviteA, childA);
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'families', familyA, 'rules', childA), {
      child_id: childA, family_id: familyA, daily_limit_minutes: 60, blocked_apps: [],
    });
  });

  const parent = testEnv.authenticatedContext(parentA).firestore();
  const batch = writeBatch(parent);
  batch.delete(doc(parent, 'families', familyA, 'members', childA));
  batch.delete(doc(parent, 'families', familyA, 'rules', childA));
  batch.update(doc(parent, 'profiles', childA), { family_id: null });
  await assertSucceeds(batch.commit());
  await assertFails(getDoc(doc(testEnv.authenticatedContext(childA).firestore(), 'families', familyA)));
  const profileAfterRemoval = await getDoc(doc(testEnv.authenticatedContext(childA).firestore(), 'profiles', childA));
  assert.equal(profileAfterRemoval.data().family_id, null);
});

test('un enfant peut se dissocier lui-même, mais ne peut pas dissocier un autre enfant', async () => {
  await testEnv.clearFirestore();
  await seedFamily(familyA, parentA, inviteA, childA);
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'profiles', childB), profile(childB, 'child', familyA));
    await setDoc(doc(context.firestore(), 'families', familyA, 'members', childB), member(familyA, childB, 'child'));
  });

  const child = testEnv.authenticatedContext(childA).firestore();
  const leave = writeBatch(child);
  leave.delete(doc(child, 'families', familyA, 'members', childA));
  leave.update(doc(child, 'profiles', childA), { family_id: null });
  await assertSucceeds(leave.commit());

  const forbidden = writeBatch(child);
  forbidden.delete(doc(child, 'families', familyA, 'members', childB));
  forbidden.update(doc(child, 'profiles', childB), { family_id: null });
  await assertFails(forbidden.commit());
});

test('le secret n’est pas dans la famille et le sous-document privé est parent-only', async () => {
  await testEnv.clearFirestore();
  await seedFamily(familyA, parentA, inviteA, childA);
  const child = testEnv.authenticatedContext(childA).firestore();
  const parent = testEnv.authenticatedContext(parentA).firestore();
  const familySnapshot = await assertSucceeds(getDoc(doc(child, 'families', familyA)));
  assert.equal('invite_code' in familySnapshot.data(), false);
  await assertFails(getDoc(doc(child, 'families', familyA, 'private', 'invite')));
  await assertFails(getDoc(doc(child, 'inviteCodes', inviteA)));
  await assertFails(getDoc(doc(child, 'families', familyA, 'joinProofs', childA)));
  await assertSucceeds(getDoc(doc(parent, 'families', familyA, 'joinProofs', childA)));
  const privateInvite = await assertSucceeds(getDoc(doc(parent, 'families', familyA, 'private', 'invite')));
  assert.equal(privateInvite.data().code, inviteA);
});

test('une invitation expirée ou révoquée ne permet pas de rejoindre, même si le code est connu', async () => {
  await testEnv.clearFirestore();
  await seedFamily(familyA, parentA, inviteA);
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const database = context.firestore();
    await setDoc(doc(database, 'inviteCodes', 'EXPIREDABCDEFGH2'), {
      code: 'EXPIREDABCDEFGH2', family_id: familyA, created_by: parentA,
      created_at: '2026-01-01T00:00:00.000Z', expires_at: Timestamp.fromDate(new Date('2020-01-01T00:00:00.000Z')),
    });
    await setDoc(doc(database, 'inviteCodes', 'REVOKEDABCDEFGH2'), {
      code: 'REVOKEDABCDEFGH2', family_id: familyA, created_by: parentA,
      created_at: '2026-01-01T00:00:00.000Z', expires_at: expiresAt,
      revoked_at: Timestamp.fromDate(new Date('2026-01-01T00:00:00.000Z')),
    });
    await setDoc(doc(database, 'profiles', childA), profile(childA, 'child'));
  });
  const child = testEnv.authenticatedContext(childA).firestore();
  for (const code of ['EXPIREDABCDEFGH2', 'REVOKEDABCDEFGH2']) {
    const batch = writeBatch(child);
    batch.set(doc(child, 'families', familyA, 'joinProofs', childA), { user_id: childA, family_id: familyA, code, created_at: '2026-01-02T00:00:00.000Z' });
    batch.set(doc(child, 'families', familyA, 'members', childA), member(familyA, childA, 'child'));
    batch.update(doc(child, 'profiles', childA), { family_id: familyA });
    await assertFails(batch.commit());
  }
  const profileAfter = await getDoc(doc(child, 'profiles', childA));
  assert.equal(profileAfter.data().family_id, null);
});

test('la rotation révoque atomiquement l’ancien code et reste parent-only', async () => {
  await testEnv.clearFirestore();
  await seedFamily(familyA, parentA, inviteA, childA);
  const nextInvite = 'RSTUVWXYZ2345678';
  const parent = testEnv.authenticatedContext(parentA).firestore();
  const rotated = writeBatch(parent);
  rotated.update(doc(parent, 'inviteCodes', inviteA), { revoked_at: Timestamp.fromDate(new Date('2026-01-04T00:00:00.000Z')) });
  rotated.set(doc(parent, 'inviteCodes', nextInvite), {
    code: nextInvite, family_id: familyA, created_by: parentA,
    created_at: '2026-01-04T00:00:00.000Z', expires_at: expiresAt,
  });
  rotated.update(doc(parent, 'families', familyA, 'private', 'invite'), {
    family_id: familyA, code: nextInvite, expires_at: expiresAt, updated_at: '2026-01-04T00:00:00.000Z',
  });
  await assertSucceeds(rotated.commit());
  assert.equal((await assertSucceeds(getDoc(doc(parent, 'families', familyA, 'private', 'invite')))).data().code, nextInvite);
  const child = testEnv.authenticatedContext(childA).firestore();
  await assertFails(getDoc(doc(child, 'inviteCodes', inviteA)));
  await assertFails(getDoc(doc(child, 'inviteCodes', nextInvite)));
});
