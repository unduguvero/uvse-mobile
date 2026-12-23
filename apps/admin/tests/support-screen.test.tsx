import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { AppState, type AppStateStatus } from "react-native";
import { ApiError } from "../../../packages/api/src/client";
import type { SupportCaseDetail, SupportCasePage, SupportCaseSummary } from "../../../packages/api/src/support";
import { MobileSupportScreen } from "../../../packages/mobile-runtime/src/support-screen";

const mockListCases = jest.fn();
const mockReadCase = jest.fn();
const mockCreateClientCase = jest.fn();
const mockReply = jest.fn();
const mockChangeAdminCaseState = jest.fn();
const mockProveBusinessTotp = jest.fn();
const mockSession = {
  audience: "admin",
  state: {
    kind: "business",
    audience: "admin",
    session: {
      audience: "admin",
      session_id: "00000000-0000-4000-8000-000000000001",
      user_id: "00000000-0000-4000-8000-000000000002",
      role: "platform_admin",
      organization_id: null,
      membership_id: null,
      assignment_id: "00000000-0000-4000-8000-000000000003",
      platform_grant_id: "00000000-0000-4000-8000-000000000004",
      capabilities: ["support.case.read", "support.case.reply", "support.case.status"],
    },
  },
  services: {
    support: {
      listCases: mockListCases,
      readCase: mockReadCase,
      createClientCase: mockCreateClientCase,
      reply: mockReply,
      changeAdminCaseState: mockChangeAdminCaseState,
    },
  },
  proveBusinessTotp: mockProveBusinessTotp,
};

jest.mock("../../../packages/mobile-runtime/src/session", () => ({
  useMobileSession: () => mockSession,
}));

const caseId = (value: number) => `00000000-0000-4000-8000-${String(value).padStart(12, "0")}`;

function summary(value: number, date: string): SupportCaseSummary {
  return {
    case_id: caseId(value),
    subject: `Case ${String(value).padStart(4, "0")}`,
    state: "open",
    version: 1,
    created_at: date,
    updated_at: date,
  };
}

function detail(item: SupportCaseSummary): SupportCaseDetail {
  return {
    ...item,
    subject: `Case ${item.case_id.slice(-4)}`,
    messages: [{
      message_id: caseId(Number(item.case_id.slice(-1)) + 100),
      sender: "member",
      body: "Synthetic support request",
      created_at: item.created_at,
    }],
    messages_next_cursor: null,
  };
}

const page = (items: SupportCaseSummary[], next_cursor: string | null = null): SupportCasePage => ({ items, next_cursor });

let appStateListener: ((state: AppStateStatus) => void) | undefined;

