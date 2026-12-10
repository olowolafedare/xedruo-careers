import { jobDescriptionFeature } from "@/src/plugins/xedrion/features";
import { createXedrionFeatureHandler } from "@/src/plugins/xedrion/route-handler";

// Recruiter job-description drafts, served by the Xedrion AI plugin.
export const POST = createXedrionFeatureHandler(jobDescriptionFeature);
