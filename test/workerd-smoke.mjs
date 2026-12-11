// Runs the built package inside Cloudflare's real Workers runtime (workerd, via
// Miniflare). Outbound requests go to a mock of Google's OAuth and Ads endpoints,
// so this checks the code runs on Workers, not that Google's API accepts it.
import { build } from "esbuild";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import assert from "node:assert/strict";

const worker = `
import { GoogleAdsClient, GoogleAdsAuthError } from "./dist/index.js";
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const client = new GoogleAdsClient({
      clientId: "cid", clientSecret: "secret",
      refreshToken: url.searchParams.get("refresh") ?? "good",
      developerToken: "dev",
    });
    try {
      const names = [];
      for await (const row of client.customer("123-456-7890").searchStream("SELECT campaign.name FROM campaign")) {
        names.push(row.campaign.name);
      }
      return Response.json({ ok: true, names });
    } catch (e) {
      return Response.json({ ok: false, name: e.name, error: e.error ?? null, message: e.message });
    }
  },
};`;

const bundled = await build({
  stdin: { contents: worker, resolveDir: process.cwd(), loader: "js" },
  bundle: true, format: "esm", platform: "neutral", write: false,
});

const seen = [];
const mf = new Miniflare(convertV4MiniflareOptions({
  modules: true,
  script: bundled.outputFiles[0].text,
  compatibilityDate: "2025-01-01",
  outboundService: async (request) => {
    const url = new URL(request.url);
    seen.push(`${request.method} ${url.host}${url.pathname}`);
    if (url.host === "oauth2.googleapis.com") {
      const body = new URLSearchParams(await request.text());
      if (body.get("refresh_token") === "revoked") {
        return Response.json({ error: "invalid_grant", error_description: "Token has been expired or revoked." }, { status: 400 });
      }
      return Response.json({ access_token: "tok", expires_in: 3599 });
    }
    assert.equal(request.headers.get("authorization"), "Bearer tok");
    assert.equal(request.headers.get("developer-token"), "dev");
    // Stream the body in small pieces, as Google does.
    const text = JSON.stringify([{ results: [{ campaign: { name: "Brand" } }] }, { results: [{ campaign: { name: "Generic" } }] }]);
    const enc = new TextEncoder();
    const stream = new ReadableStream({
      start(c) { for (let i = 0; i < text.length; i += 5) c.enqueue(enc.encode(text.slice(i, i + 5))); c.close(); },
    });
    return new Response(stream, { headers: { "content-type": "application/json" } });
  },
}));

try {
  const good = await (await mf.dispatchFetch("http://worker/")).json();
  console.log("workerd, good token:", JSON.stringify(good));
  assert.deepEqual(good, { ok: true, names: ["Brand", "Generic"] });

  const revoked = await (await mf.dispatchFetch("http://worker/?refresh=revoked")).json();
  console.log("workerd, revoked token:", JSON.stringify(revoked));
  assert.equal(revoked.ok, false);
  assert.equal(revoked.name, "GoogleAdsAuthError");
  assert.equal(revoked.error, "invalid_grant");

  console.log("requests seen:", seen.join(" | "));
  console.log("PASS: runs in workerd");
} finally {
  await mf.dispose();
}
