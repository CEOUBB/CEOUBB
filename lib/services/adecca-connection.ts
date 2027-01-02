import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, lt, notInArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../../db/index.ts";
import {
  adeccaAccounts,
  adeccaCourses,
  adeccaFiles,
  adeccaLoginAttempts,
} from "../../db/schema.ts";
import { normalizeAccessEmail } from "../access-policy.ts";
import {
  AdeccaClient,
  AdeccaError,
  formatRut,
  parseAdeccaSession,
  type AdeccaSession,
} from "../adecca/live-client.ts";
import {
  ADECCA_CONSENT_VERSION,
  ADECCA_RESOURCE_ICON,
  adeccaNodeSchema,
  type AdeccaConnection,
  type AdeccaCourseContent,
  type AdeccaNode,
} from "../adecca/live-contract.ts";
import { keyedHash, seal, unseal } from "../adecca/vault.ts";

export const ADECCA_LOGIN_WINDOW_MS = 15 * 60 * 1000;
export const ADECCA_LOGIN_LIMIT = 5;
export const ADECCA_ORIGIN_FAILURE_LIMIT = 30;
const MAX_STORED_COURSES = 200;
const MAX_STORED_FILES = 2000;

type Account = typeof adeccaAccounts.$inferSelect;
type Courses = Awaited<ReturnType<AdeccaClient["courses"]>>["courses"];

// Implements: REQ-ADECCA-26
async function reserveLoginAttempt(identifier: string, address: string, userId?: string) {
  const db = getDb();
  const now = Date.now();
  const since = new Date(now - ADECCA_LOGIN_WINDOW_MS).toISOString();
  const subjects = [
    { value: `origin:${address}`, limit: ADECCA_ORIGIN_FAILURE_LIMIT },
    { value: `identifier:${formatRut(identifier).toLowerCase()}`, limit: ADECCA_LOGIN_LIMIT },
    ...(userId ? [{ value: `user:${userId}`, limit: ADECCA_LOGIN_LIMIT }] : []),
  ];
  const attempts = await Promise.all(
    subjects.map(async ({ value, limit }) => ({
      id: randomUUID(),
      limit,
      hash: await keyedHash(value),
    }))
  );
  const [, ...results] = await db.batch([
    db.delete(adeccaLoginAttempts).where(lt(adeccaLoginAttempts.createdAt, since)),
    ...attempts.map(({ id, limit, hash }) =>
      db.run(sql`
        INSERT INTO adecca_login_attempts (id, key_hash, created_at)
        SELECT ${id}, ${hash}, ${new Date(now).toISOString()}
        WHERE (SELECT count(*) FROM adecca_login_attempts WHERE key_hash = ${hash}) < ${limit}
      `)
    ),
  ]);

  if (results.some((result) => result.rowsAffected === 0)) throw new AdeccaError("rate-limited");
  return attempts[0]!.id;
}

// Implements: REQ-ADECCA-22, REQ-ADECCA-24
export async function openAdeccaAccount(input: {
  identifier: string;
  password: string;
  address: string;
  userId?: string;
}) {
  const originAttempt = await reserveLoginAttempt(input.identifier, input.address, input.userId);
  const client = new AdeccaClient();
  await client.login(input.identifier, input.password);
  await getDb().delete(adeccaLoginAttempts).where(eq(adeccaLoginAttempts.id, originAttempt));

  try {
    const { adeccaUserId, courses } = await client.courses();
    const { email, name } = await client.profile();
    return { client, adeccaUserId, courses, name, email: normalizeAccessEmail(email) };
  } catch (error) {
    await closeAdeccaSession(client);
    throw error;
  }
}

export async function closeAdeccaSession(client: AdeccaClient): Promise<void> {
  try {
    await client.logout();
  } catch (error) {
    if (!(error instanceof AdeccaError)) throw error;
  }
}

// Implements: REQ-ADECCA-22
export async function requireLinkableAccount(adeccaUserId: string, userId?: string) {
  const rows = await getDb()
    .select({ userId: adeccaAccounts.userId, adeccaUserId: adeccaAccounts.adeccaUserId })
    .from(adeccaAccounts)
    .where(
      or(
        eq(adeccaAccounts.adeccaUserId, adeccaUserId),
        userId ? eq(adeccaAccounts.userId, userId) : undefined
      )
    )
    .limit(2);

  if (rows.some((row) => row.adeccaUserId === adeccaUserId && row.userId !== userId))
    throw new AdeccaError("already-linked");

  if (rows.some((row) => row.adeccaUserId !== adeccaUserId))
    throw new AdeccaError("different-account");
}

