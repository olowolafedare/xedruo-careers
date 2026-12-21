export interface WhatJobsJob {
  id: string;
  title: string;
  company: string;
  description: string;
  location: string;
  salary?: string;
  salary_min?: number;
  salary_max?: number;
  salary_currency?: string;
  job_type?: string;
  workplace_type?: string;
  experience_level?: string;
  url: string;
  apply_url?: string;
  published_at?: string;
  expires_at?: string;
  categories?: string[];
  skills?: string[];
  city?: string;
  state?: string;
  country?: string;
  raw?: Record<string, unknown>;
}

export interface WhatJobsApiResponse {
  jobs: WhatJobsJob[];
  total?: number;
  page?: number;
  limit?: number;
  has_more?: boolean;
}

export interface WhatJobsSearchParams {
  publisher: string;
  user_ip: string;
  user_agent?: string;
  keyword?: string;
  location?: string;
  radius?: number;
  limit?: number;
  page?: number;
}

export interface WhatJobsTrackingInfo {
  source: string;
  medium: string;
  campaign: string;
}
