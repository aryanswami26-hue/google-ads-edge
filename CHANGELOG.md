# Changelog

## 0.1.0

First release.

- `GoogleAdsClient` with OAuth refresh-token flow (cached, one in-flight refresh) or a caller-supplied access token.
- `customer().search`, `searchPages`, `searchStream` (Web streams, cancellable), `mutate`.
- `listAccessibleCustomers`.
- `GoogleAdsAuthError` and `GoogleAdsApiError` with parsed `GoogleAdsFailure` details.
- Defaults to Google Ads API v26.
- Unit tests and a workerd (Cloudflare Workers runtime) smoke test via Miniflare; CI runs them on Node 20, 22 and 24.
