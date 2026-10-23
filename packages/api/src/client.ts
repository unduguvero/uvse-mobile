import type { TokenManager } from "@undugu/auth";
import { redactSensitiveData } from "./redaction";

export interface ApiClientOptions {
  baseUrl: string;
  fetchImpl?: typeof fetch;
  headersProvider?: () => Promise<HeadersInit>;
  tokenManager?: TokenManager;
}

export interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
}

export interface ApiResponseMeta<T> {
  payload: T;
  status: number;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public payload: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function joinUrl(baseUrl: string, path: string): string {
  const normalizedBase = baseUrl.replace(/\/$/, "");
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${normalizedBase}${normalizedPath}`;
}

function isFormDataBody(body: unknown): body is FormData {
  if (typeof FormData !== "undefined" && body instanceof FormData) {
    return true;
  }

  return Object.prototype.toString.call(body) === "[object FormData]";
}

function serializeRequestBody(
  body: unknown,
  isMultipartBody: boolean,
): BodyInit | undefined {
  if (body === undefined) {
    return undefined;
  }

  if (isMultipartBody) {
    return body as BodyInit;
  }

  return JSON.stringify(body);
}

async function getErrorMessage(response: Response, payload: unknown): Promise<string> {
  if (payload && typeof payload === "object") {
    if ("detail" in payload && typeof payload.detail === "string") {
      return payload.detail;
    }

    if ("error" in payload && typeof payload.error === "string") {
      return payload.error;
    }

    if ("message" in payload && typeof payload.message === "string") {
      return payload.message;
    }
  }

  return response.statusText || `Request failed with status ${response.status}`;
}

async function parseJson(response: Response): Promise<unknown> {
  const text = await response.text();

  if (!text) {
    return null;
  }

  return JSON.parse(text);
}

export function createApiClient({
  baseUrl,
  fetchImpl = fetch,
  headersProvider,
  tokenManager,
}: ApiClientOptions) {
  async function requestWithMeta<T>(
    path: string,
    options: RequestOptions = {},
  ): Promise<ApiResponseMeta<T>> {
    const normalizedHeaders = new Headers(await headersProvider?.());
    new Headers(options.headers).forEach((value, key) => {
      normalizedHeaders.set(key, value);
    });
    const headers: Record<string, string> = {};

    normalizedHeaders.forEach((value, key) => {
      headers[key] = value;
    });

    const isMultipartBody = isFormDataBody(options.body);

    if (options.body !== undefined && !isMultipartBody && !normalizedHeaders.has("Content-Type")) {
      headers["Content-Type"] = "application/json";
    }

    const accessToken = await tokenManager?.getValidAccessToken();

    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }

    const response = await fetchImpl(joinUrl(baseUrl, path), {
      ...options,
      body: serializeRequestBody(options.body, isMultipartBody),
      headers,
    });
    const payload = await parseJson(response);

    if (!response.ok) {
      const redactedPayload = redactSensitiveData(payload);

      throw new ApiError(
        await getErrorMessage(response, redactedPayload),
        response.status,
        redactedPayload,
      );
    }

    return {
      payload: payload as T,
      status: response.status,
    };
  }

  async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const response = await requestWithMeta<T>(path, options);
    return response.payload;
  }

  return {
    delete: <T>(path: string, options?: RequestOptions) =>
      request<T>(path, { ...options, method: "DELETE" }),
    get: <T>(path: string, options?: RequestOptions) =>
      request<T>(path, { ...options, method: "GET" }),
    patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
      request<T>(path, { ...options, body, method: "PATCH" }),
    post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
      request<T>(path, { ...options, body, method: "POST" }),
    put: <T>(path: string, body?: unknown, options?: RequestOptions) =>
      request<T>(path, { ...options, body, method: "PUT" }),
    request,
    requestWithMeta,
  };
}
