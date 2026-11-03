import { onboardingRouteGuards } from "../../../packages/mobile-runtime/test/onboarding-route-guards";
import { OnboardingRoute } from "../src/onboarding-route";
const mockReplace = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: mockReplace }),
}));
jest.mock("expo-crypto", () => ({
  randomUUID: jest.fn(() => "10000000-0000-4000-8000-000000000001"),
}));
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  deleteItemAsync: jest.fn(async () => undefined),
  setItemAsync: jest.fn(async () => undefined),
}));
onboardingRouteGuards("client", OnboardingRoute, mockReplace);
