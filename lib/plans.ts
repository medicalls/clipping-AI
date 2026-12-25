// The one place for names, prices and limits. The site, the server and the Polar setup all read it.
export const BRAND = { name: "Loudcut", tagline: "Long videos in. Best bits out.", contact: "hello@loudcut.app", founder: "Roberto", operator: "" }; // operator: the legal name of the person or company behind the service, shown in the terms;

export type PlanId = "free" | "creator" | "pro";
export type Interval = "month" | "year";

export const PLANS: Record<PlanId, {
  id: PlanId; name: string; month: number; year: number; exports: number; topics: number;
  watermark: boolean; allStyles: boolean; trends: boolean; brandKits: number; batch: boolean; pitch: string; features: string[];
}> = {
  free: {
    id: "free", name: "Free", month: 0, year: 0, exports: 5, topics: 1, watermark: true, allStyles: false, trends: false, brandKits: 0, batch: false,
    pitch: "Find out what's hiding in your videos.",
    features: ["Find clips in as many videos as you like", "5 exports a month, with a small Loudcut mark", "2 caption styles", "Full HD vertical, square or wide"],
  },
  creator: {
    id: "creator", name: "Creator", month: 19, year: 144, exports: 300, topics: 30, watermark: false, allStyles: true, trends: true, brandKits: 1, batch: false,
    pitch: "For people who post every day.",
    features: ["300 exports a month, no mark", "All 5 caption styles", "See which clips match what's trending today", "30 topic videos a month with an AI voice", "Your logo and color on every clip"],
  },
  pro: {
    id: "pro", name: "Pro", month: 39, year: 288, exports: 1000, topics: 150, watermark: false, allStyles: true, trends: true, brandKits: 20, batch: true,
    pitch: "For editors and agencies with several clients.",
    features: ["1,000 exports a month", "Export every clip in one go", "20 brand kits, one for each client", "150 topic videos a month with an AI voice", "Everything in Creator"],
  },
};

/** Creator, first year at $99, for the first 50 buyers. Renews at the normal yearly price. */
export const FOUNDING = { seats: 50, price: 99, plan: "creator" as PlanId };
export const FREE_STYLES = ["loud", "clean", "none"];
export const REFERRAL = { bonus: 2, max: 5 };

export const exportLimit = (plan: PlanId, referrals: number, wasReferred: boolean) =>
  PLANS[plan].exports + (plan === "free" ? REFERRAL.bonus * (Math.min(REFERRAL.max, referrals) + (wasReferred ? 1 : 0)) : 0);
