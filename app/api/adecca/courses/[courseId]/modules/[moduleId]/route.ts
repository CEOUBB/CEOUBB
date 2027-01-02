import { adeccaRoute } from "../../../../../../../lib/adecca/live-route.ts";
import { privateJson } from "../../../../../../../lib/api-http.ts";
import { syncAdeccaModule } from "../../../../../../../lib/services/adecca-connection.ts";

// Implements: REQ-ADECCA-29
export const POST = adeccaRoute<{ courseId: string; moduleId: string }>(async ({ user, params }) =>
  privateJson(await syncAdeccaModule(user.id, params.courseId, params.moduleId))
);