beforeEach(() => {
  jest.clearAllMocks();
  appStateListener = undefined;
  mockSession.state = {
    kind: "business",
    audience: "admin",
    session: {
      audience: "admin",
      session_id: caseId(1),
      user_id: caseId(2),
      role: "platform_admin",
      organization_id: null,
      membership_id: null,
      assignment_id: caseId(3),
      platform_grant_id: caseId(4),
      capabilities: ["support.case.read", "support.case.reply", "support.case.status"],
    },
  };
  mockProveBusinessTotp.mockResolvedValue({ verified: true });
  mockReadCase.mockImplementation(async (_audience: string, id: string) => {
    const item = summary(Number(id.slice(-12)), "2026-12-22T12:00:00Z");
    return detail(item);
  });
  mockListCases.mockResolvedValue(page([summary(10, "2026-12-22T12:00:00Z")]));
  jest.spyOn(AppState, "addEventListener").mockImplementation((event, listener) => {
    if (event === "change") appStateListener = listener as (state: AppStateStatus) => void;
    return { remove: jest.fn() };
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

async function verifyAndLoad() {
  const screen = await render(<MobileSupportScreen audience="admin" />);
  expect(mockListCases).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
  await fireEvent.press(screen.getByRole("button", { name: "Verify and open support queue" }));
  await screen.findByRole("button", { name: /Support case updated/ });
  expect(mockListCases).toHaveBeenCalledTimes(1);
  return screen;
}

it("refreshes the first page so a newly opened case becomes reachable from a populated queue", async () => {
  const existing = summary(10, "2026-12-22T12:00:00Z");
  const newlyOpened = summary(11, "2026-12-23T08:00:00Z");
  const older = summary(12, "2026-12-20T08:00:00Z");
  mockListCases
    .mockResolvedValueOnce(page([existing], "initial-page-cursor"))
    .mockResolvedValueOnce(page([newlyOpened, existing], "refreshed-page-cursor"))
    .mockResolvedValueOnce(page([older]));
  mockReadCase.mockResolvedValue(detail(newlyOpened));

  const screen = await verifyAndLoad();
  await fireEvent.press(screen.getByRole("button", { name: "Refresh support queue" }));
  await waitFor(() => expect(mockListCases).toHaveBeenCalledTimes(2));
  expect(mockListCases).toHaveBeenLastCalledWith("admin", { state: "open", limit: 25 });
  await fireEvent.press(screen.getByRole("button", { name: "Load more cases" }));
  await waitFor(() => expect(mockListCases).toHaveBeenCalledTimes(3));
  expect(mockListCases).toHaveBeenLastCalledWith("admin", {
    cursor: "refreshed-page-cursor",
    state: "open",
    limit: 25,
  });
  const caseRows = screen.getAllByRole("button", { name: /Support case updated/ });
  await fireEvent.press(caseRows[0]!);
  await waitFor(() => expect(mockReadCase).toHaveBeenCalledWith("admin", newlyOpened.case_id, { messagesLimit: 50 }));
  expect(await screen.findByText("Case 0011")).toBeTruthy();
});

it("requires fresh proof after foreground and reloads the queue after reauthentication", async () => {
  const screen = await verifyAndLoad();
  expect(appStateListener).toBeDefined();

  await act(async () => {
    appStateListener?.("background");
    appStateListener?.("active");
  });

  expect(await screen.findByText("Verify your authenticator")).toBeTruthy();
  expect(mockListCases).toHaveBeenCalledTimes(1);

  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
  await fireEvent.press(screen.getByRole("button", { name: "Verify and open support queue" }));
  await waitFor(() => expect(mockListCases).toHaveBeenCalledTimes(2));
  expect(mockListCases).toHaveBeenLastCalledWith("admin", { state: "open", limit: 25 });
});

it("rejects a stale authenticator callback after background and allows a current foreground proof", async () => {
  const screen = await render(<MobileSupportScreen audience="admin" />);
  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
  const staleVerifyButton = screen.getByRole("button", { name: "Verify and open support queue" });

  await act(async () => {
    appStateListener?.("background");
    appStateListener?.("active");
  });
  await screen.findByText("Verify your authenticator");
  await fireEvent.press(staleVerifyButton);
  expect(mockProveBusinessTotp).not.toHaveBeenCalled();
  expect(mockListCases).not.toHaveBeenCalled();

  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
  await fireEvent.press(screen.getByRole("button", { name: "Verify and open support queue" }));
  await waitFor(() => expect(mockProveBusinessTotp).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(mockListCases).toHaveBeenCalledTimes(1));
});

it("does not invalidate a pending refresh when the already selected queue tab is pressed", async () => {
  let rejectRefresh!: (reason: ApiError) => void;
  mockListCases
    .mockResolvedValueOnce(page([summary(10, "2026-12-22T12:00:00Z")]))
    .mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectRefresh = reject; }));

  const screen = await verifyAndLoad();
  await fireEvent.press(screen.getByRole("button", { name: "Refresh support queue" }));
  await waitFor(() => expect(mockListCases).toHaveBeenCalledTimes(2));
  await fireEvent.press(screen.getByRole("tab", { name: "Open" }));

  await act(async () => {
    rejectRefresh(new ApiError("Access denied", 403, "access_denied", null));
  });
  expect(await screen.findByText("Verify your authenticator")).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Support case updated/ })).toBeNull();
});

it("does not let opening a row discard a refresh access denial", async () => {
  let rejectRefresh!: (reason: ApiError) => void;
  mockListCases
    .mockResolvedValueOnce(page([summary(10, "2026-12-22T12:00:00Z")]))
    .mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectRefresh = reject; }));
  const screen = await verifyAndLoad();
  await fireEvent.press(screen.getByRole("button", { name: "Refresh support queue" }));
  await waitFor(() => expect(mockListCases).toHaveBeenCalledTimes(2));
  await fireEvent.press(screen.getAllByRole("button", { name: /Support case updated/ })[0]!);
  expect(mockReadCase).not.toHaveBeenCalled();

  await act(async () => {
    rejectRefresh(new ApiError("Access denied", 403, "access_denied", null));
  });
  expect(await screen.findByText("Verify your authenticator")).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Support case updated/ })).toBeNull();
});