// Implements: REQ-ADECCA-21, REQ-ADECCA-22, REQ-ADECCA-25
export async function linkAdeccaAccount(input: {
  userId: string;
  adeccaUserId: string;
  consentVersion: string;
  session: AdeccaSession;
  courses: Courses;
}): Promise<void> {
  const now = new Date().toISOString();
  const connection = {
    consentVersion: input.consentVersion,
    consentedAt: now,
    sessionCipher: await sealSession(input.userId, input.session),
    sessionExpiresAt: new Date(input.session.expiresAt).toISOString(),
    updatedAt: now,
  };

  try {
    await getDb()
      .insert(adeccaAccounts)
      .values({
        userId: input.userId,
        adeccaUserId: input.adeccaUserId,
        createdAt: now,
        ...connection,
      })
      .onConflictDoUpdate({
        target: adeccaAccounts.userId,
        set: connection,
        setWhere: eq(adeccaAccounts.adeccaUserId, input.adeccaUserId),
      });
  } catch (error) {
    await requireLinkableAccount(input.adeccaUserId, input.userId);
    throw error;
  }
  await requireLinkableAccount(input.adeccaUserId, input.userId);
  await saveCourses(input.userId, input.courses);
}

function sealSession(userId: string, session: AdeccaSession) {
  return seal(`session:${userId}`, JSON.stringify(session));
}

async function readSession(account: Account): Promise<AdeccaSession | null> {
  if (!account.sessionCipher) return null;

  try {
    const session = parseAdeccaSession(
      await unseal(`session:${account.userId}`, account.sessionCipher)
    );
    return session.expiresAt > Date.now() ? session : null;
  } catch {
    return null;
  }
}

async function findAccount(userId: string): Promise<Account | undefined> {
  const rows = await getDb()
    .select()
    .from(adeccaAccounts)
    .where(eq(adeccaAccounts.userId, userId))
    .limit(1);
  return rows[0];
}

// Implements: REQ-ADECCA-25, REQ-ADECCA-27
async function withAdeccaSession<T>(
  userId: string,
  run: (client: AdeccaClient) => Promise<T>
): Promise<T> {
  const account = await findAccount(userId);

  if (!account) throw new AdeccaError("not-connected");
  const session = await readSession(account);

  if (!account.sessionCipher || !session) {
    await replaceSession(account, null);
    throw new AdeccaError("expired");
  }
  const client = new AdeccaClient({ session });

  try {
    const result = await run(client);

    if (JSON.stringify(client.session) !== JSON.stringify(session))
      await replaceSession(account, client.session);
    return result;
  } catch (error) {
    if (error instanceof AdeccaError && error.reason === "expired")
      await replaceSession(account, null);
    throw error;
  }
}

async function replaceSession(account: Account, session: AdeccaSession | null): Promise<void> {
  if (!account.sessionCipher) return;
  await getDb()
    .update(adeccaAccounts)
    .set({
      sessionCipher: session && (await sealSession(account.userId, session)),
      sessionExpiresAt: session && new Date(session.expiresAt).toISOString(),
      updatedAt: new Date().toISOString(),
    })
    .where(
      and(
        eq(adeccaAccounts.userId, account.userId),
        eq(adeccaAccounts.sessionCipher, account.sessionCipher)
      )
    );
}

// Implements: REQ-ADECCA-28
async function saveCourses(userId: string, courses: Courses): Promise<void> {
  const db = getDb();
  const updatedAt = new Date().toISOString();
  const markPrevious = db
    .update(adeccaCourses)
    .set({ current: false })
    .where(eq(adeccaCourses.userId, userId));
  const markSynced = db
    .update(adeccaAccounts)
    .set({ coursesSyncedAt: updatedAt })
    .where(eq(adeccaAccounts.userId, userId));

  if (!courses.length) {
    await db.batch([markPrevious, markSynced]);
    return;
  }
  const rows = courses.map((course, position) => ({
    id: randomUUID(),
    userId,
    position,
    current: true,
    updatedAt,
    ...course,
  }));
  await db.batch([
    markPrevious,
    db
      .insert(adeccaCourses)
      .values(rows)
      .onConflictDoUpdate({
        target: [adeccaCourses.userId, adeccaCourses.adeccaCourseId],
        set: {
          name: sql`excluded.name`,
          coordinator: sql`excluded.coordinator`,
          period: sql`excluded.period`,
          campus: sql`excluded.campus`,
          position: sql`excluded.position`,
          current: true,
          updatedAt,
        },
      }),
    markSynced,
  ]);
}

