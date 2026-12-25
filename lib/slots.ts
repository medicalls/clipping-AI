const HOUR = 3_600_000;
const formats = new Map<string, Intl.DateTimeFormat>();
/** Hour of the day, with minutes as a fraction, on the customer's clock. */
export function hourIn(zone: string, t: number) {
  if (!formats.has(zone)) formats.set(zone, new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }));
  const [h, m] = formats.get(zone)!.format(t).split(":").map(Number);
  return h + m / 60;
}
/** The next time a video may go out: `every` hours after the last one, never in the quiet hours, at least 20 minutes from now. */
export function nextSlot(c: { every: number; from: number; to: number; zone: string; start: number }, last: number | undefined, now: number) {
  const soon = now + HOUR / 3;
  let t = last ? last + c.every * HOUR : Math.max(c.start, soon);
  while (t < soon) t += c.every * HOUR; // slots missed while nobody filled the calendar are skipped, not posted in a burst
  const h = hourIn(c.zone, t);
  if (h < c.from) t += (c.from - h) * HOUR; else if (h > c.to) t += (24 - h + c.from) * HOUR;
  return Math.round(t / 60_000) * 60_000;
}
