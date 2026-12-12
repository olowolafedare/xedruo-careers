import type { XedrionRequest } from "./client";

/**
 * Every AI feature the Xedrion plugin offers. A feature turns a request body
 * into a Xedrion query and shapes the answer for the page that asked for it.
 * Add new features here; the route handler and client stay the same.
 */

type ParseResult<Input> = { ok: true; input: Input } | { ok: false; error: string };

export type XedrionFeature<Input = unknown> = {
  id: string;
  parse(body: Record<string, unknown>): ParseResult<Input>;
  buildRequest(input: Input): XedrionRequest;
  toResponse(answer: string): Record<string, unknown>;
};

function defineFeature<Input>(feature: XedrionFeature<Input>): XedrionFeature<Input> {
  return feature;
}

function text(value: unknown, maxLength: number): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

export const jobDescriptionFeature = defineFeature<{ title: string; prompt: string }>({
  id: "job-description",
  parse(body) {
    const title = text(body.title, 200);
    const prompt = text(body.prompt, 4000);
    if (!title || !prompt) {
      return { ok: false, error: "Provide a job title and a short description of the role." };
    }
    return { ok: true, input: { title, prompt } };
  },
  buildRequest({ title, prompt }) {
    return {
      query: [
        "Create a professional, inclusive and practical job description for an employer using Xedruo Career.",
        "Return only the finished job description, with clear sections for role summary, responsibilities, required qualifications, experience and skills.",
        "Do not invent salary, benefits, location, company details, application deadlines or requirements that the employer has not supplied.",
        "Use the employer's notes as the source of truth. Improve clarity and structure without changing the intended role.",
        "",
        `Job title: ${title}`,
        `Employer's notes: ${prompt}`,
      ].join("\n"),
      conversation: [],
      messages: {
        unreachable:
          "Could not reach Xedrion AI Please try again or write the description manually",
        failed: "Xedrion AI could not generate the job description.",
      },
    };
  },
  toResponse(answer) {
    return { description: answer };
  },
});

export const xedrionFeatures = {
  [jobDescriptionFeature.id]: jobDescriptionFeature,
} as const;