it("does not reuse queue, detail or reply callbacks after background and fresh proof", async () => {
  const screen = await verifyAndLoad();
  const refreshButton = screen.getByRole("button", { name: "Refresh support queue" });
  const row = screen.getAllByRole("button", { name: /Support case updated/ })[0]!;
  await fireEvent.press(row);
  await screen.findByText("Case 0010");
  await fireEvent.changeText(screen.getByLabelText("Reply to member"), "Synthetic reply");
  const replyButton = screen.getByRole("button", { name: "Send reply" });

  await act(async () => {
    appStateListener?.("background");
    appStateListener?.("active");
  });
  await screen.findByText("Verify your authenticator");
  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
  await fireEvent.press(screen.getByRole("button", { name: "Verify and open support queue" }));
  await waitFor(() => expect(mockListCases).toHaveBeenCalledTimes(2));

  await fireEvent.press(refreshButton);
  await fireEvent.press(row);
  await fireEvent.press(replyButton);
  expect(mockListCases).toHaveBeenCalledTimes(2);
  expect(mockReadCase).toHaveBeenCalledTimes(1);
  expect(mockReply).not.toHaveBeenCalled();
  expect(screen.queryByText("Case 0010")).toBeNull();
});

it("drops a detail response that completes after background and fresh proof", async () => {
  let resolveDetail!: (value: SupportCaseDetail) => void;
  mockReadCase.mockImplementationOnce(() => new Promise((resolve) => { resolveDetail = resolve; }));
  const screen = await verifyAndLoad();
  const row = screen.getAllByRole("button", { name: /Support case updated/ })[0]!;
  await fireEvent.press(row);
  await screen.findByText("Loading support case");

  await act(async () => {
    appStateListener?.("background");
    appStateListener?.("active");
  });
  await screen.findByText("Verify your authenticator");
  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
  await fireEvent.press(screen.getByRole("button", { name: "Verify and open support queue" }));
  await waitFor(() => expect(mockListCases).toHaveBeenCalledTimes(2));

  await act(async () => {
    resolveDetail(detail(summary(10, "2026-12-22T12:00:00Z")));
  });
  expect(screen.queryByText("Case 0010")).toBeNull();
  expect(screen.getByRole("button", { name: /Support case updated/ })).toBeTruthy();
});

it("does not let reply or close supersede an in-flight older-message read", async () => {
  let resolveOlder!: (value: SupportCaseDetail) => void;
  const firstDetail = { ...detail(summary(10, "2026-12-22T12:00:00Z")), messages_next_cursor: "older-cursor" };
  mockReadCase
    .mockResolvedValueOnce(firstDetail)
    .mockImplementationOnce(() => new Promise((resolve) => { resolveOlder = resolve; }));
  const screen = await verifyAndLoad();
  await fireEvent.press(screen.getAllByRole("button", { name: /Support case updated/ })[0]!);
  await screen.findByText("Case 0010");
  await fireEvent.changeText(screen.getByLabelText("Reply to member"), "Synthetic reply");
  const replyButton = screen.getByRole("button", { name: "Send reply" });
  const closeButton = screen.getByRole("button", { name: "Close case" });
  await fireEvent.press(screen.getByRole("button", { name: "Load earlier messages" }));
  await waitFor(() => expect(mockReadCase).toHaveBeenCalledTimes(2));

  await fireEvent.press(replyButton);
  await fireEvent.press(closeButton);
  expect(mockReply).not.toHaveBeenCalled();
  expect(mockChangeAdminCaseState).not.toHaveBeenCalled();
  await act(async () => {
    resolveOlder({ ...firstDetail, messages: [], messages_next_cursor: null });
  });
  await waitFor(() => expect(screen.queryByRole("button", { name: "Load earlier messages" })).toBeNull());
});