// Implements: REQ-ADECCA-28
export async function syncAdeccaCourses(userId: string): Promise<void> {
  const [account, { adeccaUserId, courses }] = await Promise.all([
    findAccount(userId),
    withAdeccaSession(userId, (client) => client.courses()),
  ]);

  if (adeccaUserId !== account?.adeccaUserId) throw new AdeccaError("different-account");
  await saveCourses(userId, courses);
}

// Implements: REQ-ADECCA-28
export async function adeccaConnection(
  userId: string,
  eligible: boolean
): Promise<AdeccaConnection> {
  const account = await findAccount(userId);

  if (!account) return { state: "disconnected", eligible };
  const courses = await getDb()
    .select({
      id: adeccaCourses.id,
      name: adeccaCourses.name,
      coordinator: adeccaCourses.coordinator,
      period: adeccaCourses.period,
      campus: adeccaCourses.campus,
      current: adeccaCourses.current,
    })
    .from(adeccaCourses)
    .where(eq(adeccaCourses.userId, userId))
    .orderBy(desc(adeccaCourses.current), asc(adeccaCourses.position), asc(adeccaCourses.id))
    .limit(MAX_STORED_COURSES);
  return {
    state: (await readSession(account)) ? "connected" : "expired",
    consented: account.consentVersion === ADECCA_CONSENT_VERSION,
    sessionExpiresAt: account.sessionExpiresAt,
    syncedAt: account.coursesSyncedAt,
    courses,
  };
}

async function requireCourse(userId: string, courseId: string) {
  const rows = await getDb()
    .select()
    .from(adeccaCourses)
    .where(and(eq(adeccaCourses.id, courseId), eq(adeccaCourses.userId, userId)))
    .limit(1);

  if (!rows[0]) throw new AdeccaError("not-found");
  return rows[0];
}

function storedTree(treeJson: string | null): AdeccaNode[] | null {
  return treeJson === null ? null : z.array(adeccaNodeSchema).parse(JSON.parse(treeJson));
}

// Implements: REQ-ADECCA-28, REQ-ADECCA-29
export async function adeccaCourseContent(
  userId: string,
  courseId: string
): Promise<AdeccaCourseContent> {
  const course = await requireCourse(userId, courseId);
  const files = await getDb()
    .select()
    .from(adeccaFiles)
    .where(and(eq(adeccaFiles.userId, userId), eq(adeccaFiles.courseId, courseId)))
    .orderBy(asc(adeccaFiles.moduleId), asc(adeccaFiles.position), asc(adeccaFiles.id))
    .limit(MAX_STORED_FILES);
  const byModule = Object.groupBy(files, (file) => file.moduleId);
  return {
    course: {
      id: course.id,
      name: course.name,
      coordinator: course.coordinator,
      period: course.period,
      campus: course.campus,
      current: course.current,
    },
    tree: storedTree(course.treeJson),
    syncedAt: course.treeSyncedAt,
    files: Object.fromEntries(
      Object.entries(byModule).map(([moduleId, entries = []]) => [
        moduleId,
        entries.map(({ id, name, size, date, description }) => ({
          id,
          name,
          size,
          date,
          description,
        })),
      ])
    ),
  };
}

// Implements: REQ-ADECCA-28
export async function syncAdeccaCourse(
  userId: string,
  courseId: string
): Promise<AdeccaCourseContent> {
  const course = await requireCourse(userId, courseId);
  const tree = await withAdeccaSession(userId, (client) =>
    client.courseTree(course.adeccaCourseId)
  );
  await getDb()
    .update(adeccaCourses)
    .set({ treeJson: JSON.stringify(tree), treeSyncedAt: new Date().toISOString() })
    .where(and(eq(adeccaCourses.id, courseId), eq(adeccaCourses.userId, userId)));
  return adeccaCourseContent(userId, courseId);
}

