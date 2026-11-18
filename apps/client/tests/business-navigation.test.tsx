import { businessNavigation } from "../../../packages/mobile-runtime/test/business-navigation";
import home from "../app/member";
import finance from "../app/finance";
import community from "../app/community";
import grow from "../app/grow";
import settings from "../app/settings";
import notifications from "../app/notifications";
import account from "../app/account";
import walletPin from "../app/wallet-pin";
import security from "../app/security";
import workspaceSwitcher from "../app/workspace-switcher";
const mockReplace = jest.fn();
const mockRouteParams: Record<string, string> = {};
jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: mockReplace }),
  useLocalSearchParams: () => mockRouteParams,
}));
jest.mock("expo-crypto", () => ({
  randomUUID: jest.fn(() => "10000000-0000-4000-8000-000000000001"),
}));
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  deleteItemAsync: jest.fn(async () => undefined),
  setItemAsync: jest.fn(async () => undefined),
}));
businessNavigation(
  "client",
  {
    home,
    finance,
    community,
    grow,
    settings,
    notifications,
    account,
    "wallet-pin": walletPin,
    security,
    "workspace-switcher": workspaceSwitcher,
  },
  mockReplace,
  (params) => {
    Object.keys(mockRouteParams).forEach((key) => delete mockRouteParams[key]);
    Object.assign(mockRouteParams, params);
  },
);