it("shows recovery steps when the API rejects a stale Support case version", async () => {
  const first = detail(summary(10, "2026-12-22T12:00:00Z"));
  mockReadCase.mockResolvedValueOnce(first).mockResolvedValueOnce({
    ...first,
    version: 2,
    messages: [...first.messages, {
      message_id: caseId(121),
      sender: "support",
      body: "A reply from another session",
      created_at: first.updated_at,
    }],
  });
  mockReply.mockRejectedValueOnce(new ApiError("Conflict", 409, "support_case_version_conflict", null));

  const screen = await verifyAndLoad();
  await fireEvent.press(screen.getByRole("button", { name: /Support case updated/ }));
  await screen.findByText("Case 0010");
  await fireEvent.changeText(screen.getByLabelText("Reply to member"), "Synthetic reply");
  await fireEvent.press(screen.getByRole("button", { name: "Send reply" }));
  expect(await screen.findByText(
    "This case changed in another session. Go back to the support queue and reopen it before trying again.",
  )).toBeTruthy();
  expect(screen.getByText("Case 0010")).toBeTruthy();

  await fireEvent.press(screen.getByRole("button", { name: "Back to support queue" }));
  await fireEvent.press(await screen.findByRole("button", { name: /Support case updated/ }));
  expect(await screen.findByText("A reply from another session")).toBeTruthy();
  expect(mockReply).toHaveBeenCalledTimes(1);
});

it("removes a closed case from the open queue immediately", async () => {
  const first = summary(10, "2026-12-23T08:00:00Z");
  const closed = { ...detail(first), state: "closed" as const, version: 2 };
  mockListCases.mockResolvedValueOnce(page([first])).mockResolvedValueOnce(page([closed]));
  mockReadCase.mockResolvedValueOnce(detail(first));
  mockChangeAdminCaseState.mockResolvedValueOnce(closed);

  const screen = await verifyAndLoad();
  await fireEvent.press(screen.getAllByRole("button", { name: /Support case updated/ })[0]!);
  await screen.findByText("Case 0010");
  await fireEvent.press(screen.getByRole("button", { name: "Close case" }));
  await screen.findByText(/Closed case/);
  await fireEvent.press(screen.getByRole("button", { name: "Back to support queue" }));

  expect(screen.getByText("No open support cases")).toBeTruthy();
  expect(mockListCases).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByText("Closed"));
  expect(await screen.findByText(/Closed · updated/)).toBeTruthy();
});

it("keeps the detail view open until a deferred reply denial is handled", async () => {
  let rejectReply!: (reason: ApiError) => void;
  mockReply.mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectReply = reject; }));
  const screen = await verifyAndLoad();
  await fireEvent.press(screen.getAllByRole("button", { name: /Support case updated/ })[0]!);
  await screen.findByText("Case 0010");
  await fireEvent.changeText(screen.getByLabelText("Reply to member"), "Synthetic reply");
  await fireEvent.press(screen.getByRole("button", { name: "Send reply" }));
  await waitFor(() => expect(mockReply).toHaveBeenCalledTimes(1));

  const back = screen.getByRole("button", { name: "Back to support queue" });
  expect(back.props.accessibilityState.disabled).toBe(true);
  await fireEvent.press(back);
  expect(screen.getByText("Case 0010")).toBeTruthy();
  await act(async () => {
    rejectReply(new ApiError("Access denied", 403, "access_denied", null));
  });
  expect(await screen.findByText("Verify your authenticator")).toBeTruthy();
  expect(screen.queryByText("Case 0010")).toBeNull();
});

it("keeps the detail view open until an earlier-message denial is handled", async () => {
  let rejectOlder!: (reason: ApiError) => void;
  const firstDetail = { ...detail(summary(10, "2026-12-22T12:00:00Z")), messages_next_cursor: "older-cursor" };
  mockReadCase
    .mockResolvedValueOnce(firstDetail)
    .mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectOlder = reject; }));
  const screen = await verifyAndLoad();
  await fireEvent.press(screen.getAllByRole("button", { name: /Support case updated/ })[0]!);
  await screen.findByText("Case 0010");
  await fireEvent.press(screen.getByRole("button", { name: "Load earlier messages" }));
  await waitFor(() => expect(mockReadCase).toHaveBeenCalledTimes(2));

  const back = screen.getByRole("button", { name: "Back to support queue" });
  expect(back.props.accessibilityState.disabled).toBe(true);
  await fireEvent.press(back);
  expect(screen.getByText("Case 0010")).toBeTruthy();
  await act(async () => {
    rejectOlder(new ApiError("Access denied", 403, "access_denied", null));
  });
  expect(await screen.findByText("Verify your authenticator")).toBeTruthy();
  expect(screen.queryByText("Case 0010")).toBeNull();
});

