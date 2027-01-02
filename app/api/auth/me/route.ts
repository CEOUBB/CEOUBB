import { and, asc, eq, gt } from "drizzle-orm";
import { getDb } from "../../../../db/index.ts";
import {
  adeccaImports,
  assistantAssignments,
  gradeAuditLogs,
  matriculas,
  matriculasPendientes,
  moodleImports,
  secciones,
  sessions,
  solicitudesSoporte,
  users,
} from "../../../../db/schema.ts";
import { interopResources, interopTools } from "../../../../db/interop-schema.ts";
import { adeccaConfigured } from "../../../../lib/adecca/vault.ts";
import { expiredSessionCookie, getSessionUser } from "../../../../lib/auth.ts";
import { disconnectAdecca } from "../../../../lib/services/adecca-connection.ts";
import {
  deleteFirebaseAccountData,
  revokeFirebaseAccess,
} from "../../../../lib/services/firebase-revocation.ts";
import {
  AVATAR_CONTENT_TYPES,
  avatarStoragePath,
  deleteAvatarObject,
  firebaseUid,
} from "../../../../lib/services/user-profile.ts";
import {
  MAX_PAGE_SIZE,
  listUserSections,
  listUserSectionMemberships,
} from "../../../../lib/services/academic-catalog.ts";

const UNAUTHORIZED = 401;

// Implements: REQ-PERF-01, REQ-PERF-02
export async function GET(request: Request) {
  const user = await getSessionUser(request);
  if (!user)
    return Response.json({ user: null }, { headers: { "Cache-Control": "private, no-store" } });
  const includeSections = new URL(request.url).searchParams.get("includeSections") === "1";
  if (!includeSections) {
    const memberships = await listUserSectionMemberships(user.id, { limit: MAX_PAGE_SIZE }).catch(
      () => []
    );
    const sectionIds = memberships.map((membership) => membership.sectionId);
    const response = Response.json({ user, sectionIds, memberships });
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
  const [current, archived] = await Promise.all([
    listUserSections(user.id, { limit: MAX_PAGE_SIZE, scope: "current" }).catch(() => ({
      items: [],
      nextCursor: null,
    })),
    listUserSections(user.id, { limit: MAX_PAGE_SIZE, scope: "archived" }).catch(() => ({
      items: [],
      nextCursor: null,
    })),
  ]);
  const memberships = current.items.map((section) => ({
    sectionId: section.seccionId,
    role: section.rolSeccion,
  }));
  const sectionIds = current.items.map((section) => section.seccionId);
  return Response.json(
    {
      user,
      sectionIds,
      memberships,
      sections: [...current.items, ...archived.items],
      archivedNextCursor: archived.nextCursor,
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

async function enrolledSectionIds(userId: string): Promise<string[]> {
  const db = getDb();
  const sectionIds: string[] = [];
  let page: { id: string }[];

  do {
    page = await db
      .select({ id: matriculas.seccionId })
      .from(matriculas)
      .where(
        and(eq(matriculas.usuarioId, userId), gt(matriculas.seccionId, sectionIds.at(-1) ?? ""))
      )
      .orderBy(asc(matriculas.seccionId))
      .limit(MAX_PAGE_SIZE);
    sectionIds.push(...page.map(({ id }) => id));
  } while (page.length === MAX_PAGE_SIZE);

  return sectionIds;
}

// Implements: REQ-DATA-01, REQ-API-02, REQ-SEC-13, REQ-SEC-14, REQ-ADECCA-25
export async function DELETE(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return Response.json({ error: "Origen no autorizado." }, { status: 403 });
  }

  const user = await getSessionUser(request);
  if (!user) return Response.json({ error: "Inicia sesión." }, { status: UNAUTHORIZED });
  if (user.role === "owner") {
    return Response.json({ error: "La cuenta propietaria no puede eliminarse." }, { status: 400 });
  }

  const db = getDb();

  const activeSections = await db
    .select({ id: secciones.id })
    .from(secciones)
    .where(eq(secciones.docenteId, user.id))
    .limit(1);

  if (activeSections.length > 0) {
    return Response.json(
      {
        error:
          "No es posible eliminar la cuenta porque figura como docente a cargo de secciones académicas. Reasigne las secciones antes de proceder.",
      },
      { status: 409 }
    );
  }

  try {
    const sectionIds = await enrolledSectionIds(user.id);
    await revokeFirebaseAccess(user.id, true);
    await deleteFirebaseAccountData(user.id, sectionIds);
    if (user.photoUrl && !user.id.startsWith("dev:")) {
      try {
        const uid = firebaseUid(user.id);
        const results = await Promise.allSettled(
          AVATAR_CONTENT_TYPES.map((contentType) =>
            deleteAvatarObject(avatarStoragePath(uid, contentType))
          )
        );
        for (const result of results) {
          if (result.status === "rejected") {
            console.warn("[DELETE /api/auth/me] Best-effort avatar cleanup failed:", result.reason);
          }
        }
      } catch (avatarError) {
        console.warn("[DELETE /api/auth/me] Best-effort avatar cleanup failed:", avatarError);
      }
    }

    if (adeccaConfigured()) await disconnectAdecca(user.id);
    await db.batch([
      db
        .update(solicitudesSoporte)
        .set({ userId: null })
        .where(eq(solicitudesSoporte.userId, user.id)),
      db
        .update(assistantAssignments)
        .set({ createdBy: null })
        .where(eq(assistantAssignments.createdBy, user.id)),
      db.update(moodleImports).set({ actorId: null }).where(eq(moodleImports.actorId, user.id)),
      db.update(adeccaImports).set({ actorId: null }).where(eq(adeccaImports.actorId, user.id)),
      db
        .update(matriculasPendientes)
        .set({ importedBy: null })
        .where(eq(matriculasPendientes.importedBy, user.id)),
      db.update(interopTools).set({ createdBy: null }).where(eq(interopTools.createdBy, user.id)),
      db
        .update(interopResources)
        .set({ createdBy: null })
        .where(eq(interopResources.createdBy, user.id)),
      db.update(gradeAuditLogs).set({ actorId: null }).where(eq(gradeAuditLogs.actorId, user.id)),
      db.delete(sessions).where(eq(sessions.userId, user.id)),
      db.delete(users).where(eq(users.id, user.id)),
    ]);

    return Response.json({ deleted: true }, { headers: { "Set-Cookie": expiredSessionCookie() } });
  } catch (error) {
    console.error("[DELETE /api/auth/me] Error deleting user:", error);
    return Response.json({ error: "No fue posible eliminar la cuenta." }, { status: 500 });
  }
}
