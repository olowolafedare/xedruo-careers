export type JobDraft = { description: string; responsibilities: string; requirements: string };

const JOB_DRAFT_HEADINGS: Array<[keyof JobDraft, RegExp]> = [
  ["description", /^(job|role) (description|summary|overview)$|^about the role$/],
  ["responsibilities", /^((key|main|core) )?(responsibilities|duties)( and (responsibilities|duties))?$/],
  [
    "requirements",
    /^((key|required|minimum) )?(qualifications|requirements|skills)(( and|,) (qualifications|requirements|skills|experience))*$/,
  ],
];

/**
 * Splits a drafted job into the form's three fields using the headings the
 * prompt asks for. Text without any headings is kept whole as the description.
 */
export function splitJobDraft(answer: string): JobDraft {
  const sections: Record<keyof JobDraft, string[]> = {
    description: [],
    responsibilities: [],
    requirements: [],
  };
  let current: keyof JobDraft = "description";

  for (const line of answer.split(/\r?\n/)) {
    const label = line
      .replace(/^[\s#*_=[\](){}\d.:-]+|[\s#*_=[\](){}.:-]+$/g, "")
      .replace(/\s*&\s*/g, " and ")
      .toLowerCase();
    const heading = JOB_DRAFT_HEADINGS.find(([, pattern]) => pattern.test(label));
    if (heading) current = heading[0];
    else sections[current].push(line);
  }

  const join = (lines: string[]) => lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  const draft = {
    description: join(sections.description),
    responsibilities: join(sections.responsibilities).slice(0, 12000),
    requirements: join(sections.requirements).slice(0, 12000),
  };
  // The description is the one field a job cannot do without.
  return draft.description ? draft : { description: answer, responsibilities: "", requirements: "" };
}
