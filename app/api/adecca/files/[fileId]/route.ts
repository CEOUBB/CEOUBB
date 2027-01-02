import {
  AdeccaError,
  limitBytes,
  MAX_ADECCA_FILE_BYTES,
} from "../../../../../lib/adecca/live-client.ts";
import { adeccaRoute } from "../../../../../lib/adecca/live-route.ts";
import { PRIVATE_API_HEADERS } from "../../../../../lib/api-http.ts";
import { downloadAdeccaFile } from "../../../../../lib/services/adecca-connection.ts";

// Implements: REQ-ADECCA-29
export const GET = adeccaRoute<{ fileId: string }>(async ({ user, params }) => {
  const { name, response } = await downloadAdeccaFile(user.id, params.fileId);

  if (!response.body) throw new AdeccaError("unexpected", "ADECCA entregó un archivo vacío.");

  if (Number(response.headers.get("content-length") ?? 0) > MAX_ADECCA_FILE_BYTES) {
    await response.body.cancel();
    throw new AdeccaError("too-large");
  }
  return new Response(limitBytes(response.body, MAX_ADECCA_FILE_BYTES), {
    headers: {
      ...PRIVATE_API_HEADERS,
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="archivo"; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`)}`,
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
