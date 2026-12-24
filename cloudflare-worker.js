import worker, {
  BucketCachePurge,
  DOQueueHandler,
  DOShardedTagCache,
} from "./.open-next/worker.js";

export { BucketCachePurge, DOQueueHandler, DOShardedTagCache };

const BACKEND_PATH = /^\/api\/(?:files|functions)\//;
const COURSE_PAGE_CRON = "*/5 * * * *";

async function runAuditRetention(env, ctx) {
  const secret = typeof env.CRON_SECRET === "string" ? env.CRON_SECRET : "";
  if (!secret) throw new Error("CRON_SECRET no está configurado para la purga programada.");
  const response = await worker.fetch(
    new Request("https://ceoubb.com/api/cron/audit-retention", {
      headers: { authorization: `Bearer ${secret}` },
    }),
    env,
    ctx
  );
  if (!response.ok) {
    throw new Error(`La purga programada respondió HTTP ${response.status}.`);
  }
}

export default {
  fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.protocol === "http:" && /(^|\.)ceoubb\.com$/.test(url.hostname)) {
      url.protocol = "https:";
      return Response.redirect(url.href, 308);
    }

    if (BACKEND_PATH.test(url.pathname)) {
      return import("./cloudflare/backend.ts").then(({ handleBackend }) =>
        handleBackend(request, env, ctx)
      );
    }

    return worker.fetch(request, env, ctx);
  },
  scheduled(controller, env, ctx) {
    if (controller.cron === COURSE_PAGE_CRON) {
      ctx.waitUntil(
        import("./cloudflare/backend.ts").then(({ publishScheduledCourseContent }) =>
          publishScheduledCourseContent(env)
        )
      );
      return;
    }

    ctx.waitUntil(runAuditRetention(env, ctx));
  },
};
