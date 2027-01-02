import { adeccaRoute } from "../../../../../lib/adecca/live-route.ts";
import { privateJson } from "../../../../../lib/api-http.ts";
import {
  adeccaCourseContent,
  syncAdeccaCourse,
} from "../../../../../lib/services/adecca-connection.ts";

type Params = { courseId: string };

// Implements: REQ-ADECCA-28
export const GET = adeccaRoute<Params>(async ({ user, params }) =>
  privateJson(await adeccaCourseContent(user.id, params.courseId))
);

// Implements: REQ-ADECCA-28
export const POST = adeccaRoute<Params>(async ({ user, params }) =>
  privateJson(await syncAdeccaCourse(user.id, params.courseId))
);
