import { redactSensitiveData } from "./redaction";
export interface RequestCredential {
  readonly accessToken: string;
  readonly revision: symbol;
  assertCurrent(): void;
}
export interface ApiClientOptions {
  baseUrl: string;
  fetchImpl?: typeof fetch;
  accessTokenProvider?: () => Promise<string | RequestCredential | null>;
}
export interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  rawBody?: Blob | ArrayBuffer;
  query?: Record<string, string | number>;
}
export class ApiError extends Error {
  readonly requestCredentialRevision?: symbol;
  constructor(
    message: string,
    public status: number,
    public code: string,
    public requestId: string | null,
    public payload: unknown = null,
    requestCredentialRevision?: symbol,
  ) {
    super(message);
    this.name = "ApiError";
    if (requestCredentialRevision !== undefined) {
      Object.defineProperty(this, "requestCredentialRevision", {
        value: requestCredentialRevision,
        enumerable: false,
      });
    } else {
      Reflect.deleteProperty(this, "requestCredentialRevision");
    }
  }
}
function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
function validateApiPath(path: string) {
  if (!/^\/api\/v1\/[a-zA-Z0-9_\-/]+$/.test(path) || path.includes(".."))
    throw new Error("Only API-owned v1 routes are permitted.");
}
export function createApiClient({
  baseUrl,
  fetchImpl = fetch,
  accessTokenProvider,
}: ApiClientOptions) {
  async function request<T>(
    path: string,
    options: RequestOptions = {},
  ): Promise<T> {
    validateApiPath(path);
    const { body, rawBody, query, ...requestOptions } = options;
    if (body !== undefined && rawBody !== undefined)
      throw new Error("A request cannot contain both JSON and image bytes.");
    const headers = new Headers(options.headers);
    headers.set("Accept", "application/json");
    if (body !== undefined) headers.set("Content-Type", "application/json");
    const credential = await accessTokenProvider?.();
    const lease =
      typeof credential === "object" && credential !== null ? credential : null;
    const requestCredentialRevision = lease?.revision;
    const accessToken =
      typeof credential === "string" ? credential : lease?.accessToken;
    if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
    const encodedQuery = new URLSearchParams(
      Object.entries(query ?? {}).map(([key, value]) => [key, String(value)]),
    ).toString();
    const url = `${baseUrl.replace(/\/$/, "")}${path}${encodedQuery ? `?${encodedQuery}` : ""}`;
    const init: RequestInit = {
      ...requestOptions,
      headers,
      body: rawBody ?? (body === undefined ? undefined : JSON.stringify(body)),
      redirect: "error",
    };
    lease?.assertCurrent();
    const response = await fetchImpl(url, init);
    const raw = await response.text();
    let payload: unknown = null;
    try {
      payload = raw ? (JSON.parse(raw) as unknown) : null;
    } catch {
      throw new ApiError(
        "Unable to read the server response. Please retry.",
        response.status,
        "response_invalid",
        null,
        null,
        requestCredentialRevision,
      );
    }
    if (!response.ok) {
      const error = record(record(payload).error);
      throw new ApiError(
        typeof error.message === "string"
          ? error.message
          : `Request failed (${response.status}).`,
        response.status,
        typeof error.code === "string" ? error.code : "request_failed",
        typeof error.request_id === "string" ? error.request_id : null,
        redactSensitiveData(payload),
        requestCredentialRevision,
      );
    }
    return payload as T;
  }
  async function requestBinary(
    path: string,
    options: Omit<RequestOptions, "body" | "rawBody"> = {},
  ): Promise<{ data: ArrayBuffer; mediaType: "image/jpeg" | "image/png" }> {
    validateApiPath(path);
    const { query, ...requestOptions } = options;
    const headers = new Headers(options.headers);
    headers.set("Accept", "image/jpeg, image/png");
    const credential = await accessTokenProvider?.();
    const lease =
      typeof credential === "object" && credential !== null ? credential : null;
    const requestCredentialRevision = lease?.revision;
    const accessToken =
      typeof credential === "string" ? credential : lease?.accessToken;
    if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
    const encodedQuery = new URLSearchParams(
      Object.entries(query ?? {}).map(([key, value]) => [key, String(value)]),
    ).toString();
    const url = `${baseUrl.replace(/\/$/, "")}${path}${encodedQuery ? `?${encodedQuery}` : ""}`;
    lease?.assertCurrent();
    const response = await fetchImpl(url, {
      ...requestOptions,
      method: "GET",
      headers,
      cache: "no-store",
      redirect: "error",
    });
    if (!response.ok) {
      const raw = await response.text();
      let payload: unknown = null;
      try {
        payload = raw ? (JSON.parse(raw) as unknown) : null;
      } catch {
        throw new ApiError(
          "Unable to read the server response. Please retry.",
          response.status,
          "response_invalid",
          null,
          null,
          requestCredentialRevision,
        );
      }
      const error = record(record(payload).error);
      throw new ApiError(
        typeof error.message === "string"
          ? error.message
          : `Request failed (${response.status}).`,
        response.status,
        typeof error.code === "string" ? error.code : "request_failed",
        typeof error.request_id === "string" ? error.request_id : null,
        redactSensitiveData(payload),
        requestCredentialRevision,
      );
    }
    lease?.assertCurrent();
    const mediaType = response.headers.get("Content-Type")?.split(";")[0]?.trim();
    if (mediaType !== "image/jpeg" && mediaType !== "image/png")
      throw new ApiError(
        "The private document response is invalid.",
        response.status,
        "private_document_invalid",
        null,
        null,
        requestCredentialRevision,
      );
    return { data: await response.arrayBuffer(), mediaType };
  }
  return {
    request,
    get: <T>(path: string, options?: RequestOptions) =>
      request<T>(path, { ...options, method: "GET" }),
    getBinary: requestBinary,
    put: <T>(path: string, body: unknown, options?: RequestOptions) =>
      request<T>(path, { ...options, body, method: "PUT" }),
    putBinary: <T>(
      path: string,
      body: Blob | ArrayBuffer,
      options?: RequestOptions,
    ) => {
      const headers = new Headers(options?.headers);
      if (!(body instanceof ArrayBuffer))
        headers.set("Content-Type", body.type);
      if (
        !["image/png", "image/jpeg"].includes(headers.get("Content-Type") ?? "")
      )
        throw new Error("A private image content type is required.");
      return request<T>(path, {
        ...options,
        headers,
        rawBody: body,
        method: "PUT",
      });
    },
    postBinary: <T>(
      path: string,
      body: Blob | ArrayBuffer,
      options?: RequestOptions,
    ) => {
      const headers = new Headers(options?.headers);
      if (!(body instanceof ArrayBuffer)) headers.set("Content-Type", body.type);
      if (!["image/png", "image/jpeg"].includes(headers.get("Content-Type") ?? ""))
        throw new Error("A private image content type is required.");
      return request<T>(path, {
        ...options,
        headers,
        rawBody: body,
        method: "POST",
      });
    },
    post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
      request<T>(path, { ...options, body, method: "POST" }),
  };
}
