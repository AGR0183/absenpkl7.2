/**
 * Autentikasi Bearer token untuk endpoint cron/webhook di `/api/public/hooks/*`.
 * Mendukung `CRON_SECRET` (standar Vercel Cron) maupun `LOVABLE_CRON_SECRET` /
 * `LOVABLE_CRON_SECRET_PREVIOUS`.
 */
export async function authenticateHookRequest(request: Request): Promise<Response | null> {
  const candidates = [
    process.env["CRON_SECRET"],
    process.env["LOVABLE_CRON_SECRET"],
    process.env["LOVABLE_CRON_SECRET_PREVIOUS"],
  ].filter((value): value is string => typeof value === "string" && value.length > 0);

  if (candidates.length === 0) {
    return new Response(JSON.stringify({ error: "CRON_SECRET is not configured" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  const match = /^Bearer ([^\s,]+)$/.exec(request.headers.get("authorization") ?? "");
  const token = match?.[1];
  if (!token) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { createHash, timingSafeEqual } = await import("node:crypto");
  const digest = (value: string) => createHash("sha256").update(value, "utf8").digest();
  const providedDigest = digest(token);

  const authorized = candidates.some((secret) => timingSafeEqual(providedDigest, digest(secret)));
  if (!authorized) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  return null;
}
