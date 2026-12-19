import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "./client";
import { createMgrGovernanceApi } from "./mgr-governance";

const programId = "00000000-0000-4000-8000-000000000031";
const proposalId = "00000000-0000-4000-8000-000000000032";
const digest = "a".repeat(64);

describe("MGR Group governance", () => {
  it("submits one seat approval for the exact next rotation terms", async () => {
    const ballot = { office: "secretary", terms_digest: digest, approve: true } as const;
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      expect(String(input)).toBe(`https://api.example/api/v1/client/grow/merry-go-rounds/${programId}/next-rotation-terms/${proposalId}/approve`);
      expect(new Headers(init?.headers).get("Idempotency-Key")).toBe("synthetic-mgr-ballot-key");
      expect(JSON.parse(String(init?.body))).toEqual(ballot);
      return Response.json({
        proposal_id: proposalId, program_id: programId, rotation_number: 2, amount_minor: "4000",
        recurrence: "weekly", state: "awaiting_approval", terms_digest: digest, approved_offices: ["secretary"],
      });
    });
    const api = createMgrGovernanceApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));
    await expect(api.approveTerms(programId, proposalId, ballot, "synthetic-mgr-ballot-key")).resolves.toMatchObject({
      approved_offices: ["secretary"], state: "awaiting_approval",
    });
  });

  it("queries the exact scope of an Admin discipline queue and rejects a malformed row", async () => {
    const cboId = "00000000-0000-4000-8000-000000000033";
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      expect(String(input)).toBe(`https://api.example/api/v1/admin/finance/cbos/${cboId}/mgr-discipline?limit=20`);
      expect(init?.cache).toBe("no-store");
      return Response.json({ items: [{ program_id: programId }], next_cursor: null });
    });
    const api = createMgrGovernanceApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));
    await expect(api.readDisciplineQueue("admin", cboId)).rejects.toMatchObject({ code: "response_invalid" });
  });
});
