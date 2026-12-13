import { GoogleAdsClient } from "npm:google-ads-edge";

Deno.serve(async () => {
  const client = new GoogleAdsClient({
    clientId: Deno.env.get("GOOGLE_ADS_CLIENT_ID")!,
    clientSecret: Deno.env.get("GOOGLE_ADS_CLIENT_SECRET")!,
    refreshToken: Deno.env.get("GOOGLE_ADS_REFRESH_TOKEN")!,
    developerToken: Deno.env.get("GOOGLE_ADS_DEVELOPER_TOKEN")!,
    loginCustomerId: Deno.env.get("GOOGLE_ADS_LOGIN_CUSTOMER_ID") || undefined,
  });

  const rows = await client.customer(Deno.env.get("GOOGLE_ADS_CUSTOMER_ID")!)
    .search(`
    SELECT campaign.id, campaign.name, metrics.cost_micros, metrics.clicks
    FROM campaign
    WHERE campaign.status = 'ENABLED' AND segments.date DURING LAST_7_DAYS
  `);

  return Response.json(rows);
});
