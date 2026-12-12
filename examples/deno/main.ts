// Run with:
//   deno run --allow-net --allow-env examples/deno/main.ts
// Set the GOOGLE_ADS_* environment variables first (see the Deno section in README.md).

// From a local checkout before the first npm publish, run `npm run build` and
// point this import at "../../dist/index.js" instead.
import {
  fromMicros,
  GoogleAdsApiError,
  GoogleAdsAuthError,
  GoogleAdsClient,
} from "npm:google-ads-edge";

const requiredEnv = [
  "GOOGLE_ADS_CLIENT_ID",
  "GOOGLE_ADS_CLIENT_SECRET",
  "GOOGLE_ADS_REFRESH_TOKEN",
  "GOOGLE_ADS_DEVELOPER_TOKEN",
  "GOOGLE_ADS_CUSTOMER_ID",
] as const;

const missing = requiredEnv.filter((name) => !Deno.env.get(name));
if (missing.length > 0) {
  console.error(
    `Missing required environment variables: ${missing.join(", ")}`,
  );
  Deno.exit(1);
}

const client = new GoogleAdsClient({
  clientId: Deno.env.get("GOOGLE_ADS_CLIENT_ID")!,
  clientSecret: Deno.env.get("GOOGLE_ADS_CLIENT_SECRET")!,
  refreshToken: Deno.env.get("GOOGLE_ADS_REFRESH_TOKEN")!,
  developerToken: Deno.env.get("GOOGLE_ADS_DEVELOPER_TOKEN")!,
  // Optional manager account to act through.
  loginCustomerId: Deno.env.get("GOOGLE_ADS_LOGIN_CUSTOMER_ID") || undefined,
});

try {
  const rows = await client.customer(Deno.env.get("GOOGLE_ADS_CUSTOMER_ID")!)
    .search(`
    SELECT campaign.id, campaign.name, metrics.cost_micros, metrics.clicks
    FROM campaign
    WHERE campaign.status = 'ENABLED' AND segments.date DURING LAST_7_DAYS
  `);

  if (rows.length === 0) {
    console.log("No campaigns found for the last 7 days.");
  }
  for (const row of rows) {
    console.log(
      row.campaign.name,
      fromMicros(row.metrics.costMicros),
      row.metrics.clicks,
    );
  }
} catch (e) {
  if (e instanceof GoogleAdsAuthError) {
    console.error(
      `Google Ads rejected the refresh token (${e.error}). Get a new refresh token and try again.`,
    );
  } else if (e instanceof GoogleAdsApiError) {
    console.error(
      `Google Ads API error ${e.status} ${e.apiStatus ?? ""} (request ${
        e.requestId ?? "unknown"
      }): ${e.message}`,
    );
  } else {
    throw e;
  }
  Deno.exit(1);
}
