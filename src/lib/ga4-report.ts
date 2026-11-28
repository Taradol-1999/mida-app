import "server-only";
import { importPKCS8, SignJWT } from "jose";

type Source = { label: string; value: number };
export type AnalyticsReport = { status: "ready"; sources: Source[] } | { status: "unconfigured" | "error" };

export async function getAnalyticsSources(
  year: number,
  month: number | "all",
  projectSlug?: string,
): Promise<AnalyticsReport> {
  const property = process.env.GA4_PROPERTY_ID?.trim();
  const email = process.env.GA4_CLIENT_EMAIL?.trim();
  const privateKey = process.env.GA4_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!property || !email || !privateKey) return { status: "unconfigured" };
  if (!/^\d+$/.test(property)) return { status: "error" };

  try {
    const key = await importPKCS8(privateKey, "RS256");
    const assertion = await new SignJWT({ scope: "https://www.googleapis.com/auth/analytics.readonly" })
      .setProtectedHeader({ alg: "RS256", typ: "JWT" })
      .setIssuer(email)
      .setAudience("https://oauth2.googleapis.com/token")
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(key);
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!tokenResponse.ok) throw new Error("GA4 authentication failed");
    const token = (await tokenResponse.json()) as { access_token?: string };
    if (!token.access_token) throw new Error("GA4 token missing");
    const date = `${year}-${String(month === "all" ? 1 : month).padStart(2, "0")}`;
    const lastDay = month === "all" ? 31 : new Date(Date.UTC(year, month, 0)).getUTCDate();
    const endDate = month === "all" ? `${year}-12-31` : `${date}-${lastDay}`;
    const response = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${property}:runReport`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token.access_token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        dateRanges: [
          { startDate: projectSlug ? "2015-08-14" : `${date}-01`, endDate: projectSlug ? "today" : endDate },
        ],
        dimensions: [{ name: "sessionSource" }],
        metrics: [{ name: projectSlug ? "screenPageViews" : "sessions" }],
        ...(projectSlug
          ? {
              dimensionFilter: {
                filter: {
                  fieldName: "pagePath",
                  inListFilter: { values: [`/projects/${projectSlug}`, `/projects/${projectSlug}/`] },
                },
              },
            }
          : {}),
        orderBys: [{ metric: { metricName: projectSlug ? "screenPageViews" : "sessions" }, desc: true }],
        limit: 10,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error("GA4 report failed");
    const report = (await response.json()) as {
      rows?: Array<{ dimensionValues?: Array<{ value?: string }>; metricValues?: Array<{ value?: string }> }>;
    };
    return {
      status: "ready",
      sources: (report.rows ?? []).map((row) => ({
        label: row.dimensionValues?.[0]?.value || "ไม่ระบุ",
        value: Number(row.metricValues?.[0]?.value || 0),
      })),
    };
  } catch {
    return { status: "error" };
  }
}
