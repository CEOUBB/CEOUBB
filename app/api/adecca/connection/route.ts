import { roleForEmail } from "../../../../lib/access-policy.ts";
import {
  adeccaRoute,
  adeccaUnavailable,
  readAdeccaCredentials,
} from "../../../../lib/adecca/live-route.ts";
import { adeccaEnabled } from "../../../../lib/adecca/live-switch.ts";
import { adeccaConfigured } from "../../../../lib/adecca/vault.ts";
import { privateJson } from "../../../../lib/api-http.ts";
import { adeccaConnection, disconnectAdecca } from "../../../../lib/services/adecca-connection.ts";
import { connectAdecca } from "../../../../lib/services/adecca-sign-in.ts";
import { direccionDeSolicitud } from "../../../../lib/services/support-requests.ts";
import type { PublicUser } from "../../../../lib/auth.ts";

const connectionResponse = async (user: PublicUser) =>
  privateJson(await adeccaConnection(user.id, roleForEmail(user.email) !== null));

// Implements: REQ-ADECCA-20
export const GET = adeccaRoute(
  ({ user }) => connectionResponse(user),
  () =>
    adeccaEnabled() && !adeccaConfigured()
      ? privateJson({ state: "unavailable" })
      : adeccaUnavailable()
);

// Implements: REQ-ADECCA-21, REQ-ADECCA-22, REQ-ADECCA-24
export const POST = adeccaRoute(async ({ request, user }) => {
  const { credentials, response } = await readAdeccaCredentials(request);

  if (!credentials) return response;
  await connectAdecca(user, {
    identifier: credentials.identifier,
    password: credentials.password,
    consentVersion: credentials.consentVersion,
    address: direccionDeSolicitud(request),
  });
  return connectionResponse(user);
});

// Implements: REQ-ADECCA-25
export const DELETE = adeccaRoute(async ({ user }) => {
  await disconnectAdecca(user.id);
  return connectionResponse(user);
});
