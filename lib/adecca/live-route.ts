import type { NextRequest } from "next/server";
import { z } from "zod";
import { readBoundedJson, rejectCrossOrigin, privateJson } from "../api-http.ts";
import { getSessionUser, type PublicUser } from "../auth.ts";
import { adeccaCredentialsSchema } from "./live-contract.ts";
import { adeccaErrorResponse, adeccaFailure } from "./live-http.ts";
import { adeccaEnabled } from "./live-switch.ts";
import { adeccaConfigured } from "./vault.ts";

const MAX_CREDENTIALS_BYTES = 8192;

// Implements: REQ-ADECCA-20
export function rejectAdeccaOrigin(request: Request): Response | null {
  return rejectCrossOrigin(request, { requireOrigin: request.method !== "GET" });
}

// Implements: REQ-ADECCA-20
export function adeccaUnavailable(): Response | null {
  if (!adeccaEnabled()) return adeccaFailure("disabled");
  return adeccaConfigured() ? null : adeccaFailure("unavailable");
}

// Implements: REQ-ADECCA-24
export async function readAdeccaCredentials(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0]?.trim() !== "application/json")
    return { response: privateJson({ error: "Formato no admitido." }, { status: 415 }) };
  const body = await readBoundedJson(request, MAX_CREDENTIALS_BYTES);

  if (!body.ok) return { response: privateJson({ error: body.error }, { status: body.status }) };
  const parsed = adeccaCredentialsSchema.safeParse(body.value);

  if (!parsed.success)
    return {
      response: privateJson(
        { error: "Acepta la autorización y completa tu RUT o alias y tu contraseña." },
        { status: 400 }
      ),
    };
  return { credentials: parsed.data };
}

// Implements: REQ-ADECCA-20, REQ-ADECCA-28
export function adeccaRoute<P extends Record<string, string>>(
  handler: (context: { request: Request; user: PublicUser; params: P }) => Promise<Response>,
  unavailable = adeccaUnavailable
) {
  return async (request: NextRequest, context: { params: Promise<P> }) => {
    const rejected = rejectAdeccaOrigin(request);

    if (rejected) return rejected;

    try {
      const user = await getSessionUser(request);

      if (!user) return privateJson({ error: "Inicia sesión." }, { status: 401 });
      const params = await context.params;

      if (
        !Object.values(params ?? {}).every(
          (value) =>
            z
              .string()
              .regex(/^[\w-]{1,64}$/)
              .safeParse(value).success
        )
      )
        return privateJson({ error: "El identificador no es válido." }, { status: 400 });
      return unavailable() ?? (await handler({ request, user, params }));
    } catch (error) {
      return adeccaErrorResponse(error);
    }
  };
}
