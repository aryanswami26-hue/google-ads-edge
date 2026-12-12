import { GoogleAdsClient } from "google-ads-edge";

const client = new GoogleAdsClient({
  clientId: process.env.GOOGLE_ADS_CLIENT_ID!,
  clientSecret: process.env.GOOGLE_ADS_CLIENT_SECRET!,
  refreshToken: process.env.GOOGLE_ADS_REFRESH_TOKEN!,
  developerToken: process.env.GOOGLE_ADS_DEVELOPER_TOKEN,
  loginCustomerId: process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID,
});

const customer = client.customer(process.env.GOOGLE_ADS_CUSTOMER_ID!);

for await (const row of customer.searchStream(`
  SELECT campaign.id, campaign.name
  FROM campaign
  WHERE campaign.status = 'ENABLED'
`)) {
  console.log(row.campaign?.name);
}
