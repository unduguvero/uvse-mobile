import React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import type { MatchingBudgetView } from "../../../packages/contracts/src/generated/openapi";
import { GrowMatchingSponsorBudget } from "../../../packages/mobile-runtime/src/grow-matching-sponsor-budget";

const mockSession = {
  services: {
    matchingSponsor: {
      readBudget: jest.fn(),
      listFunding: jest.fn(),
      openBudget: jest.fn(),
      requestFunding: jest.fn(),
      decideFunding: jest.fn(),
    },
  },
  proveBusinessTotp: jest.fn(),
};

jest.mock("../../../packages/mobile-runtime/src/session", () => ({ useMobileSession: () => mockSession }));

const budget: MatchingBudgetView = {
  budget_id: "00000000-0000-4000-8000-000000000701",
  terms_sha256: "a".repeat(64),
  sponsorship_organization_id: "00000000-0000-4000-8000-000000000702",
  currency: "KES",
  ceiling_minor: "50000",
  funded_minor: "10000",
  reserved_funding_minor: "0",
};

it("gives the sponsor funding amount field an explicit accessible name", async () => {
  const api = mockSession.services.matchingSponsor;
  api.readBudget.mockResolvedValue(budget);
  api.listFunding.mockResolvedValue({ items: [], next_after: null });
  const screen = await render(
    <GrowMatchingSponsorBudget
      programId="00000000-0000-4000-8000-000000000703"
      versionId="00000000-0000-4000-8000-000000000704"
      onChanged={jest.fn()}
    />,
  );

  await fireEvent.press(await screen.findByRole("button", { name: "Request funding from the sponsor wallet" }));
  const amount = screen.getByLabelText("Funding amount in KES");
  expect(amount.props.accessibilityLabel).toBe("Funding amount in KES");
});
