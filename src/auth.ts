import { GoogleAdsAuthError } from "./errors.js";

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface OAuthCredentials {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
}

const TOKEN_URL = "https://oauth2.googleapis.com/token";
/** Refresh this long before the token's stated expiry. */
const EXPIRY_MARGIN_MS = 60_000;

/**
 * Exchanges a refresh token for access tokens with plain fetch, caches each
 * token until shortly before it expires, and shares one in-flight refresh
 * between concurrent callers.
 */
export class RefreshTokenProvider {
  private token?: string;
  private expiresAt = 0;
  private inflight?: Promise<string>;

  constructor(
    private readonly credentials: OAuthCredentials,
    private readonly fetchImpl: FetchLike,
    private readonly now: () => number = Date.now,
  ) {}

  getAccessToken(): Promise<string> {
    if (this.token && this.now() < this.expiresAt - EXPIRY_MARGIN_MS) {
      return Promise.resolve(this.token);
    }
    this.inflight ??= this.refresh().finally(() => {
      this.inflight = undefined;
    });
    return this.inflight;
  }

  private async refresh(): Promise<string> {
    const body = new URLSearchParams({
      grant_type: "refresh_token",
      client_id: this.credentials.clientId,
      client_secret: this.credentials.clientSecret,
      refresh_token: this.credentials.refreshToken,
    });
    const res = await this.fetchImpl(TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    const text = await res.text();
    let data: Record<string, unknown> | undefined;
    try {
      data = JSON.parse(text);
    } catch {
      data = undefined;
    }
    if (!res.ok || typeof data?.access_token !== "string") {
      const error = typeof data?.error === "string" ? data.error : undefined;
      const description =
        typeof data?.error_description === "string" ? data.error_description : undefined;
      throw new GoogleAdsAuthError(
        `OAuth token refresh failed: ${error ?? `HTTP ${res.status}`}${description ? ` (${description})` : ""}`,
        res.status,
        error,
        description,
      );
    }
    const expiresIn = Number(data.expires_in);
    this.token = data.access_token;
    this.expiresAt = this.now() + (Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn : 3600) * 1000;
    return this.token;
  }
}
