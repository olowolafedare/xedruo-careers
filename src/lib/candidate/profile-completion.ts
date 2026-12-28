export type ProfileTab = "overview" | "experience" | "education" | "skills" | "resume" | "picture";

export type ProfileCompletionInput = {
  profile: {
    fullName?: string | null;
    headline?: string | null;
    summary?: string | null;
    phone?: string | null;
    country?: string | null;
    state?: string | null;
    yearsExperience?: number | null;
    workplacePreference?: string | null;
    searchTiming?: string | null;
  } | null;
  hasResume: boolean;
  hasPicture: boolean;
  workExperienceCount: number;
  educationCount: number;
  skillsCount: number;
};

export type ProfileCompletionItem = {
  key: string;
  label: string;
  /** How many percent this item adds. All items add up to 100. */
  points: number;
  tab: ProfileTab;
  done: boolean;
};

export type ProfileCompletion = {
  percent: number;
  /** What is still to do, the biggest gain first. */
  missing: ProfileCompletionItem[];
};

export function getProfileCompletion(input: ProfileCompletionInput): ProfileCompletion {
  const { profile } = input;
  const has = (value: string | null | undefined) => Boolean(value?.trim());

  const items: ProfileCompletionItem[] = [
    { key: "skills", label: "Add your skills", points: 15, tab: "skills", done: input.skillsCount > 0 },
    {
      key: "experience",
      label: "Add your work experience",
      points: 15,
      tab: "experience",
      // Someone looking for a first job has none to add.
      done: input.workExperienceCount > 0 || profile?.yearsExperience === 0,
    },
    { key: "resume", label: "Upload your CV", points: 10, tab: "resume", done: input.hasResume },
    { key: "headline", label: "Add your job title", points: 10, tab: "overview", done: has(profile?.headline) },
    { key: "summary", label: "Write a short summary", points: 10, tab: "overview", done: has(profile?.summary) },
    {
      key: "location",
      label: "Add your country and state",
      points: 10,
      tab: "overview",
      done: has(profile?.country) && has(profile?.state),
    },
    { key: "name", label: "Add your full name", points: 5, tab: "overview", done: has(profile?.fullName) },
    { key: "phone", label: "Add your phone number", points: 5, tab: "overview", done: has(profile?.phone) },
    {
      key: "years",
      label: "Add your years of experience",
      points: 5,
      tab: "overview",
      done: typeof profile?.yearsExperience === "number",
    },
    {
      key: "preferences",
      label: "Choose how and when you want to work",
      points: 5,
      tab: "overview",
      done: has(profile?.workplacePreference) && has(profile?.searchTiming),
    },
    { key: "education", label: "Add your education", points: 5, tab: "education", done: input.educationCount > 0 },
    { key: "picture", label: "Add a profile picture", points: 5, tab: "picture", done: input.hasPicture },
  ];

  return {
    percent: items.reduce((sum, item) => sum + (item.done ? item.points : 0), 0),
    missing: items.filter((item) => !item.done),
  };
}
