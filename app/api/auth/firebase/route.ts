import { eq } from "drizzle-orm";
import { getDb } from "../../../../db/index.ts";
import { users } from "../../../../db/schema.ts";
import {
  ACCESS_REJECTION_MESSAGE,
  normalizeAccessEmail,
  roleForEmail,
} from "../../../../lib/access-policy.ts";
import { createSession, publicUser } from "../../../../lib/auth.ts";
import { firebaseCredentialIsActive } from "../../../../lib/services/firebase-revocation.ts";
import { firebaseConfigFromEnvironment } from "../../../../lib/firebase-config.ts";
import { firebaseRestOrigins } from "../../../../lib/firebase-endpoints.ts";
import { claimPendingEnrollments } from "../../../../lib/services/bulk-enrollment.ts";
import { claimPendingAdeccaEnrollments } from "../../../../lib/services/adecca-import.ts";
import { claimPendingMoodleEnrollments } from "../../../../lib/services/moodle-import.ts";
import { z } from "zod";
import { MAX_PAGE_SIZE, listUserSections } from "../../../../lib/services/academic-catalog.ts";

const FIREBASE_API_KEY = firebaseConfigFromEnvironment().apiKey;

const firebaseAuthSchema = z.object({
  idToken: z
    .string()
    .trim()
    .min(1, "No se recibió una credencial de Google válida.")
    .max(4096, "Credencial de Google no válida."),
});

type FirebaseAccount = {
  localId?: string;
  email?: string;
  emailVerified?: boolean;
  displayName?: string;
  photoUrl?: string;
  providerUserInfo?: { photoUrl?: string }[];
};

export async function POST(request: Request) {
  // Implements: REQ-SEC-01 — INV-01: impedir que otro sitio instale una sesión.
  if (request.headers.get("origin") !== new URL(request.url).origin)
    return error("Origen no autorizado.", 403);
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json")
    return error("Formato no admitido.", 415);
  const contentLength = request.headers.get("content-length");
  if (contentLength !== null) {
    const parsedLength = Number(contentLength);
    if (Number.isFinite(parsedLength) && parsedLength > 16384) {
      return error("El payload excede el límite permitido.", 413);
    }
  }
  try {
    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody, "utf8") > 16384) {
      return error("El payload excede el límite permitido.", 413);
    }

    let jsonBody: unknown;
    try {
      jsonBody = JSON.parse(rawBody);
    } catch {
      return error("El cuerpo de la petición no es un JSON válido.", 400);
    }

    const parseResult = firebaseAuthSchema.safeParse(jsonBody);
    if (!parseResult.success) {
      const issueMessage =
        parseResult.error.issues[0]?.message || "No se recibió una credencial de Google válida.";
      return error(issueMessage, 400);
    }
    const { idToken } = parseResult.data;

    const verification = await fetch(
      `${firebaseRestOrigins().auth}/v1/accounts:lookup?key=${FIREBASE_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(10_000),
      }
    );
    if (!verification.ok) return error("La sesión de Google no pudo verificarse.", 401);

    const result = (await verification.json()) as { users?: FirebaseAccount[] };
    const account = result.users?.[0];
    const email = normalizeAccessEmail(account?.email ?? "");
    if (!account?.localId || !account.emailVerified)
      return error("Tu correo de Google debe estar verificado.", 403);

    const db = getDb();
    const [credentialActive, existing] = await Promise.all([
      firebaseCredentialIsActive(idToken, account.localId),
      db.select().from(users).where(eq(users.email, email)).limit(1),
    ]);

    if (!credentialActive) return error("Vuelve a autenticarte con Google.", 401);
    let user = existing[0];

    const derivedRole = roleForEmail(email);

    if (!user || user.role !== "owner") {
      if (!derivedRole) return error(ACCESS_REJECTION_MESSAGE, 403);
    }

    const role = user?.role === "owner" ? "owner" : (derivedRole ?? "student");
    const name = account.displayName?.trim().replace(/\s+/g, " ") || email.split("@")[0];

    if (user) {
      if (user.name !== name) {
        await db.update(users).set({ name }).where(eq(users.id, user.id));
        user = { ...user, name };
      }
    } else {
      await db
        .insert(users)
        .values({
          id: `firebase:${account.localId}`,
          email,
          name,
          role,
          photoUrl: null,
          createdAt: new Date().toISOString(),
        })
        .onConflictDoNothing({ target: users.email });
      [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);

      if (!user) throw new Error("La cuenta no quedó registrada.");
    }

    const safeUser = publicUser(user);
    const claimTasks: ReadonlyArray<{ label: string; run: () => Promise<unknown> }> =
      role === "student"
        ? [
            {
              label: "[Bulk Pending Enrollment]:",
              run: () => claimPendingEnrollments({ id: safeUser.id, email: safeUser.email }),
            },
            {
              label: "[Moodle Pending Enrollment]:",
              run: () => claimPendingMoodleEnrollments(safeUser),
            },
            {
              label: "[ADECCA Pending Enrollment]:",
              run: () => claimPendingAdeccaEnrollments(safeUser),
            },
          ]
        : [];
    const [cookie, claimResults] = await Promise.all([
      createSession(user.id),
      Promise.allSettled(claimTasks.map((task) => task.run())),
    ]);
    for (const [index, claimResult] of claimResults.entries()) {
      if (claimResult.status === "rejected") {
        console.error(claimTasks[index]!.label, claimResult.reason);
      }
    }

    const googlePhoto =
      account.photoUrl ||
      account.providerUserInfo?.find((provider) => provider.photoUrl)?.photoUrl ||
      "";
    const photoUrl = googlePhoto.startsWith("https://") ? googlePhoto : "";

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
    const sections = [...current.items, ...archived.items];

    return Response.json(
      {
        user: safeUser,
        photoUrl,
        sectionIds,
        memberships,
        sections,
        archivedNextCursor: archived.nextCursor,
      },
      { headers: { "Set-Cookie": cookie } }
    );
  } catch (err) {
    // Implements: REQ-OBS-01
    console.error("[Auth Firebase Error]:", err);
    return error("No fue posible completar el acceso institucional.", 500);
  }
}

function error(message: string, status: number) {
  return Response.json({ error: message }, { status });
}
