import { fireEvent, render } from "@testing-library/react-native";
import type { FinanceStatementItem } from "@undugu/contracts";
import { ClientActivityControls, FinanceLedgerGroups } from "../../../packages/mobile-runtime/src/client-finance-layout";

const transfer: FinanceStatementItem = {
  entry_id: "entry-activity-001",
  operation: "internal_transfer.settled",
  amount_minor: "12345",
  direction: "credit",
  posted_at: "2026-11-02T07:19:05.123Z",
};

describe("Finance activity layout", () => {
  it("shows day grouped entries and their exact recorded details", async () => {
    const screen = await render(
      <FinanceLedgerGroups items={[transfer]} testID="admin-posted-activity" />,
    );

    expect(screen.getByTestId("admin-posted-activity")).toBeTruthy();
    expect(screen.getByRole("header", { name: "Mon, 2 Nov 2026" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: /Internal transfer, \+ KES 123\.45, Completed/ }));

    expect(screen.getByText("+ KES 123.45")).toBeTruthy();
    expect(screen.getByText("Direction · Money in (credit)")).toBeTruthy();
    expect(screen.getByText("Recorded timestamp")).toBeTruthy();
    expect(screen.getByText(transfer.posted_at)).toBeTruthy();
    expect(screen.getByText(transfer.entry_id)).toBeTruthy();
    expect(screen.getByText("Activity: internal_transfer.settled")).toBeTruthy();
  });

  it("keeps hidden amounts out of the row label and transaction detail", async () => {
    const screen = await render(<FinanceLedgerGroups items={[transfer]} hidden />);

    expect(screen.getByRole("button", {
      name: "Internal transfer, Amount hidden, Completed",
    })).toBeTruthy();
    expect(screen.queryByText("KES 123.45")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Internal transfer, Amount hidden, Completed" }));

    expect(screen.getByText("Amount hidden")).toBeTruthy();
    expect(screen.queryByText("+ KES 123.45")).toBeNull();
    expect(screen.queryByRole("button", { name: /123\.45/ })).toBeNull();
  });

  it("closes selected details when the current result changes", async () => {
    const screen = await render(<FinanceLedgerGroups items={[transfer]} />);
    await fireEvent.press(screen.getByRole("button", { name: /Internal transfer, \+ KES 123\.45, Completed/ }));
    expect(screen.getByText(transfer.entry_id)).toBeTruthy();

    await screen.rerender(
      <FinanceLedgerGroups items={[{ ...transfer, amount_minor: "22345" }]} />,
    );

    expect(screen.queryByText(transfer.entry_id)).toBeNull();
    expect(screen.queryByText("Transaction details")).toBeNull();
  });

  it("can omit request filters and show the explicit search action", async () => {
    const onApply = jest.fn();
    const screen = await render(
      <ClientActivityControls
        filter="all"
        search=""
        onFilter={jest.fn()}
        onSearch={jest.fn()}
        onApply={onApply}
        includeRequests={false}
        showApplyButton
      />,
    );

    expect(screen.getByLabelText("Search transactions")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Requests" })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Apply search" }));
    expect(onApply).toHaveBeenCalledTimes(1);
  });
});
