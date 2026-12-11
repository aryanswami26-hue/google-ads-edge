import { GoogleAdsClient, GoogleAdsAuthError, GoogleAdsApiError, fromMicros } from "google-ads-edge";

export interface Env {
  GOOGLE_ADS_CLIENT_ID: string;
  GOOGLE_ADS_CLIENT_SECRET: string;
  GOOGLE_ADS_REFRESH_TOKEN: string;
  GOOGLE_ADS_DEVELOPER_TOKEN: string;
  GOOGLE_ADS_CUSTOMER_ID: string;
  GOOGLE_ADS_LOGIN_CUSTOMER_ID?: string;
}

/** GET / → last 7 days of spend and clicks per enabled campaign, as JSON. */
export default {
  async fetch(_request: Request, env: Env): Promise<Response> {
    const client = new GoogleAdsClient({
      clientId: env.GOOGLE_ADS_CLIENT_ID,
      clientSecret: env.GOOGLE_ADS_CLIENT_SECRET,
      refreshToken: env.GOOGLE_ADS_REFRESH_TOKEN,
      developerToken: env.GOOGLE_ADS_DEVELOPER_TOKEN,
      loginCustomerId: env.GOOGLE_ADS_LOGIN_CUSTOMER_ID || undefined,
    });

    try {
      const campaigns = [];
      for await (const row of client.customer(env.GOOGLE_ADS_CUSTOMER_ID).searchStream(`
        SELECT campaign.id, campaign.name, metrics.cost_micros, metrics.clicks
        FROM campaign
        WHERE campaign.status = 'ENABLED' AND segments.date DURING LAST_7_DAYS
      `)) {
        campaigns.push({
          id: row.campaign.id,
          name: row.campaign.name,
          spend: fromMicros(row.metrics.costMicros),
          clicks: Number(row.metrics.clicks ?? 0),
        });
      }
      return Response.json({ campaigns });
    } catch (e) {
      if (e instanceof GoogleAdsAuthError) {
        return Response.json({ error: "reconnect_google_ads", detail: e.error }, { status: 401 });
      }
      if (e instanceof GoogleAdsApiError) {
        return Response.json({ error: e.apiStatus, message: e.message, requestId: e.requestId }, { status: 502 });
      }
      throw e;
    }
  },
};
