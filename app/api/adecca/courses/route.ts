import { adeccaRoute } from "../../../../lib/adecca/live-route.ts";
import { privateJson } from "../../../../lib/api-http.ts";
import { adeccaConnection, syncAdeccaCourses } from "../../../../lib/services/adecca-connection.ts";

// Implements: REQ-ADECCA-28
export const POST = adeccaRoute(async ({ user }) => {
  await syncAdeccaCourses(user.id);
  return privateJson(await adeccaConnection(user.id, true));
});
