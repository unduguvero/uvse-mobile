import type { MobileAudience } from "@undugu/auth";
const proofPattern = /^[A-Za-z0-9_-]{43}$/;
export function parseInvitationProof(
  input: string,
  audience: MobileAudience,
): string | null {
  const value = input.trim();
  if (proofPattern.test(value)) return value;
  try {
    const url = new URL(value);
    if (
      url.protocol !== `undugu-${audience}:` ||
      url.hostname !== "invitation-code" ||
      (url.pathname !== "" && url.pathname !== "/") ||
      url.search ||
      url.username ||
      url.password
    )
      return null;
    const params = new URLSearchParams(url.hash.slice(1));
    const proofs = params.getAll("proof");
    if (
      proofs.length !== 1 ||
      [...params.keys()].some((key) => key !== "proof")
    )
      return null;
    return proofs[0] && proofPattern.test(proofs[0]) ? proofs[0] : null;
  } catch {
    return null;
  }
}
