import { GoogleAdsApiError, GoogleAdsAuthError, GoogleAdsClient } from "google-ads-edge";
import { Hono } from "hono";

interface Env {
  GOOGLE_ADS_CLIENT_ID: string;
  GOOGLE_ADS_CLIENT_SECRET: string;
  GOOGLE_ADS_REFRESH_TOKEN: string;
  GOOGLE_ADS_DEVELOPER_TOKEN: string;
  GOOGLE_ADS_LOGIN_CUSTOMER_ID?: string;
}

const app = new Hono<{ Bindings: Env }>();

app.get("/campaigns/:customerId", async (c) => {
  const client = new GoogleAdsClient({
    clientId: c.env.GOOGLE_ADS_CLIENT_ID,
    clientSecret: c.env.GOOGLE_ADS_CLIENT_SECRET,
    refreshToken: c.env.GOOGLE_ADS_REFRESH_TOKEN,
    developerToken: c.env.GOOGLE_ADS_DEVELOPER_TOKEN,
    loginCustomerId: c.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID || undefined,
  });

  try {
    const campaigns = await client.customer(c.req.param("customerId")).search(`
      SELECT campaign.id, campaign.name
      FROM campaign
      WHERE campaign.status = 'ENABLED'
    `);
    return c.json({ campaigns });
  } catch (e) {
    if (e instanceof GoogleAdsAuthError) {
      return c.json({ error: "reconnect_google_ads", detail: e.error }, 401);
    }
    if (e instanceof GoogleAdsApiError) {
      return c.json({ error: e.apiStatus, message: e.message, requestId: e.requestId }, 502);
    }
    throw e;
  }
});

export default app;
