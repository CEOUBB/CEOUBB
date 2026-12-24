import { z } from "zod";
import { FIREBASE_PROJECT_ID, googleAccessToken } from "../lib/services/enrollment-projection.ts";
import { runtimeBindings } from "./runtime.ts";

// Implements: REQ-CF-04
const MESSAGING_SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
export const MAX_TOKENS_PER_INVOCATION = 38;
export const DELIVERY_PATH = "/api/functions/_deliver";

export const deliverySchema = z.object({
  message: z.record(z.string(), z.unknown()),
  tokens: z.array(z.string().min(1).max(4096)).min(1).max(MAX_TOKENS_PER_INVOCATION),
});

const outcomesSchema = z.array(
  z.object({ success: z.boolean(), error: z.object({ code: z.string() }).optional() })
);
const failureSchema = z.object({
  error: z.object({
    message: z.string().default(""),
    details: z.array(z.object({ errorCode: z.string().optional() })).default([]),
  }),
});

type Outcome = z.infer<typeof outcomesSchema>[number];
type Message = z.infer<typeof deliverySchema>["message"];

function errorCode(payload: unknown) {
  const failure = failureSchema.safeParse(payload);

  if (!failure.success) return "messaging/unknown-error";
  const { message, details } = failure.data.error;

  if (details.some((detail) => detail.errorCode === "UNREGISTERED")) {
    return "messaging/registration-token-not-registered";
  }
  return /registration token is not a valid/i.test(message)
    ? "messaging/invalid-registration-token"
    : "messaging/unknown-error";
}

export async function deliver(message: Message, tokens: string[]): Promise<Outcome[]> {
  const accessToken = await googleAccessToken(MESSAGING_SCOPE);
  return Promise.all(
    tokens.map(async (token) => {
      try {
        const response = await fetch(
          `https://fcm.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/messages:send`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ message: { ...message, token } }),
          }
        );
        const payload: unknown = await response.json().catch(() => null);

        if (response.ok) return { success: true };
        return { success: false, error: { code: errorCode(payload) } };
      } catch {
        return { success: false, error: { code: "messaging/unknown-error" } };
      }
    })
  );
}

async function delegate(message: Message, tokens: string[]): Promise<Outcome[]> {
  const { WORKER_SELF_REFERENCE: self, CRON_SECRET: secret } = runtimeBindings();

  if (!self || !secret) throw new Error("Falta la referencia propia del Worker para notificar.");
  const response = await self.fetch(
    new Request(`https://ceoubb.com${DELIVERY_PATH}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify({ message, tokens }),
    })
  );

  if (!response.ok) {
    console.error(`[messaging] El envío delegado respondió HTTP ${response.status}.`);
    return tokens.map(() => ({ success: false, error: { code: "messaging/unknown-error" } }));
  }
  return outcomesSchema.parse(await response.json());
}

export function getMessaging() {
  return {
    async sendEachForMulticast({
      tokens,
      android,
      ...rest
    }: {
      tokens: string[];
      android: Record<string, unknown>;
      [key: string]: unknown;
    }) {
      const message = { ...rest, android: { ...android, priority: "HIGH" } };
      const batches: string[][] = [];

      for (let index = 0; index < tokens.length; index += MAX_TOKENS_PER_INVOCATION) {
        batches.push(tokens.slice(index, index + MAX_TOKENS_PER_INVOCATION));
      }
      const send = batches.length > 1 ? delegate : deliver;
      const responses = (await Promise.all(batches.map((batch) => send(message, batch)))).flat();
      return { responses, successCount: responses.filter(({ success }) => success).length };
    },
  };
}
