export {
  GoogleAdsClient,
  Customer,
  DEFAULT_API_VERSION,
  type GoogleAdsClientOptions,
  type GoogleAdsRow,
  type SearchOptions,
  type SearchPage,
  type MutateOptions,
  type CustomerOptions,
} from "./client.js";
export { GoogleAdsApiError, GoogleAdsAuthError, toApiError, type GoogleAdsErrorDetail } from "./errors.js";
export { RefreshTokenProvider, type OAuthCredentials, type FetchLike } from "./auth.js";
export { parseJsonArrayStream } from "./stream.js";
export { normalizeCustomerId, fromMicros, toMicros } from "./utils.js";
