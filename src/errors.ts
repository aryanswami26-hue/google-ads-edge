/** One entry of a GoogleAdsFailure, as the REST API returns it (camelCase). */
export interface GoogleAdsErrorDetail {
  errorCode?: Record<string, string>;
  message?: string;
  trigger?: Record<string, unknown>;
  location?: { fieldPathElements?: { fieldName?: string; index?: number }[] };
  details?: Record<string, unknown>;
}

/**
 * Thrown when the OAuth token refresh fails, for example `invalid_grant`
 * after a refresh token is revoked. The original OAuth error is kept so
 * callers can tell an auth problem from an API problem.
 */
export class GoogleAdsAuthError extends Error {
  override readonly name = "GoogleAdsAuthError";
  constructor(
    message: string,
    /** HTTP status from the OAuth token response. */
    readonly status: number,
    /** OAuth error code, for example "invalid_grant". */
    readonly error?: string,
    /** Human-readable OAuth error description, when provided. */
    readonly errorDescription?: string,
  ) {
    super(message);
  }
}

/** Thrown for any non-2xx Google Ads API response, or an error inside a stream. */
export class GoogleAdsApiError extends Error {
  override readonly name = "GoogleAdsApiError";
  constructor(
    message: string,
    /** HTTP status of the response (0 when the error arrived inside a 200 stream). */
    readonly status: number,
    /** Google RPC status name, for example "INVALID_ARGUMENT" or "PERMISSION_DENIED". */
    readonly apiStatus: string | undefined,
    /** Errors from the GoogleAdsFailure detail; empty when the API sent none. */
    readonly errors: GoogleAdsErrorDetail[],
    readonly requestId: string | undefined,
    /** Every detail object the API sent, GoogleAdsFailure and others (ErrorInfo, Help, ...). */
    readonly details: Record<string, unknown>[],
  ) {
    super(message);
  }
}

interface RpcError {
  code?: number;
  message?: string;
  status?: string;
  details?: Record<string, unknown>[];
}

function findRpcError(body: unknown): RpcError | undefined {
  if (Array.isArray(body)) {
    for (const item of body) {
      const found = findRpcError(item);
      if (found) return found;
    }
    return undefined;
  }
  if (body && typeof body === "object" && "error" in body) {
    const error = (body as { error: unknown }).error;
    if (error && typeof error === "object") return error as RpcError;
  }
  return undefined;
}

/** Builds a GoogleAdsApiError from a REST error body (object or streamed array). */
export function toApiError(status: number, body: unknown, fallbackText?: string): GoogleAdsApiError {
  const rpc = findRpcError(body);
  const details = Array.isArray(rpc?.details) ? rpc!.details : [];
  const failure = details.find((d) =>
    String(d?.["@type"] ?? "").endsWith(".errors.GoogleAdsFailure"),
  ) as { errors?: GoogleAdsErrorDetail[]; requestId?: string } | undefined;
  const errors = Array.isArray(failure?.errors) ? failure!.errors : [];
  const message =
    errors[0]?.message ??
    rpc?.message ??
    (fallbackText && fallbackText.trim() ? fallbackText.trim().slice(0, 500) : `Google Ads API request failed with HTTP ${status}`);
  return new GoogleAdsApiError(message, status, rpc?.status, errors, failure?.requestId, details);
}
