import fs from "node:fs";
import path from "node:path";

const WORKER_PATH = path.join(process.cwd(), ".open-next/worker.js");
const MARKER = "WHATJOBS_CRON_SCHEDULED_HANDLER";

const SCHEDULED_HANDLER = `
// ${MARKER}
export async function scheduled(event, env, ctx) {
  const secret = env.CRON_SECRET || process.env.CRON_SECRET;
  if (!secret) {
    console.error("WhatJobs cron: CRON_SECRET not set; skipping sync");
    return;
  }
  const triggerSync = async () => {
    try {
      if (env.WORKER_SELF_REFERENCE) {
        const req = new Request("https://internal.local/api/cron/sync-whatjobs", {
          headers: { Authorization: "Bearer " + secret },
        });
        const res = await env.WORKER_SELF_REFERENCE.fetch(req);
        const text = await res.text();
        console.log("WhatJobs cron sync status:", res.status, text.slice(0, 1000));
      } else {
        const origin = env.HIREUO_APP_ORIGIN || process.env.HIREUO_APP_ORIGIN || "https://hireuo.xedruo.com";
        const res = await fetch(new URL("/api/cron/sync-whatjobs", origin).toString(), {
          headers: { Authorization: "Bearer " + secret },
        });
        const text = await res.text();
        console.log("WhatJobs cron sync status:", res.status, text.slice(0, 1000));
      }
    } catch (e) {
      console.error("WhatJobs cron sync failed:", e);
    }
  };
  if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(triggerSync());
  else triggerSync();
}
`;

function main() {
  if (!fs.existsSync(WORKER_PATH)) {
    console.error("worker.js not found at", WORKER_PATH, "- run the OpenNext build first");
    process.exit(1);
  }
  let code = fs.readFileSync(WORKER_PATH, "utf8");
  if (code.includes(MARKER)) {
    console.log("scheduled handler already present; skipping injection");
    return;
  }
  code = code.replace(/\s*$/, "\n") + SCHEDULED_HANDLER;
  fs.writeFileSync(WORKER_PATH, code);
  console.log("Injected scheduled handler into", WORKER_PATH);
}

main();
