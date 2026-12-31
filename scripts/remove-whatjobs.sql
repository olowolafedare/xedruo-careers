-- Takes every WhatJobs job off the site and switches the feed off.
-- Run once in the Neon SQL Editor. Running it again is safe.
-- Don't delete the WhatJobs row from hireuo_job_providers instead: its jobs
-- would then look like jobs that employers posted here themselves.

UPDATE hireuo_jobs
SET status = 'closed', updated_at = now()
WHERE status <> 'closed'
  AND provider_id IN (SELECT id FROM hireuo_job_providers WHERE slug = 'whatjobs');

UPDATE hireuo_job_providers
SET is_active = false, updated_at = now()
WHERE slug = 'whatjobs';
