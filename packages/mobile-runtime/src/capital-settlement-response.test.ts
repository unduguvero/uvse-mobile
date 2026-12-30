import { ApiError } from "@undugu/api";
import { describe, expect, it } from "vitest";
import { isSuccessfulInvalidResponse } from "./capital-settlement-response";

describe("share redemption response recovery", () => {
  it.each([200, 201])("treats a malformed successful HTTP %i response as uncertain", (status) => {
    expect(isSuccessfulInvalidResponse(new ApiError(
      "The server response did not match the expected format.",
      status,
      "response_invalid",
      null,
    ))).toBe(true);
  });

  it("keeps a definitive client error outside the uncertain response path", () => {
    expect(isSuccessfulInvalidResponse(new ApiError("Quote rejected.", 409, "quote_expired", null))).toBe(false);
    expect(isSuccessfulInvalidResponse(new ApiError("Server error.", 503, "request_failed", null))).toBe(false);
    expect(isSuccessfulInvalidResponse(new Error("Connection failed."))).toBe(false);
  });
});
