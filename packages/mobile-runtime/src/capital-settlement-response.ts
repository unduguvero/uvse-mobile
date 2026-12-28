import { ApiError } from "@undugu/api";

export function isSuccessfulInvalidResponse(failure: unknown): boolean {
  return failure instanceof ApiError
    && failure.code === "response_invalid"
    && failure.status >= 200
    && failure.status < 300;
}