it("rejects a captured reply callback after navigating away and reopening the same case", async () => {
  const screen = await verifyAndLoad();
  const firstRow = screen.getAllByRole("button", { name: /Support case updated/ })[0]!;
  await fireEvent.press(firstRow);
  await screen.findByText("Case 0010");
  await fireEvent.changeText(screen.getByLabelText("Reply to member"), "Old detail reply");
  const staleReplyButton = screen.getByRole("button", { name: "Send reply" });

  await fireEvent.press(screen.getByRole("button", { name: "Back to support queue" }));
  await fireEvent.press(screen.getAllByRole("button", { name: /Support case updated/ })[0]!);
  await screen.findByText("Case 0010");
  await fireEvent.press(staleReplyButton);

  expect(mockReadCase).toHaveBeenCalledTimes(2);
  expect(mockReply).not.toHaveBeenCalled();
  expect(screen.getByText("Case 0010")).toBeTruthy();
});

it("ignores a stale refresh handler while a detail read is active", async () => {
  let resolveDetail!: (value: SupportCaseDetail) => void;
  mockReadCase.mockImplementationOnce(() => new Promise((resolve) => { resolveDetail = resolve; }));
  const screen = await verifyAndLoad();
  const refreshButton = screen.getByRole("button", { name: "Refresh support queue" });
  await fireEvent.press(screen.getAllByRole("button", { name: /Support case updated/ })[0]!);
  await screen.findByText("Loading support case");

  await fireEvent.press(refreshButton);
  expect(mockListCases).toHaveBeenCalledTimes(1);
  await act(async () => {
    resolveDetail(detail(summary(10, "2026-12-22T12:00:00Z")));
  });
  expect(await screen.findByText("Case 0010")).toBeTruthy();
  expect(screen.queryByText("Loading support case")).toBeNull();
});

it("discards a pending refresh after the Admin session is revoked or changes scope", async () => {
  const existing = summary(10, "2026-12-22T12:00:00Z");
  const otherScope = summary(99, "2026-12-23T09:00:00Z");
  let resolveRefresh!: (value: SupportCasePage) => void;
  mockListCases
    .mockResolvedValueOnce(page([existing]))
    .mockImplementationOnce(() => new Promise((resolve) => { resolveRefresh = resolve; }));

  const screen = await verifyAndLoad();
  await fireEvent.press(screen.getByRole("button", { name: "Refresh support queue" }));
  await waitFor(() => expect(mockListCases).toHaveBeenCalledTimes(2));

  mockSession.state = {
    ...mockSession.state,
    session: {
      ...mockSession.state.session,
      session_id: caseId(20),
    },
  };
  await screen.rerender(<MobileSupportScreen audience="admin" />);
  expect(await screen.findByText("Verify your authenticator")).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Support case updated/ })).toBeNull();

  mockSession.state = {
    ...mockSession.state,
    session: {
      ...mockSession.state.session,
      capabilities: ["support.case.reply", "support.case.status"],
    },
  };
  await screen.rerender(<MobileSupportScreen audience="admin" />);
  expect(await screen.findByText("Support queue unavailable")).toBeTruthy();
  resolveRefresh(page([otherScope]));

  await waitFor(() => expect(screen.queryByText(/Case updated/)).toBeNull());
  expect(screen.queryByRole("button", { name: /Support case updated/ })).toBeNull();
});

it("reloads the Client queue after background clears its private state", async () => {
  const screen = await render(<MobileSupportScreen audience="client" />);
  expect(await screen.findByRole("button", { name: "Case 0010" })).toBeTruthy();
  expect(mockListCases).toHaveBeenCalledTimes(1);

  await act(async () => {
    appStateListener?.("background");
    appStateListener?.("active");
  });

  await waitFor(() => expect(mockListCases).toHaveBeenCalledTimes(2));
  expect(await screen.findByRole("button", { name: "Case 0010" })).toBeTruthy();
});

