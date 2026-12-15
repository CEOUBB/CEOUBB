import { privateJson, rejectCrossOrigin } from "../../../../lib/api-http.ts";
import { destroySession } from "../../../../lib/auth.ts";

// Implements: REQ-SEC-14
export async function POST(request: Request) {
  const originError = rejectCrossOrigin(request);
  if (originError) return originError;

  const cookie = await destroySession(request);
  return privateJson({ ok: true }, { headers: { "Set-Cookie": cookie } });
}
