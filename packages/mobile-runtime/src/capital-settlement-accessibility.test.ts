import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const sourceDirectory = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(sourceDirectory, "capital-settlement.tsx"), "utf8");

describe("Client share redemption accessibility", () => {
  it("binds the unit and Wallet PIN inputs to accessible labels", () => {
    expect(source).toContain('<TextField label="Whole shares to redeem" aria-label="Whole shares to redeem"');
    expect(source).toContain('<PasswordField label="Wallet PIN" aria-label="Wallet PIN"');
    expect(source).toContain('<TOTPInput label="Authenticator code"');
  });
});
