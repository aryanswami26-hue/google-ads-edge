import { RefreshTokenProvider, type FetchLike } from "./auth.js";
import { toApiError } from "./errors.js";
import { parseJsonArrayStream } from "./stream.js";
import { normalizeCustomerId } from "./utils.js";

/** Default Google Ads API version. Override with `apiVersion` when Google releases a new one. */
export const DEFAULT_API_VERSION = "v26";
const DEFAULT_BASE_URL = "https://googleads.googleapis.com";

/** A row as the REST API returns it: camelCase keys, int64 values as strings. */
export type GoogleAdsRow = Record<string, any>;

export interface GoogleAdsClientOptions {
  /** OAuth client ID. Needed with `clientSecret` and `refreshToken` unless `accessToken` is given. */
  clientId?: string;
  clientSecret?: string;
  refreshToken?: string;
  /** A ready access token, or a function that returns one (for service accounts or your own cache). */
  accessToken?: string | (() => string | Promise<string>);
  /** Sent as the `developer-token` header when set. */
  developerToken?: string;
  /** Manager account to act through, sent as `login-customer-id`. */
  loginCustomerId?: string | number;
  apiVersion?: string;
  /** Custom fetch (tests, proxies). Defaults to the runtime's global fetch. */
  fetch?: FetchLike;
  baseUrl?: string;
}

export interface SearchOptions {
  /** Ask the API for the total row count; returned by `searchPages` on each page. */
  returnTotalResultsCount?: boolean;
  validateOnly?: boolean;
}

export interface SearchPage<T> {
  results: T[];
  nextPageToken?: string;
  totalResultsCount?: string;
  fieldMask?: string;
}

export interface MutateOptions {
  partialFailure?: boolean;
  validateOnly?: boolean;
  responseContentType?: "RESOURCE_NAME_ONLY" | "MUTABLE_RESOURCE";
}

export interface CustomerOptions {
  /** Overrides the client's `loginCustomerId` for this customer. */
  loginCustomerId?: string | number;
}

export class GoogleAdsClient {
  private readonly fetchImpl: FetchLike;
  private readonly getToken: () => Promise<string>;
  readonly apiVersion: string;
  private readonly baseUrl: string;

  constructor(private readonly options: GoogleAdsClientOptions) {
    const custom = options.fetch;
    // Call the global fetch unbound-safe: Workers throw "Illegal invocation" otherwise.
    this.fetchImpl = custom ?? ((input, init) => globalThis.fetch(input, init));
    this.apiVersion = options.apiVersion ?? DEFAULT_API_VERSION;
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");

    const { accessToken } = options;
    if (accessToken !== undefined) {
      this.getToken = async () => (typeof accessToken === "function" ? accessToken() : accessToken);
    } else if (options.clientId && options.clientSecret && options.refreshToken) {
      const provider = new RefreshTokenProvider(
        { clientId: options.clientId, clientSecret: options.clientSecret, refreshToken: options.refreshToken },
        this.fetchImpl,
      );
      this.getToken = () => provider.getAccessToken();
    } else {
      throw new TypeError(
        "GoogleAdsClient needs either `accessToken`, or `clientId`, `clientSecret` and `refreshToken`",
      );
    }
  }

  /** Returns a handle for one customer (ad account). */
  customer(customerId: string | number, options: CustomerOptions = {}): Customer {
    return new Customer(this, normalizeCustomerId(customerId), options.loginCustomerId ?? this.options.loginCustomerId);
  }

  /** Lists the resource names of customers the authenticated user can access directly. */
  async listAccessibleCustomers(): Promise<string[]> {
    const res = await this.send("GET", `customers:listAccessibleCustomers`, undefined, undefined);
    const data = (await res.json()) as { resourceNames?: string[] };
    return data.resourceNames ?? [];
  }

  /** Low-level request. Throws GoogleAdsApiError on a non-2xx response. */
  async send(
    method: "GET" | "POST",
    path: string,
    body: unknown,
    loginCustomerId: string | number | undefined,
  ): Promise<Response> {
    const headers: Record<string, string> = {
      authorization: `Bearer ${await this.getToken()}`,
      accept: "application/json",
    };
    if (body !== undefined) headers["content-type"] = "application/json";
    if (this.options.developerToken) headers["developer-token"] = this.options.developerToken;
    if (loginCustomerId !== undefined && loginCustomerId !== "") {
      headers["login-customer-id"] = normalizeCustomerId(loginCustomerId);
    }
    const res = await this.fetchImpl(`${this.baseUrl}/${this.apiVersion}/${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) {
      const text = await res.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = undefined;
      }
      throw toApiError(res.status, parsed, text);
    }
    return res;
  }
}

export class Customer {
  constructor(
    private readonly client: GoogleAdsClient,
    readonly customerId: string,
    private readonly loginCustomerId: string | number | undefined,
  ) {}

  /** Runs a GAQL query and returns every row, following page tokens. */
  async search<T = GoogleAdsRow>(query: string, options: SearchOptions = {}): Promise<T[]> {
    const rows: T[] = [];
    for await (const page of this.searchPages<T>(query, options)) rows.push(...page.results);
    return rows;
  }

  /** Runs a GAQL query and yields one page at a time. */
  async *searchPages<T = GoogleAdsRow>(query: string, options: SearchOptions = {}): AsyncGenerator<SearchPage<T>> {
    let pageToken: string | undefined;
    do {
      const res = await this.client.send(
        "POST",
        `customers/${this.customerId}/googleAds:search`,
        { query, pageToken, ...options },
        this.loginCustomerId,
      );
      const data = (await res.json()) as SearchPage<T> & { results?: T[] };
      const page = { ...data, results: data.results ?? [] };
      yield page;
      pageToken = data.nextPageToken || undefined;
    } while (pageToken);
  }

  /**
   * Runs a GAQL query with searchStream and yields rows as they arrive,
   * reading the response as a Web stream. Breaking out of the loop cancels
   * the request.
   */
  async *searchStream<T = GoogleAdsRow>(query: string): AsyncGenerator<T> {
    const res = await this.client.send(
      "POST",
      `customers/${this.customerId}/googleAds:searchStream`,
      { query },
      this.loginCustomerId,
    );
    if (!res.body) throw new Error("searchStream response has no body");
    for await (const chunk of parseJsonArrayStream(res.body)) {
      const batch = chunk as { results?: T[]; error?: unknown };
      if (batch.error) throw toApiError(0, batch);
      for (const row of batch.results ?? []) yield row;
    }
  }

  /** Creates, updates or removes resources with GoogleAdsService.Mutate. */
  async mutate(mutateOperations: Record<string, unknown>[], options: MutateOptions = {}): Promise<GoogleAdsRow> {
    const res = await this.client.send(
      "POST",
      `customers/${this.customerId}/googleAds:mutate`,
      { mutateOperations, ...options },
      this.loginCustomerId,
    );
    return (await res.json()) as GoogleAdsRow;
  }
}
