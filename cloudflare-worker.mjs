// The site's entry point on Cloudflare: the built site, plus the timer that
// brings in jobs. wrangler.jsonc points here, so the timer is part of every
// deployment, whichever command is used to deploy.
import app from "./.open-next/worker.js";

export * from "./.open-next/worker.js";

/** Every hour, applications that an employer's system didn't take the first time are sent again. */
const DELIVERY_TIMER = "47 * * * *";

async function runTask(env, name, path) {
  const secret = env.CRON_SECRET;
  if (!secret) {
    console.error(`${name} skipped: CRON_SECRET is not set`);
    return;
  }
  const request = new Request(new URL(path, env.HIREUO_APP_ORIGIN || "https://hireuo.xedruo.com"), {
    headers: { Authorization: `Bearer ${secret}` },
  });
  try {
    const response = await (env.WORKER_SELF_REFERENCE ? env.WORKER_SELF_REFERENCE.fetch(request) : fetch(request));
    const text = (await response.text()).slice(0, 1000);
    if (response.ok) console.log(`${name} finished:`, text);
    else console.error(`${name} failed:`, response.status, text);
  } catch (error) {
    console.error(`${name} failed:`, error);
  }
}

const worker = {
  ...app,
  async scheduled(event, env) {
    if (event.cron === DELIVERY_TIMER) await runTask(env, "Application delivery", "/api/cron/deliver-applications");
    else await runTask(env, "Job update", "/api/cron/sync-headcountlabs");
  },
};

export default worker;