function findNode(nodes: AdeccaNode[], id: string): AdeccaNode | undefined {
  return nodes
    .values()
    .map((node) => (node.type === "item" && node.id === id ? node : findNode(node.children, id)))
    .find((node) => node !== undefined);
}

// Implements: REQ-ADECCA-29
export async function syncAdeccaModule(
  userId: string,
  courseId: string,
  moduleId: string
): Promise<AdeccaCourseContent> {
  const course = await requireCourse(userId, courseId);
  const node = findNode(storedTree(course.treeJson) ?? [], moduleId);

  if (!node) throw new AdeccaError("not-found");

  if (node.icon !== ADECCA_RESOURCE_ICON) throw new AdeccaError("not-available");
  const files = await withAdeccaSession(userId, (client) =>
    client.moduleFiles(course.adeccaCourseId, moduleId)
  );
  const db = getDb();
  const updatedAt = new Date().toISOString();
  const rows = await Promise.all(
    files.map(async ({ link, ...file }, position) => ({
      id: randomUUID(),
      userId,
      courseId,
      moduleId,
      position,
      updatedAt,
      linkCipher: await seal(`file:${userId}:${file.adeccaFileId}`, link),
      ...file,
    }))
  );
  const removeMissing = db.delete(adeccaFiles).where(
    and(
      eq(adeccaFiles.userId, userId),
      eq(adeccaFiles.courseId, courseId),
      eq(adeccaFiles.moduleId, moduleId),
      notInArray(
        adeccaFiles.adeccaFileId,
        files.map((file) => file.adeccaFileId)
      )
    )
  );

  if (!rows.length) {
    await removeMissing;
    return adeccaCourseContent(userId, courseId);
  }
  await db.batch([
    removeMissing,
    db
      .insert(adeccaFiles)
      .values(rows)
      .onConflictDoUpdate({
        target: [adeccaFiles.courseId, adeccaFiles.moduleId, adeccaFiles.adeccaFileId],
        set: {
          name: sql`excluded.name`,
          size: sql`excluded.size`,
          date: sql`excluded.date`,
          description: sql`excluded.description`,
          position: sql`excluded.position`,
          linkCipher: sql`excluded.link_cipher`,
          updatedAt,
        },
      }),
  ]);
  return adeccaCourseContent(userId, courseId);
}

// Implements: REQ-ADECCA-29
export async function downloadAdeccaFile(userId: string, fileId: string) {
  const rows = await getDb()
    .select()
    .from(adeccaFiles)
    .where(and(eq(adeccaFiles.id, fileId), eq(adeccaFiles.userId, userId)))
    .limit(1);
  const file = rows[0];

  if (!file) throw new AdeccaError("not-found");
  const link = await unseal(`file:${userId}:${file.adeccaFileId}`, file.linkCipher);
  return {
    name: file.name,
    response: await withAdeccaSession(userId, (client) => client.download(link)),
  };
}

// Implements: REQ-ADECCA-25
export async function disconnectAdecca(userId: string): Promise<void> {
  const account = await findAccount(userId);

  if (!account) return;
  const session = await readSession(account);
  const db = getDb();
  await db.batch([
    db.delete(adeccaFiles).where(eq(adeccaFiles.userId, userId)),
    db.delete(adeccaCourses).where(eq(adeccaCourses.userId, userId)),
    db.delete(adeccaAccounts).where(eq(adeccaAccounts.userId, userId)),
  ]);

  if (session) await closeAdeccaSession(new AdeccaClient({ session }));
}

// Implements: REQ-ADECCA-25, REQ-ADECCA-26
export async function purgeAdeccaSecrets(): Promise<void> {
  const db = getDb();
  const now = Date.now();
  const expired = db
    .select({ userId: adeccaAccounts.userId })
    .from(adeccaAccounts)
    .where(lt(adeccaAccounts.sessionExpiresAt, new Date(now).toISOString()))
    .limit(500);
  await db.batch([
    db
      .update(adeccaAccounts)
      .set({ sessionCipher: null, sessionExpiresAt: null })
      .where(inArray(adeccaAccounts.userId, expired)),
    db
      .delete(adeccaLoginAttempts)
      .where(
        lt(adeccaLoginAttempts.createdAt, new Date(now - ADECCA_LOGIN_WINDOW_MS).toISOString())
      ),
  ]);
}
