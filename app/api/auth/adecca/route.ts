import { adeccaErrorResponse } from "../../../../lib/adecca/live-http.ts";
import {
  adeccaUnavailable,
  readAdeccaCredentials,
  rejectAdeccaOrigin,
} from "../../../../lib/adecca/live-route.ts";
import { AdeccaError } from "../../../../lib/adecca/live-client.ts";
import { privateJson } from "../../../../lib/api-http.ts";
import { signInWithAdecca } from "../../../../lib/services/adecca-sign-in.ts";
import { direccionDeSolicitud } from "../../../../lib/services/support-requests.ts";
import { verifyTurnstileToken } from "../../../../lib/services/turnstile.ts";

// Implements: REQ-ADECCA-20, REQ-ADECCA-22, REQ-ADECCA-24, REQ-ADECCA-26
export async function POST(request: Request) {
  const rejected = rejectAdeccaOrigin(request) ?? adeccaUnavailable();

  if (rejected) return rejected;

  try {
    const { credentials, response } = await readAdeccaCredentials(request);

    if (!credentials) return response;
    const { turnstileToken, ...login } = credentials;
    const address = direccionDeSolicitud(request);

    if (!(await verifyTurnstileToken(turnstileToken, address)))
      throw new AdeccaError("verification");
    return privateJson({ customToken: await signInWithAdecca({ ...login, address }) });
  } catch (error) {
    return adeccaErrorResponse(error);
  }
}
