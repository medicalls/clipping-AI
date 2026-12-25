# Loudcut

Long videos in. Best bits out. Loudcut finds the moments worth posting in a long video, makes them vertical and captions every word. It also makes short videos from a topic, with an AI voice.

The heavy work runs in the customer's browser, so the whole service fits on Cloudflare's free plan.

## Go live

You need about an hour. Everything below is free except the domain.

1. **Cloudflare.** Create an account, open Workers & Pages, choose Create, then Import a repository, and pick this one. Use `npm run build` as the build command and `npx wrangler deploy && npx wrangler d1 migrations apply DB --remote` as the deploy command. The first deploy creates the database.
2. **Domain.** Buy one, add it to Cloudflare, then add it to the Worker under Settings, Domains & Routes.
3. **Settings.** In the Worker under Settings, Variables and Secrets, add the values below.
4. **Payments.** Create a [Polar](https://polar.sh) organization, submit it for review, and create an access token with permission for products, discounts, checkouts, customer sessions and webhooks. Add it as `POLAR_ACCESS_TOKEN`, sign in to your site, open `/admin` and press **Set up payments**. That creates the four prices, the founding discount and the webhook.
5. **Try it.** Do steps 3 and 4 first with a token from [sandbox.polar.sh](https://sandbox.polar.sh) and `POLAR_SANDBOX` set to `1`. Buy a plan with the test card 4242 4242 4242 4242, cancel it, then switch to the live token, remove `POLAR_SANDBOX` and press the button again.

| Name | What it is | Needed |
|---|---|---|
| `SITE_URL` | Your address, such as `https://loudcut.app` | Yes |
| `ADMIN_EMAILS` | Your email. Whoever signs in with it sees `/admin` | Yes |
| `RESEND_API_KEY`, `EMAIL_FROM` | From [Resend](https://resend.com), for sign-in codes and all other emails. `EMAIL_FROM` looks like `Loudcut <hello@loudcut.app>` | Yes, or Google below |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | For "Continue with Google". Redirect address: `https://your-domain/api/auth/google/callback` | Recommended |
| `POLAR_ACCESS_TOKEN` | Takes payments | To earn |
| `POLAR_SANDBOX` | `1` while testing | No |
| `POSTAL_ADDRESS` | Shown in promotional emails, which wait until it is set | For the email sequence |
| `PEXELS_API_KEY` | From [Pexels](https://www.pexels.com/api/), free footage for topic videos | Recommended |

If your domain isn't loudcut.app, also set `NEXT_PUBLIC_SITE_URL` as a build variable.

## Change prices, limits or the name

Everything is in `lib/plans.ts`. After a price change, deploy and press **Set up payments** again. Existing customers keep their old price. Put your legal name in `operator`, which the terms use.

## What the free plans allow

- Cloudflare: 100,000 requests a day and 10,000 AI units a day, which is roughly 125 videos ranked by the language model. After that, the built-in ranking in the browser takes over and nothing stops working.
- Resend: 100 emails a day.

## Work on it

```
npm install
npm run build
node tests/server.mjs   # the real server with pretend payments and email, on localhost:8790
npm test                # engine and helper tests
npm run test:flow       # one customer from sign-up to refund
```

| Folder | What is in it |
|---|---|
| `app`, `components` | Pages |
| `lib/engine` | Speech reading, moment finding, face tracking, captions, voice and export, all in the browser |
| `worker` | Accounts, limits, payments, emails, trends and admin |
| `migrations` | The database |

`Provider` in `worker/billing.ts` is the only part that knows about Polar. Stripe can be added beside it.

## Licences

Whisper base (Apache 2.0), Kokoro voice (Apache 2.0), pronunciation list from misaki (Apache 2.0), YuNet face detector (MIT), Mediabunny (MPL 2.0), Bagel Fat One, Onest and Baloo Bhaijaan 2 (OFL).
