import { render, screen } from "@testing-library/react-native";
import { OnboardingBrandBar } from "../../../packages/mobile-runtime/src/onboarding-chrome";

it("renders accessible brand artwork with the Admin account setup label", async () => {
  await render(<OnboardingBrandBar audience="admin" />);

  expect(screen.getByRole("image")).toBeTruthy();
  expect(screen.getByText("ADMIN · ACCOUNT SETUP")).toBeTruthy();
});
