# Setting up the admin and the blue badge

Do these in order. Steps 1 and 2 are needed. Step 3 is only for paid badges.

## 1. Add the new database tables

1. Open your Neon project and go to **SQL Editor**.
2. Open `drizzle/0016_admin_and_badges.sql`, copy everything, paste it in and press **Run**.

It only adds tables. It changes nothing you already have, and running it twice is safe.
Don't use `npm run db:migrate` for this: the older files 0009 and 0010 fail on a fresh database.

## 2. Make yourself the first super admin

1. Go to `/admin` on your site and sign in.
2. The page says the account isn't on the staff, and shows your **account ID**. Copy it.
3. In the Neon SQL Editor, run this with your ID in place of `YOUR-ACCOUNT-ID`:

```sql
INSERT INTO hireuo_staff_roles (account_id, role) VALUES ('YOUR-ACCOUNT-ID', 'super_admin');
```

4. Open `/admin` again. Add other staff from the **Staff** page.

## 3. Sell the badge

1. Add your Paystack secret key to your Cloudflare Worker:
   `npx wrangler secret put PAYSTACK_SECRET_KEY`
2. In Paystack, under **Settings > API Keys & Webhooks**, set the webhook URL to
   `https://hireuo.xedruo.com/api/v1/verification/pay/webhook`
3. In the admin, open **Settings**, enter your prices and tick **Let people and companies pay for the badge**.

No Paystack yet? Fill in **Bank transfer instructions** instead, and record each transfer on the person's request.

## Good to know

- Paid plans don't renew by themselves. People extend them from **Verification** in their profile.
- Rejecting a paid request marks the payment **Refund due**. Send the money back in Paystack or at your bank, then press **Mark refunded**.
- ID cards are kept in your private R2 bucket (`R2_BUCKET_NAME`), under `badge-documents/`.

## 4. Turn on Headcount Labs jobs and remove WhatJobs

Headcount Labs doesn't send jobs to the site. The site fetches them with your API key.

1. Create an API key at https://api.headcountlabs.com/data/keys.
2. Add it to your Cloudflare Worker as a secret, not in the code:
   `npx wrangler secret put HEADCOUNTLABS_API_KEY`
3. Make sure the Worker also has a secret named `CRON_SECRET` (any long random text):
   `npx wrangler secret put CRON_SECRET`
4. Deploy the site with `npm run deploy`.
5. Open `/admin/feeds` and press **Update now**. After that it runs by itself every 2 hours. Each run adds up to about 380 jobs.
6. When the new jobs are showing, open the Neon SQL Editor and run `scripts/remove-whatjobs.sql`.
7. Delete the old `WHATJOBS_...` settings from the Worker.

If your Cloudflare build settings mention `scripts/inject-cron-worker.mjs`, take that part out. It is no longer needed.
