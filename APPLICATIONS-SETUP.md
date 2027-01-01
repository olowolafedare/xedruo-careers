# Applying on Hireuo

## Switch it on, in this order

1. **Database first.** In Neon, open the SQL Editor, paste all of `drizzle/0017_on_site_applications.sql` and press **Run**.
   It only adds tables and one document type, and running it twice is safe. Until it has been run, nobody can apply.
   Don't use `npm run db:migrate`: older migration files fail on a fresh database.
2. **Deploy** with `npm run deploy`. The new hourly timer is already in `wrangler.jsonc`. It needs the `CRON_SECRET` secret you use for the job feed.
3. **Email (recommended).** Create an account at https://resend.com, verify your domain, then:
   ```
   npx wrangler secret put RESEND_API_KEY
   npx wrangler secret put EMAIL_FROM
   ```
   Without it, applicants still get their confirmation on the page and under Notifications, but not by email, and employers can't receive applications by email.

## How a job opens for applications

| Job | Applicants apply on Hireuo when | Where it goes |
| --- | --- | --- |
| Posted by an employer on Hireuo | Always, while it is open | Their workspace, and their own system if connected |
| Published from a job submission, company not on Hireuo | The submission has an application email and email is set up | That email, with the files attached |
| Imported, on a Greenhouse or Lever board | The employer connected the board and staff approved it in **Admin > Delivery** | The employer's Greenhouse or Lever |
| Any other imported job | Staff added an employer email on the job's admin page, with the employer's agreement | That email |
| Everything else | Never. It shows "Not available on Hireuo" | Link to the original advert, which **Admin > Settings** can turn off |

The form is never shown when nobody would receive the application.

## What each provider allows (checked January 2027)

| Provider | Submit by API | Result |
| --- | --- | --- |
| Headcount Labs | No. It is a data feed with a link to each advert | Employer by employer, through their Greenhouse or Lever |
| WhatJobs | No. Its terms pay for clicks to its own adverts and require its links kept intact | Redirect only. Its importer is also not active in this code |
| Jobberman | No public API documents found | Not active in this code. Needs an agreement with Jobberman |
| Greenhouse | Yes, with the employer's Job Board API key | Built, including the employer's own questions |
| Lever | Yes, with the employer's Postings API key | Built. Lever doesn't share the employer's own questions and takes only the CV as a file |
| Any other system | By webhook, for jobs posted on Hireuo | Built, signed JSON |

Sources: docs.greenhouse.io/job-board.html, github.com/lever/postings-api, headcountlabs.com/terms, whatjobs.com/info/?p=12418

## For employers

- **Manage Jobs > Application form**: which documents to ask for, and questions.
- **Settings > Recruitment system**: connect Greenhouse, Lever or a webhook. Then put the job's number or address on its application form page. A webhook needs no job number.

### Webhook

Hireuo sends a `POST` with JSON. To check it is real, compute HMAC-SHA256 of `<X-Hireuo-Timestamp>.<raw body>` with the signing secret, and compare it with `X-Hireuo-Signature` after `sha256=`.
`Idempotency-Key` is the application's id. The same one can arrive twice, so ignore repeats. File links last 24 hours. Answer with any 2xx status.

## When a delivery fails

Hireuo tries again after 10 minutes, then at growing intervals for about three days. The timer runs hourly and sends up to 4 each run, which keeps it inside Cloudflare's free limits.
After that, or straight away when a key is refused, it shows in **Admin > Delivery** with the reason and a **Send again** button, and the applicant is told.

## Good to know

- Greenhouse and Lever don't report back. Applications sent there stay at "Applied", and the applicant is told the employer will contact them directly.
- Greenhouse jobs with background questions that must be answered can't be completed on Hireuo, so they are not opened here.
- ID documents uploaded for the blue badge can't be attached to an application.
