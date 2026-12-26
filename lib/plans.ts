import { msg } from "./msg";
// The one place for names, prices and limits. The site, the server and the Polar setup all read it.
export const BRAND = { name: "Loudcut", tagline: msg("Long videos in. Best bits out."), site: "https://app.loudcut.workers.dev", contact: "aliouldlahoucine@gmail.com", founder: "Roberto", operator: "" }; // operator: the legal name of the person or company behind the service, shown in the terms

/** Google keeps videos sent by an unchecked app private, so YouTube posting stays off, and the site doesn't promise it, until Google has approved Loudcut. */
export const YOUTUBE: boolean = false;

export type PlanId = "free" | "creator" | "pro" | "shop";
export type PaidPlan = Exclude<PlanId, "free">;
export type Interval = "month" | "year";
export type Kind = "clip" | "topic" | "ad";

export type Plan = {
  id: PlanId; name: string; month: number; year: number;
  exports: number; topics: number; ads: number; pictures: number; // each month
  dubs: boolean; pilots: number; everyHours: number; // autopilots, and the shortest gap between two posts
  watermark: boolean; allStyles: boolean; trends: boolean; brandKits: number; batch: boolean; pitch: string; features: string[];
};
export const PLANS: Record<PlanId, Plan> = {
  free: {
    id: "free", name: msg("Free"), month: 0, year: 0, exports: 5, topics: 1, ads: 1, pictures: 2, dubs: false, pilots: 0, everyHours: 24, watermark: true, allStyles: false, trends: false, brandKits: 0, batch: false,
    pitch: msg("Find out what's hiding in your videos."),
    features: [msg("Find clips in as many videos as you like"), msg("5 exports a month, with a small Loudcut mark"), msg("1 topic video and 1 product ad a month"), msg("Try every voice and language before you pay"), msg("Full HD vertical, square or wide")],
  },
  creator: {
    id: "creator", name: "Creator", month: 19, year: 144, exports: 300, topics: 31, ads: 5, pictures: 30, dubs: true, pilots: 1, everyHours: 24, watermark: false, allStyles: true, trends: true, brandKits: 1, batch: false,
    pitch: msg("For people who post every day."),
    features: [msg("300 exports a month, no mark"), msg("Dub and change voices in 31 languages"), msg("31 topic videos a month"), msg("Autopilot: a new video every day"), msg("All 5 caption styles, your logo and color"), msg("See which clips match what's trending today")],
  },
  pro: {
    id: "pro", name: "Pro", month: 39, year: 288, exports: 1000, topics: 200, ads: 20, pictures: 100, dubs: true, pilots: 5, everyHours: 4, watermark: false, allStyles: true, trends: true, brandKits: 20, batch: true,
    pitch: msg("For several channels or several clients."),
    features: [msg("Everything in Creator"), msg("1,000 exports a month, all clips in one go"), msg("200 topic videos a month"), msg("5 autopilots, a video every 4 hours"), msg("20 product ads a month"), msg("20 brand kits, one for each client")],
  },
  shop: {
    id: "shop", name: "Shop", month: 59, year: 468, exports: 1000, topics: 60, ads: 200, pictures: 300, dubs: true, pilots: 3, everyHours: 8, watermark: false, allStyles: true, trends: true, brandKits: 5, batch: true,
    pitch: msg("For stores that test a lot of ads."),
    features: [msg("Everything in Creator"), msg("200 product ads a month"), msg("300 AI pictures of your product in real scenes"), msg("Remake a product video with a new voice and look"), msg("Several openings of each ad, ready to test"), msg("3 autopilots, a video every 8 hours")],
  },
};
export const PAID = ["creator", "pro", "shop"] as const satisfies PaidPlan[];
export const isPaid = (v: unknown): v is PaidPlan => PAID.includes(v as PaidPlan);

/** Half price on any monthly plan for two months, for the first 100 buyers. */
export const LAUNCH = { seats: 100, percent: 50, months: 2 };
export const FREE_STYLES = ["loud", "clean", "none"];
export const REFERRAL = { bonus: 2, max: 5 };
/** AI pictures all customers together can make in a day. Kept inside Cloudflare's free daily allowance; raise it after moving to the paid Workers plan. */
export const PICTURES_A_DAY = 50; // about 125 units each, which leaves around 4,000 of the 10,000 for writing and translating

export const exportLimit = (plan: PlanId, referrals: number, wasReferred: boolean) =>
  PLANS[plan].exports + (plan === "free" ? REFERRAL.bonus * (Math.min(REFERRAL.max, referrals) + (wasReferred ? 1 : 0)) : 0);
