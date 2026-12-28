import fs from "node:fs";
import path from "node:path";

const WORKER_PATH = path.join(process.cwd(), ".open-next/worker.js");
const APP_PATH = path.join(process.cwd(), ".open-next/worker-app.js");
const MARKER = "JOB_FEEDS_CRON_SCHEDULED_HANDLER";

// Cloudflare only runs a "scheduled" handler that is part of the default export,
// so the built worker is wrapped instead of having a function added to its end.
const WRAPPER = `// ${MARKER}
import app from "./worker-app.js";
export * from "./worker-app.js";

async function scheduled(event, env, ctx) {
  const secret = env.CRON_SECRET || process.env.CRON_SECRET;
  if (!secret) {
    console.error("Job feeds: CRON_SECRET not set; skipping sync");
    return;
  }
  // Each feed gets its own request, so a problem with one can't stop the other.
  const triggerSync = async (name, path) => {
    try {
      const headers = { Authorization: "Bearer " + secret };
      const origin = env.HIREUO_APP_ORIGIN || process.env.HIREUO_APP_ORIGIN || "https://hireuo.xedruo.com";
      const res = env.WORKER_SELF_REFERENCE
        ? await env.WORKER_SELF_REFERENCE.fetch(new Request("https://internal.local" + path, { headers }))
        : await fetch(new URL(path, origin).toString(), { headers });
      const text = await res.text();
      console.log(name + " cron sync status:", res.status, text.slice(0, 1000));
    } catch (e) {
      console.error(name + " cron sync failed:", e);
    }
  };
  const work = Promise.all([
    triggerSync("WhatJobs", "/api/cron/sync-whatjobs"),
    triggerSync("Headcount Labs", "/api/cron/sync-headcountlabs"),
  ]);
  if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(work);
  else await work;
}

export default { ...app, scheduled };
`;

function main() {
  if (!fs.existsSync(WORKER_PATH)) {
    console.error("worker.js not found at", WORKER_PATH, "- run the OpenNext build first");
    process.exit(1);
  }
  if (fs.readFileSync(WORKER_PATH, "utf8").includes(MARKER)) {
    console.log("scheduled handler already present; skipping injection");
    return;
  }
  fs.renameSync(WORKER_PATH, APP_PATH);
  fs.writeFileSync(WORKER_PATH, WRAPPER);
  console.log("Injected scheduled handler into", WORKER_PATH);
}

main();
