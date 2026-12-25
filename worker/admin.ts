import { Hono } from "hono";
import { isPaid } from "../lib/plans";
import { setupBilling, catalog, provider } from "./billing";
import { DAY, need, now, Oops, site, type App } from "./lib";
import { refreshTrends } from "./trends";

export const admin = new Hono<App>();
admin.use("*", async (c, next) => { if (!need(c).admin) throw new Oops(404, "There's nothing here."); await next(); });

admin.get("/overview", async (c) => {
  const { DB } = c.env;
  const one = async (sql: string, ...v: unknown[]) => Number((await DB.prepare(sql).bind(...v).first<{ n: number }>())?.n ?? 0);
  const since = now() - 30 * DAY, from = new Date(since).toISOString().slice(0, 10);
  const [users, signups, active, payers, mrr, revenue, exports30, failedMail, waitingMail, stats, sources, list] = await Promise.all([
    one("SELECT COUNT(*) n FROM users"), one("SELECT COUNT(*) n FROM users WHERE created_at > ?", since),
    one("SELECT COUNT(DISTINCT user_id) n FROM exports WHERE created_at > ?", since),
    one("SELECT COUNT(*) n FROM subscriptions WHERE status = 'active' AND period_end > ?", now()),
    one("SELECT SUM(CASE interval WHEN 'year' THEN amount / 12.0 ELSE amount END) n FROM subscriptions WHERE status = 'active' AND canceling = 0 AND period_end > ?", now()),
    one("SELECT SUM(amount - refunded) n FROM payments"), one("SELECT COUNT(*) n FROM exports WHERE created_at > ?", since),
    one("SELECT COUNT(*) n FROM emails WHERE sent_at IS NULL AND tries BETWEEN 4 AND 8"), one("SELECT COUNT(*) n FROM emails WHERE sent_at IS NULL AND tries < 4"),
    DB.prepare("SELECT day, name, n FROM stats WHERE day >= ? ORDER BY day").bind(from).all(),
    DB.prepare("SELECT COALESCE(NULLIF(source, ''), 'direct') source, COUNT(*) n FROM users WHERE created_at > ? GROUP BY 1 ORDER BY n DESC LIMIT 8").bind(since).all(),
    catalog(c.env),
  ]);
  return c.json({
    users, signups, active, payers, mrr, revenue, exports: exports30, stats: stats.results, sources: sources.results, mail: { failed: failedMail, waiting: waitingMail },
    setup: {
      email: !!(c.env.RESEND_API_KEY && c.env.EMAIL_FROM), postal: !!c.env.POSTAL_ADDRESS, google: !!(c.env.GOOGLE_CLIENT_ID && c.env.GOOGLE_CLIENT_SECRET), polar: provider.ready(c.env), sandbox: !!c.env.POLAR_SANDBOX,
      billing: !!list, stock: !!c.env.PEXELS_API_KEY, ai: !!(c.env.AI || c.env.AI_URL), site: site(c),
    },
  });
});

admin.get("/users", async (c) => {
  const q = `%${(c.req.query("q") ?? "").replace(/[%_]/g, "")}%`;
  const { results } = await c.env.DB.prepare(
    `SELECT u.id, u.email, u.name, u.created_at, u.seen_at, u.comp_plan, u.source, (SELECT COUNT(*) FROM exports e WHERE e.user_id = u.id) exports,
     (SELECT plan FROM subscriptions s WHERE s.user_id = u.id AND s.status IN ('active','past_due') AND s.period_end > ? LIMIT 1) paid_plan
     FROM users u WHERE u.email LIKE ? ORDER BY u.created_at DESC LIMIT 100`).bind(now(), q).all();
  return c.json({ users: results });
});

admin.post("/users/:id/plan", async (c) => {
  const { plan } = await c.req.json<{ plan: string | null }>();
  if (plan !== null && !isPaid(plan)) throw new Oops(400, "Choose a plan or none.");
  await c.env.DB.prepare("UPDATE users SET comp_plan = ? WHERE id = ?").bind(plan, c.req.param("id")).run();
  return c.json({ ok: true });
});

admin.post("/billing/setup", async (c) => c.json({ ok: true, products: Object.keys((await setupBilling(c.env, site(c))).products).length }));
admin.post("/trends/refresh", async (c) => c.json({ ok: true, found: await refreshTrends(c.env) }));
