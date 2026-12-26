# Loudcut

Long videos in. Best bits out. Loudcut finds the moments worth posting in a long video, makes them vertical and captions every word. It dubs clips into 31 languages, changes the voice, makes product ads from a photo, and writes and makes whole series of short videos. The site, the emails and the voices work in English, French and Arabic.

The heavy work runs in the customer's browser, so the whole service fits on Cloudflare's free plan.

## Go live

Everything below is free. You don't need to buy a domain to start: the site lives at `https://app.loudcut.workers.dev`.

1. **Cloudflare.** In the account that owns the `loudcut` workers.dev name, open the Worker called `app`, then Settings, Builds, Connect, and pick this repository.

   | Field | Value |
   |---|---|
   | Branch | `main` |
   | Build command | `npm run build` |
   | Deploy command | `npx wrangler deploy` |
   | API token | Create new token |

   Every push to `main` then goes live by itself. The token Cloudflare creates can't change the database, so when `migrations` holds a new file, run `npx wrangler d1 migrations apply DB --remote` from a signed-in computer before you push. A token that also has Account, D1, Edit lets you add ` && npx wrangler d1 migrations apply DB --remote` to the deploy command instead.
2. **Google sign-in.** Without a domain this is how people sign in, so it can't be skipped. In the [Google Cloud console](https://console.cloud.google.com/auth/clients), create an OAuth client of the type Web application with the redirect address `https://app.loudcut.workers.dev/api/auth/google/callback`. Publish the consent screen, or only the test users you list can sign in.
3. **Settings.** In the Worker, under Settings, Variables and Secrets, add the values in the table below. Publishing again keeps them.
4. **Contact address.** `contact` in `lib/plans.ts` is the mailbox customers write to. It is shown in the terms, the privacy page and the refund page. Swap it for an address on your own domain once you have one.
5. **Payments.** Create a [Polar](https://polar.sh) organization, submit it for review, and create an access token with permission for products, discounts, checkouts, customer sessions and webhooks. Add it as `POLAR_ACCESS_TOKEN`, sign in to your site, open `/admin` and press **Set up payments**. That creates the six prices, the launch discount and the webhook. To try it without real money, use a token from [sandbox.polar.sh](https://sandbox.polar.sh) with `POLAR_SANDBOX` set to `1`, and pay with the test card 4242 4242 4242 4242. Then switch to the live token, remove `POLAR_SANDBOX` and press the button again.

| Name | What it is | Needed |
|---|---|---|
| `ADMIN_EMAILS` | Your email. Whoever signs in with it sees `/admin` | Yes |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | From step 2. Add them as secrets | Yes, until you have a domain |
| `POLAR_ACCESS_TOKEN` | Takes payments. Add it as a secret | To earn |
| `POLAR_SANDBOX` | `1` while testing | No |
| `PEXELS_API_KEY` | From [Pexels](https://www.pexels.com/api/), free footage for topic videos | Recommended |
| `SITE_URL` | Your address, if it isn't `https://app.loudcut.workers.dev` | With your own domain |
| `RESEND_API_KEY`, `EMAIL_FROM` | From [Resend](https://resend.com). `EMAIL_FROM` looks like `Loudcut <hello@your-domain>` | With your own domain |
| `POSTAL_ADDRESS` | Shown in promotional emails, which wait until it is set | With your own domain |

### What waits for a domain

Resend only sends to other people from a domain you own. Until then Loudcut sends **no email at all**: no sign-in codes, welcome, tips, limit, renewal or cancellation messages. The email form stays hidden, and Polar still sends its own receipts. The terms promise an email a week before a yearly plan renews, so have a domain within a year of the first yearly sale.

### Moving to your own domain

1. Add the domain to Cloudflare, then to the Worker under Settings, Domains & Routes.
2. Change `site` in `lib/plans.ts` and set `SITE_URL`.
3. Add the new redirect addresses to the Google client.
4. Verify the domain in Resend and add `RESEND_API_KEY`, `EMAIL_FROM` and `POSTAL_ADDRESS`.
5. Press **Set up payments** in `/admin` again, so payments report to the new address.

People stay signed up. They sign in once more, because the address changed.

### Posting to YouTube

Autopilots work from the first day: each video comes out finished and dated, and the customer posts it. Publishing straight to YouTube is built, but switched off, because Google keeps videos sent by an unchecked app [private](https://developers.google.com/youtube/v3/docs/videos/insert). To switch it on:

1. In the same Google project, turn on the YouTube Data API and add the redirect address `https://app.loudcut.workers.dev/api/youtube/callback`.
2. Ask Google to verify the app for the scopes `youtube.upload` and `youtube.readonly`, and send the YouTube API compliance audit form.
3. Once both are approved, set `YOUTUBE` to `true` in `lib/plans.ts`. The site's text changes with it.

TikTok and Instagram need their own approvals and aren't built yet.

## Change prices, limits or the name

Everything is in `lib/plans.ts`. After a price change, deploy and press **Set up payments** again. Existing customers keep their old price. Put your legal name in `operator`, which the terms use.

## What the free plans allow

- Cloudflare: 100,000 requests and 10,000 AI units a day, shared by all customers. Ranking, scripts, translation and AI pictures use them. When they run out, the browser's own ranking takes over, people can still write their own lines, and everything comes back the next day. `PICTURES_A_DAY` keeps pictures from using it all.
- Resend: 100 emails a day.

## Words and languages

English text sits in the pages and is also the key. French and Arabic are in `lib/words`, emails in `worker/mails.json`. `npm run words` lists what is missing or no longer used.

## Work on it

```
npm install
npm run build
node tests/server.mjs   # the real server with pretend payments, email, AI and YouTube, on localhost:8790
npm test                # engine and helper tests
npm run test:flow       # one customer from sign-up to refund
```

| Folder | What is in it |
|---|---|
| `app`, `views`, `components` | Addresses, pages and their parts |
| `lib/words` | French and Arabic |
| `lib/engine` | Speech reading, moment finding, face tracking, captions, voice, dubbing, cut-outs and export, all in the browser |
| `worker` | Accounts, limits, payments, emails, trends, autopilots and admin |
| `migrations` | The database |

`Provider` in `worker/billing.ts` is the only part that knows about Polar. Stripe can be added beside it.

## Licences

Whisper base (Apache 2.0), Supertonic 3 voices (OpenRAIL-M: its use restrictions are passed on in the terms, and the licence is at `/voice/LICENSE.txt`), YuNet face detector (MIT), U2-Net cut-outs (Apache 2.0), Mediabunny (MPL 2.0), Bagel Fat One, Onest, Baloo Bhaijaan 2 and Readex Pro (OFL).
