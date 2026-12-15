import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "./client";
import { createReleaseGrowMatchingApi } from "./release-grow-matching";

const programId = "00000000-0000-4000-8000-000000000201";
const otherProgramId = "00000000-0000-4000-8000-000000000202";
const milestoneId = "00000000-0000-4000-8000-000000000203";

function milestone(program = programId) {
  return {
    code: "equipment",
    opens_at: "2026-12-01T00:00:00Z",
    closes_at: "2026-12-31T00:00:00Z",
    cap_bps: 5000,
    maximum_award_minor: 50000,
    milestone_id: milestoneId,
    program_id: program,
    version_id: "00000000-0000-4000-8000-000000000204",
    terms_sha256: "a".repeat(64),
  };
}

describe("Grow matching milestone transport", () => {
  it("reads exact milestone terms for an enrolled Client programme using no-store GET", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      expect(String(input)).toBe(`https://api.example/api/v1/client/grow/programs/${programId}/matching-milestones`);
      expect(init?.method ?? "GET").toBe("GET");
      expect(init?.cache).toBe("no-store");
      return Response.json([milestone()]);
    });
    const api = createReleaseGrowMatchingApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));

    await expect(api.readClientMilestones(programId)).resolves.toEqual([milestone()]);
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("rejects a response containing a milestone from another programme", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json([milestone(otherProgramId)]));
    const api = createReleaseGrowMatchingApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));

    await expect(api.readClientMilestones(programId)).rejects.toMatchObject({ code: "response_invalid" });
  });

  it("rejects malformed scope IDs and unsafe integer award amounts before displaying them", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json([{
      ...milestone(),
      maximum_award_minor: Number.MAX_SAFE_INTEGER + 1,
    }]));
    const api = createReleaseGrowMatchingApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));

    expect(() => api.readClientMilestones("not-a-program-id")).toThrow("Invalid enrolled Grow programme.");
    await expect(api.readClientMilestones(programId)).rejects.toMatchObject({ code: "response_invalid" });
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("forwards the opaque Client claim cursor with no-store and rejects an invalid reference", async () => {
    const cursor = "00000000-0000-4000-8000-000000000207";
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const target = new URL(String(input));
      expect(target.pathname).toBe(`/api/v1/client/grow/programs/${programId}/matching-claims`);
      expect(target.searchParams.get("after")).toBe(cursor);
      expect(target.searchParams.get("limit")).toBe("20");
      expect(init?.method ?? "GET").toBe("GET");
      expect(init?.cache).toBe("no-store");
      return Response.json({ items: [], next_after: null });
    });
    const api = createReleaseGrowMatchingApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));

    expect(() => api.readClientClaims(programId, "unknown-cursor")).toThrow();
    await expect(api.readClientClaims(programId, cursor)).resolves.toEqual({ items: [], next_after: null });
    expect(fetchImpl).toHaveBeenCalledOnce();
  });
});
