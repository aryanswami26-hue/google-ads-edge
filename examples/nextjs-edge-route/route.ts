// app/api/google-ads/campaigns/route.ts
import { GoogleAdsClient, GoogleAdsAuthError, fromMicros } from "google-ads-edge";

export const runtime = "edge";

const client = new GoogleAdsClient({
  clientId: process.env.GOOGLE_ADS_CLIENT_ID!,
  clientSecret: process.env.GOOGLE_ADS_CLIENT_SECRET!,
  refreshToken: process.env.GOOGLE_ADS_REFRESH_TOKEN!,
  developerToken: process.env.GOOGLE_ADS_DEVELOPER_TOKEN,
  loginCustomerId: process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID,
});

export async function GET() {
  try {
    const rows = await client.customer(process.env.GOOGLE_ADS_CUSTOMER_ID!).search(`
      SELECT campaign.name, metrics.cost_micros
      FROM campaign
      WHERE segments.date DURING THIS_MONTH
    `);
    const spend = rows.reduce((sum, r) => sum + fromMicros(r.metrics?.costMicros), 0);
    return Response.json({ campaigns: rows.length, monthToDateSpend: spend });
  } catch (e) {
    if (e instanceof GoogleAdsAuthError) {
      return Response.json({ error: "reconnect_google_ads" }, { status: 401 });
    }
    throw e;
  }
}
