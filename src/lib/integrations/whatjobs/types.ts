export interface WhatJobsJob {
  title: string;
  location: string;
  url: string;
  snippet: string;
  age?: string;
  age_days?: number;
  salary?: string;
  logo?: string;
  company: string;
  postcode?: string;
  job_type?: string;
}

export interface WhatJobsApiResponse {
  data: WhatJobsJob[];
  total?: number;
  per_page?: number;
  to?: number;
  current_page?: number;
  last_page?: number;
  first_page_url?: string;
  last_page_url?: string;
  from?: number;
  path?: string;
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
