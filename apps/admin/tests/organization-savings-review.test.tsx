import { fireEvent, render } from "@testing-library/react-native";
import { AppState } from "react-native";
import { ApiError } from "../../../packages/api/src/client";
import { AdminOrganizationSavings } from "../../../packages/mobile-runtime/src/release-organization-savings";

const mockSession = {
  audience: "admin",
  state: { kind: "business", session: {
    session_id: "savings-review", role: "cbo_admin",
    organization_id: "00000000-0000-4000-8000-000000000101",
    organization_name: "Synthetic CBO",
  } },
  proveBusinessTotp: jest.fn(),
  services: { organizationSavings: {
    readAdminStatement: jest.fn(),
    listAdminWalletFunding: jest.fn(),
  } },
};
jest.mock("../../../packages/mobile-runtime/src/session", () => ({
  useMobileSession: () => mockSession,
}));

it("lets a scoped reviewer renew expired proof and reload the same queue", async () => {
  Object.defineProperty(AppState, "currentState", { configurable: true, value: "active" });
  jest.spyOn(AppState, "addEventListener").mockReturnValue({ remove: jest.fn() });
  const { listAdminWalletFunding, readAdminStatement } = mockSession.services.organizationSavings;
  readAdminStatement.mockResolvedValue({ state: "active", items: [], posted_minor: "0", purpose: "cbo_savings" });
  listAdminWalletFunding.mockRejectedValueOnce(new ApiError("Expired proof", 403, "mfa_recent_proof_required", null))
    .mockResolvedValueOnce({ items: [], next_after: null });
  mockSession.proveBusinessTotp.mockResolvedValueOnce({ verified: false }).mockResolvedValueOnce({ verified: true });
  const screen = await render(<AdminOrganizationSavings format={String} />);
  await fireEvent.press(screen.getByRole("button", { name: "View organization savings" }));
  await screen.findByText("Verify to open the review queue");
  await fireEvent.changeText(screen.getByLabelText("Authenticator code for review queue"), "123456");
  await fireEvent.press(screen.getByRole("button", { name: "Verify and reload requests" }));
  await screen.findByText("Authenticator verification could not be completed.");
  expect(listAdminWalletFunding).toHaveBeenCalledTimes(1);
  await fireEvent.changeText(screen.getByLabelText("Authenticator code for review queue"), "654321");
  await fireEvent.press(screen.getByRole("button", { name: "Verify and reload requests" }));
  await screen.findByText("No requests");
  await fireEvent.press(screen.getByRole("button", { name: "Wallet funding" }));
  expect(screen.getByText("No requests")).toBeTruthy();
  expect(listAdminWalletFunding).toHaveBeenCalledTimes(2);
  expect(listAdminWalletFunding).toHaveBeenLastCalledWith(
    mockSession.state.session.organization_id, "funding", undefined,
  );
});
