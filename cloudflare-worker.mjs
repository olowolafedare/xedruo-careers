// The site's entry point on Cloudflare: the built site, plus the timer that
// brings in jobs. wrangler.jsonc points here, so the timer is part of every
// deployment, whichever command is used to deploy.
import app from "./.open-next/worker.js";

export * from "./.open-next/worker.js";

async function updateJobs(env) {
  const secret = env.CRON_SECRET;
  if (!secret) {
    console.error("Job update skipped: CRON_SECRET is not set");
    return;
  }
  const request = new Request(new URL("/api/cron/sync-headcountlabs", env.HIREUO_APP_ORIGIN || "https://hireuo.xedruo.com"), {
    headers: { Authorization: `Bearer ${secret}` },
  });
  try {
    const response = await (env.WORKER_SELF_REFERENCE ? env.WORKER_SELF_REFERENCE.fetch(request) : fetch(request));
    const text = (await response.text()).slice(0, 1000);
    if (response.ok) console.log("Job update finished:", text);
    else console.error("Job update failed:", response.status, text);
  } catch (error) {
    console.error("Job update failed:", error);
  }
}

const worker = {
  ...app,
  async scheduled(_event, env) {
    await updateJobs(env);
  },
};

export default worker;
