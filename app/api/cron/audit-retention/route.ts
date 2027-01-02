import { createHash, timingSafeEqual } from "node:crypto";
import {
  EXPIRED_INTEROP_GRANT_PRUNE_BATCH,
  EXPIRED_SESSION_PRUNE_BATCH,
  pruneExpiredInteropGrants,
  pruneExpiredSessionsBatch,
} from "../../../../lib/auth.ts";
import { adeccaConfigured } from "../../../../lib/adecca/vault.ts";
import {
  AUDIT_IP_PURGE_BATCH,
  auditIpRetentionCutoff,
  purgeAgedAuditIpAddresses,
} from "../../../../lib/services/academic-catalog.ts";
import { purgeAdeccaSecrets } from "../../../../lib/services/adecca-connection.ts";
import { purgeExpiredPendingAdeccaEnrollments } from "../../../../lib/services/adecca-import.ts";
import { purgeExpiredPendingMoodleEnrollments } from "../../../../lib/services/moodle-import.ts";

export const dynamic = "force-dynamic";

const MAX_AUDIT_IP_BATCHES = 50;
const MAX_PENDING_ENROLLMENT_BATCHES = 50;
const MAX_SESSION_PRUNE_BATCHES = 20;
const MAX_INTEROP_GRANT_PRUNE_BATCHES = 20;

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

// Implements: REQ-PRIV-08, REQ-PERF-02, REQ-ADECCA-25
export async function GET(request: Request) {
  if (!credentialMatches(request.headers.get("authorization")))
    return Response.json({ error: "Credencial de programador inválida." }, { status: 401 });

  try {
    const cutoff = auditIpRetentionCutoff(new Date());
    let purged = 0;
    for (let batch = 0; batch < MAX_AUDIT_IP_BATCHES; batch += 1) {
      const count = await purgeAgedAuditIpAddresses(cutoff);
      purged += count;
      if (count < AUDIT_IP_PURGE_BATCH) break;
    }

    let pendingAdeccaPurged = 0;
    let pendingMoodlePurged = 0;
    let adeccaActive = true;
    let moodleActive = true;
    for (
      let batch = 0;
      batch < MAX_PENDING_ENROLLMENT_BATCHES && (adeccaActive || moodleActive);
      batch += 1
    ) {
      const [adecca, moodle]: number[] = await Promise.all([
        adeccaActive ? purgeExpiredPendingAdeccaEnrollments() : 0,
        moodleActive ? purgeExpiredPendingMoodleEnrollments() : 0,
      ]);
      pendingAdeccaPurged += adecca;
      pendingMoodlePurged += moodle;
      adeccaActive = adecca >= 100;
      moodleActive = moodle >= 100;
    }

    let sessionsPurged = 0;
    for (let batch = 0; batch < MAX_SESSION_PRUNE_BATCHES; batch += 1) {
      const count = await pruneExpiredSessionsBatch(EXPIRED_SESSION_PRUNE_BATCH);
      sessionsPurged += count;
      if (count < EXPIRED_SESSION_PRUNE_BATCH) break;
    }

    let interopGrantsPurged = 0;
    for (let batch = 0; batch < MAX_INTEROP_GRANT_PRUNE_BATCHES; batch += 1) {
      const count = await pruneExpiredInteropGrants(EXPIRED_INTEROP_GRANT_PRUNE_BATCH);
      interopGrantsPurged += count;
      if (count < EXPIRED_INTEROP_GRANT_PRUNE_BATCH) break;
    }

    if (adeccaConfigured()) await purgeAdeccaSecrets();

    return Response.json({
      purged,
      pendingAdeccaPurged,
      pendingMoodlePurged,
      sessionsPurged,
      interopGrantsPurged,
    });
  } catch {
    return Response.json({ error: "No se pudo ejecutar la purga de retención." }, { status: 500 });
  }
}
