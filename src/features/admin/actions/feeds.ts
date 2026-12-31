"use server";

import { isHeadcountConfigured } from "@/src/lib/integrations/headcountlabs/client";
import { syncHeadcountJobs } from "@/src/lib/integrations/headcountlabs/sync";
import { ActionError, type ActionResult } from "../action-result";
import { runStaffAction } from "../run-action";

export async function updateHeadcountJobs(): Promise<ActionResult> {
  return runStaffAction("settings.manage", async ({ log }) => {
    if (!isHeadcountConfigured()) throw new ActionError("HEADCOUNTLABS_API_KEY is not set on the server, so no jobs can be fetched.");
    const result = await syncHeadcountJobs();
    if (result.skipped) throw new ActionError(result.skipped);
    await log("feed.updated", "job_feed", "headcountlabs", { created: result.created, updated: result.updated, closed: result.closed });
    const added = `${result.created.toLocaleString("en")} jobs added, ${result.updated.toLocaleString("en")} updated`;
    if (result.errors.length) throw new ActionError(`${added}. Problems: ${result.errors.slice(0, 3).join(" ")}`);
    return added;
  });
}
