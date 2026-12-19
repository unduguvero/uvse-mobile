import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { MobileAppearanceProvider } from "../../../packages/mobile-runtime/src/appearance";
import { MobileSupportScreen } from "../../../packages/mobile-runtime/src/support-screen";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

jest.mock("expo-crypto", () => ({
  randomUUID: jest.fn()
    .mockReturnValueOnce("10000000-0000-4000-8000-000000000099")
    .mockReturnValue("10000000-0000-4000-8000-000000000098"),
}));

const mockSession = { current: undefined as unknown };
jest.mock("../../../packages/mobile-runtime/src/session", () => ({
  useMobileSession: () => mockSession.current,
}));

const caseId = "00000000-0000-4000-8000-000000000021";
const detail = {
  case_id: caseId,
  subject: "Synthetic login question",
  state: "open" as const,
  version: 1,
  created_at: "2026-12-15T08:00:00Z",
  updated_at: "2026-12-15T08:00:00Z",
  messages: [{
    message_id: "00000000-0000-4000-8000-000000000022",
    sender: "member" as const,
    body: "Synthetic issue description",
    created_at: "2026-12-15T08:00:00Z",
  }],
  messages_next_cursor: null as string | null,
};

function sessionFor(audience: "client" | "admin", support: Record<string, jest.Mock>) {
  const session = {
    session_id: "00000000-0000-4000-8000-000000000030",
    user_id: "00000000-0000-4000-8000-000000000031",
    audience,
    purpose: "business",
    expires_at: "2099-01-01T00:00:00Z",
    role: audience === "admin" ? "platform_admin" : "member",
    organization_id: null,
    organization_name: null,
    membership_id: null,
    assignment_id: null,
    platform_grant_id: audience === "admin" ? "00000000-0000-4000-8000-000000000032" : null,
    capabilities: audience === "admin" ? ["support.case.read", "support.case.reply", "support.case.status"] : [],
  };
  mockSession.current = {
    audience,
    state: { kind: "business", audience, session },
    services: { support },
    proveBusinessTotp: jest.fn(async () => ({ verified: true })),
  };
  return mockSession.current as {
    proveBusinessTotp: jest.Mock;
    services: { support: Record<string, jest.Mock> };
  };
}

describe("in-app support", () => {
  it("lets a Client open a case and continue the thread with revisioned retries", async () => {
    const returned = { ...detail, messages: [...detail.messages] };
    const support = {
      listCases: jest.fn(async () => ({ items: [], next_cursor: null })),
      readCase: jest.fn(async () => returned),
      createClientCase: jest.fn(async (body: { subject: string; body: string }) => ({
        ...returned,
        subject: body.subject,
        messages: [{ ...detail.messages[0], body: body.body }],
      })),
      reply: jest.fn(async (_audience: string, _id: string, body: { body: string; expected_version: number }) => ({
        ...returned,
        version: body.expected_version + 1,
        messages: [...returned.messages, {
          message_id: "00000000-0000-4000-8000-000000000023",
          sender: "member" as const,
          body: body.body,
          created_at: "2026-12-15T08:05:00Z",
        }],
      })),
      changeAdminCaseState: jest.fn(),
    };
    sessionFor("client", support);
    const view = await render(<MobileAppearanceProvider><MobileSupportScreen audience="client" /></MobileAppearanceProvider>);

    await waitFor(() => expect(support.listCases).toHaveBeenCalledWith("client", { limit: 25 }));
    await fireEvent.press(view.getByText("Open a support case"));
    await fireEvent.changeText(view.getByLabelText("Subject"), "Synthetic login question");
    await fireEvent.changeText(view.getByLabelText("Message"), "Synthetic issue description");
    await fireEvent.press(view.getByText("Send to support"));

    await waitFor(() => expect(support.createClientCase).toHaveBeenCalledWith(
      { subject: "Synthetic login question", body: "Synthetic issue description" },
      "10000000-0000-4000-8000-000000000099",
    ));
    expect(view.getByText("Synthetic issue description")).toBeTruthy();
    await fireEvent.changeText(view.getByLabelText("Reply to support"), "Synthetic follow-up");
    await fireEvent.press(view.getByText("Send reply"));
    await waitFor(() => expect(support.reply).toHaveBeenCalledWith(
      "client",
      caseId,
      { body: "Synthetic follow-up", expected_version: 1 },
      "10000000-0000-4000-8000-000000000098",
    ));
    expect(view.getByText("Synthetic follow-up")).toBeTruthy();
  });

  it("requires fresh TOTP before an Admin can load or read scoped case content", async () => {
    const support = {
      listCases: jest.fn(async () => ({
        items: [{ case_id: caseId, state: "open", version: 1, created_at: detail.created_at, updated_at: detail.updated_at }],
        next_cursor: null,
      })),
      readCase: jest.fn(async () => detail),
      createClientCase: jest.fn(),
      reply: jest.fn(async (_audience: string, _id: string, body: { body: string; expected_version: number }) => ({
        ...detail,
        version: body.expected_version + 1,
        messages: [...detail.messages, {
          message_id: "00000000-0000-4000-8000-000000000023",
          sender: "support" as const,
          body: body.body,
          created_at: "2026-12-15T08:05:00Z",
        }],
      })),
      changeAdminCaseState: jest.fn(async (_id: string, body: { state: "closed"; expected_version: number }) => ({
        ...detail,
        state: body.state,
        version: body.expected_version + 1,
      })),
    };
    const session = sessionFor("admin", support);
    const view = await render(<MobileAppearanceProvider><MobileSupportScreen audience="admin" /></MobileAppearanceProvider>);

    expect(view.getByText("Verify your authenticator")).toBeTruthy();
    expect(support.listCases).not.toHaveBeenCalled();
    await fireEvent.changeText(view.getByLabelText("Authenticator code"), "123456");
    await fireEvent.press(view.getByText("Verify and open support queue"));
    await waitFor(() => expect(session.proveBusinessTotp).toHaveBeenCalledWith("123456"));
    await waitFor(() => expect(support.listCases).toHaveBeenCalledWith("admin", { state: "open", limit: 25 }));
    await fireEvent.press(view.getByText(/Case updated/));
    await waitFor(() => expect(support.readCase).toHaveBeenCalledWith("admin", caseId, { messagesLimit: 50 }));
    expect(view.getByText("Synthetic issue description")).toBeTruthy();
    await fireEvent.changeText(view.getByLabelText("Reply to member"), "Synthetic staff response");
    await fireEvent.press(view.getByText("Send reply"));
    await waitFor(() => expect(support.reply).toHaveBeenCalledWith(
      "admin",
      caseId,
      { body: "Synthetic staff response", expected_version: 1 },
      expect.any(String),
    ));
    await fireEvent.press(view.getByText("Close case"));
    await waitFor(() => expect(support.changeAdminCaseState).toHaveBeenCalledWith(
      caseId,
      { state: "closed", expected_version: 2 },
      expect.any(String),
    ));
    expect(view.getByText(/Closed case/)).toBeTruthy();
  });
});
