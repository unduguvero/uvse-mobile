import { describe, expect, it } from "vitest";
import { parseInvitationProof } from "./invitation";
const proof = "Abc-def_" + "x".repeat(35);
describe("invitation proof input", () => {
  it("preserves case and base64url characters", () => {
    expect(parseInvitationProof(`  ${proof}  `, "client")).toBe(proof);
  });
  it("reads a fragment only from the audience custom scheme", () => {
    expect(
      parseInvitationProof(
        `undugu-client://invitation-code#proof=${proof}`,
        "client",
      ),
    ).toBe(proof);
    expect(
      parseInvitationProof(
        `undugu-admin://invitation-code#proof=${proof}`,
        "client",
      ),
    ).toBeNull();
    expect(
      parseInvitationProof(
        `undugu-client://invitation-code?proof=${proof}`,
        "client",
      ),
    ).toBeNull();
  });
  it("rejects old compact codes and arbitrary URLs", () => {
    expect(parseInvitationProof("ABCD-EFGH-IJKL", "client")).toBeNull();
    expect(
      parseInvitationProof(
        `https://untrusted.example/#proof=${proof}`,
        "client",
      ),
    ).toBeNull();
  });
  it.each(["client", "admin"] as const)(
    "accepts the actual %s invitation worker URL",
    (audience) => {
      expect(
        parseInvitationProof(
          `undugu-${audience}://invitation-code#proof=${proof}`,
          audience,
        ),
      ).toBe(proof);
    },
  );

  it("rejects alternate route URLs rather than retaining a compatibility link", () => {
    expect(
      parseInvitationProof(`undugu-client://join#proof=${proof}`, "client"),
    ).toBeNull();
  });
});