it("reloads the Client queue for a replacement business session scope", async () => {
  const first = summary(10, "2026-12-22T12:00:00Z");
  const replacement = summary(20, "2026-12-23T09:00:00Z");
  mockListCases
    .mockResolvedValueOnce(page([first]))
    .mockResolvedValueOnce(page([replacement]));

  const screen = await render(<MobileSupportScreen audience="client" />);
  expect(await screen.findByRole("button", { name: "Case 0010" })).toBeTruthy();
  expect(mockListCases).toHaveBeenCalledTimes(1);

  mockSession.state = {
    ...mockSession.state,
    session: {
      ...mockSession.state.session,
      session_id: caseId(20),
    },
  };
  await screen.rerender(<MobileSupportScreen audience="client" />);

  expect(await screen.findByRole("button", { name: "Case 0020" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Case 0010" })).toBeNull();
  expect(mockListCases).toHaveBeenCalledTimes(2);
});

it("preserves a pending initial Client list when opening and cancelling case creation", async () => {
  let resolveInitial!: (value: SupportCasePage) => void;
  mockListCases.mockImplementationOnce(() => new Promise((resolve) => { resolveInitial = resolve; }));

  const screen = await render(<MobileSupportScreen audience="client" />);
  await waitFor(() => expect(mockListCases).toHaveBeenCalledTimes(1));
  await fireEvent.press(screen.getByRole("button", { name: "Open a support case" }));
  expect(screen.getByText("Open a support case")).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Back to support queue" }));
  expect(mockListCases).toHaveBeenCalledTimes(1);

  await act(async () => {
    resolveInitial(page([summary(30, "2026-12-23T09:00:00Z")]));
  });
  expect(await screen.findByRole("button", { name: "Case 0030" })).toBeTruthy();
  expect(screen.queryByLabelText("Subject")).toBeNull();
});

it("does not refetch an already loaded empty Client queue when creation is cancelled", async () => {
  mockListCases.mockResolvedValueOnce(page([]));
  const screen = await render(<MobileSupportScreen audience="client" />);
  expect(await screen.findByText("No support cases yet")).toBeTruthy();

  await fireEvent.press(screen.getByRole("button", { name: "Open a support case" }));
  await fireEvent.press(screen.getByRole("button", { name: "Back to support queue" }));

  expect(mockListCases).toHaveBeenCalledTimes(1);
  expect(await screen.findByText("No support cases yet")).toBeTruthy();
});

it("reloads the Client queue after creating a case supersedes its initial page", async () => {
  let resolveInitial!: (value: SupportCasePage) => void;
  const created = { ...summary(31, "2026-12-23T10:00:00Z"), subject: "New support case" };
  mockListCases
    .mockImplementationOnce(() => new Promise((resolve) => { resolveInitial = resolve; }))
    .mockResolvedValueOnce(page([created, summary(32, "2026-12-22T10:00:00Z")]));
  mockCreateClientCase.mockResolvedValueOnce({ ...detail(created), subject: "New support case" });

  const screen = await render(<MobileSupportScreen audience="client" />);
  await waitFor(() => expect(mockListCases).toHaveBeenCalledTimes(1));
  await fireEvent.press(screen.getByRole("button", { name: "Open a support case" }));
  await fireEvent.changeText(screen.getByLabelText("Subject"), "New support case");
  await fireEvent.changeText(screen.getByLabelText("Message"), "Synthetic issue details");
  await fireEvent.press(screen.getByRole("button", { name: "Send to support" }));
  expect(await screen.findByText("New support case")).toBeTruthy();

  await fireEvent.press(screen.getByRole("button", { name: "Back to support queue" }));
  await waitFor(() => expect(mockListCases).toHaveBeenCalledTimes(2));
  expect(await screen.findByRole("button", { name: "Case 0032" })).toBeTruthy();
  await act(async () => {
    resolveInitial(page([summary(99, "2026-12-21T10:00:00Z")]));
  });
  expect(screen.queryByRole("button", { name: "Case 0099" })).toBeNull();
});
