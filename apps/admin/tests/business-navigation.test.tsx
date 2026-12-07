import { businessNavigation } from "../../../packages/mobile-runtime/test/business-navigation";
import home from "../app/workspace";
import finance from "../app/finance";
import community from "../app/community";
import grow from "../app/grow";
import settings from "../app/settings";
import notifications from "../app/notifications";
import account from "../app/account";
import walletPin from "../app/wallet-pin";
import security from "../app/security";
import kycReview from "../app/kyc-review";
import audit from "../app/audit";
import inviteMember from "../app/invite-member";
import workspaceSwitcher from "../app/workspace-switcher";
import approvals from "../app/approvals";
const mockReplace = jest.fn();
jest.mock("../src/private-kyc-pdf-preview", () => ({
  renderPrivatePdfPage: async (_data: ArrayBuffer, page: number) => `data:image/png;base64,synthetic_page_${page}`,
}));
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
  "admin",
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
    "kyc-review": kycReview,
    audit,
    "invite-member": inviteMember,
    "workspace-switcher": workspaceSwitcher,
    approvals,
  },
  mockReplace,
  (params) => {
    Object.keys(mockRouteParams).forEach((key) => delete mockRouteParams[key]);
    Object.assign(mockRouteParams, params);
  },
);
