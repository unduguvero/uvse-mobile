import { redactSensitiveData } from "./redaction";
export interface ApiClientOptions {
  baseUrl: string;
  fetchImpl?: typeof fetch;
  accessTokenProvider?: () => Promise<string | null>;
}
export interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  rawBody?: Blob | ArrayBuffer;
  query?: Record<string, string | number>;
}
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string,
    public requestId: string | null,
    public payload: unknown = null,
  ) {
    super(message);
    this.name = "ApiError";
  }
}
function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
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
    if (!/^\/api\/v1\/[a-zA-Z0-9_\-/]+$/.test(path) || path.includes(".."))
      throw new Error("Only API-owned v1 routes are permitted.");
    const { body, rawBody, query, ...requestOptions } = options;
    if (body !== undefined && rawBody !== undefined)
      throw new Error("A request cannot contain both JSON and image bytes.");
    const headers = new Headers(options.headers);
    headers.set("Accept", "application/json");
    if (body !== undefined) headers.set("Content-Type", "application/json");
    const accessToken = await accessTokenProvider?.();
    if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
    const encodedQuery = new URLSearchParams(
      Object.entries(query ?? {}).map(([key, value]) => [key, String(value)]),
    ).toString();
    const response = await fetchImpl(
      `${baseUrl.replace(/\/$/, "")}${path}${encodedQuery ? `?${encodedQuery}` : ""}`,
      {
        ...requestOptions,
        headers,
        body:
          rawBody ?? (body === undefined ? undefined : JSON.stringify(body)),
        redirect: "error",
      },
    );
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
      );
    }
    return payload as T;
  }
  return {
    request,
    get: <T>(path: string, options?: RequestOptions) =>
      request<T>(path, { ...options, method: "GET" }),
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
    post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
      request<T>(path, { ...options, body, method: "POST" }),
  };
}
