import { createHash, timingSafeEqual } from "node:crypto";
import {
  auditIpRetentionCutoff,
  purgeAgedAuditIpAddresses,
} from "../../../../lib/services/academic-catalog";
import { purgeExpiredPendingAdeccaEnrollments } from "../../../../lib/services/adecca-import";
import { purgeExpiredPendingMoodleEnrollments } from "../../../../lib/services/moodle-import";

export const dynamic = "force-dynamic";

/*
  Borra la IP vencida de la bitácora de notas. Muta auditoría, así que exige
  credencial: un endpoint abierto que limpia campos de auditoría es una forma
  de lavar un cambio de nota.
*/

function credentialMatches(header: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || !header) return false;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(header), digest(`Bearer ${secret}`));
}

// Implements: REQ-PRIV-08
export async function GET(request: Request) {
  if (!credentialMatches(request.headers.get("authorization")))
    return Response.json({ error: "Credencial de programador inválida." }, { status: 401 });

  try {
    const drainPending = async () => {
      let pendingAdeccaPurged = 0;
      let pendingMoodlePurged = 0;
      let adeccaActive = true;
      let moodleActive = true;

      for (let batch = 0; batch < 50 && (adeccaActive || moodleActive); batch += 1) {
        const [adecca, moodle] = await Promise.all([
          adeccaActive ? purgeExpiredPendingAdeccaEnrollments() : Promise.resolve(0),
          moodleActive ? purgeExpiredPendingMoodleEnrollments() : Promise.resolve(0),
        ]);
        pendingAdeccaPurged += adecca;
        pendingMoodlePurged += moodle;

        if (adecca < 100) adeccaActive = false;

        if (moodle < 100) moodleActive = false;
      }

      return { pendingAdeccaPurged, pendingMoodlePurged };
    };

    const [purged, pending] = await Promise.all([
      purgeAgedAuditIpAddresses(auditIpRetentionCutoff(new Date())),
      drainPending(),
    ]);
    return Response.json({ purged, ...pending });
  } catch {
    return Response.json({ error: "No se pudo ejecutar la purga de retención." }, { status: 500 });
  }
}
