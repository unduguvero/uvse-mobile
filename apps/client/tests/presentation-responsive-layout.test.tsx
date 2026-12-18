import { act, fireEvent, render } from "@testing-library/react-native";
import { DeviceEventEmitter, Text, TextInput } from "react-native";
import { MobileBusinessShell } from "../../../packages/mobile-runtime/src/business-shell";
import { ClientActivityRow } from "../../../packages/mobile-runtime/src/client-finance-layout";

let mockWidth = 393;
let mockFontScale = 1;

jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 700, scale: 1, fontScale: mockFontScale }),
}));

const organizationId = "00000000-0000-4000-8000-000000000099";

describe("presentation layouts", () => {
  it.each<[number, number, "column" | "row"]>([
    [320, 1, "column"],
    [360, 1, "column"],
    [393, 1, "row"],
    [393, 1.4, "column"],
  ])("lays out actions at %i logical pixels and %f text scale", async (width, fontScale, direction) => {
    mockWidth = width;
    mockFontScale = fontScale;
    const onNavigate = jest.fn();
    const screen = await render(
      <MobileBusinessShell
        activeTab="finance"
        audience="client"
        onNavigate={onNavigate}
        title="Wallet activity"
        subtitle="Recent deposits, transfers and withdrawals"
        organizationId={organizationId}
        organizationKind="cbo"
        organizationName="Undugu Kawangware Community-Based Organization"
        pageAction={<Text>Finance options</Text>}
      >
        <Text>Final transaction</Text>
      </MobileBusinessShell>,
    );

    expect(screen.getByTestId("business-page-header")).toHaveStyle({ flexDirection: direction });
    expect(screen.getByText("Finance options")).toBeTruthy();
    expect(screen.getByText("Final transaction")).toBeTruthy();
    expect(screen.getByRole("button", {
      name: "Open workspace switcher",
      value: { text: "CBO · Undugu Kawangware Community-Based Organization" },
    })).toBeTruthy();
    expect(screen.getByTestId("business-workspace-name")).toHaveProp("numberOfLines", 1);
    expect(screen.getByTestId("business-workspace-name")).toHaveProp("ellipsizeMode", "tail");
    expect(screen.queryByText(organizationId)).toBeNull();
    await fireEvent.press(screen.getByRole("tab", { name: "Grow" }));
    expect(onNavigate).toHaveBeenCalledWith("grow");
  });

  it("keeps a long transaction description and exact amount reachable on a narrow screen", async () => {
    mockWidth = 320;
    mockFontScale = 1.4;
    const select = jest.fn();
    const screen = await render(
      <ClientActivityRow
        title="Kawangware community organization transfer"
        subtitle="From the original wallet"
        amount="123456789012"
        incoming
        status="Completed"
        onPress={select}
      />,
    );

    expect(screen.getByTestId("client-activity-row-content")).toHaveStyle({ flexDirection: "column" });
    await fireEvent.press(screen.getByRole("button", {
      name: /Kawangware community organization transfer, \+ KES .+\.12, Completed/,
    }));
    expect(select).toHaveBeenCalledTimes(1);
  });

  it("updates the accessible workspace name after a rename and hides identifiers while loading", async () => {
    const shell = (organizationName?: string) => (
      <MobileBusinessShell
        activeTab="home"
        audience="client"
        title="Home"
        subtitle=""
        organizationId={organizationId}
        organizationKind="group"
        organizationName={organizationName}
      >
        <Text>Home content</Text>
      </MobileBusinessShell>
    );
    const screen = await render(shell());
    expect(screen.getByTestId("business-workspace-name")).toHaveTextContent("Organization workspace");
    expect(screen.queryByText(organizationId)).toBeNull();
    await screen.rerender(shell("Cony Day Care Center Kawangware"));
    expect(screen.getByTestId("business-workspace-name")).toHaveTextContent("Cony Day Care Center Kawangware");
    await screen.rerender(shell("Cony Day Care Center Imara"));
    expect(screen.getByRole("button", {
      name: "Open workspace switcher",
      value: { text: "Group · Cony Day Care Center Imara" },
    })).toBeTruthy();
  });

  it("gives the open keyboard the bottom dock's space", async () => {
    mockWidth = 360;
    mockFontScale = 1;
    const screen = await render(
      <MobileBusinessShell activeTab="finance" audience="client" title="Finance" subtitle="">
        <TextInput accessibilityLabel="Search transactions" />
      </MobileBusinessShell>,
    );
    expect(screen.getByRole("tab", { name: "Home" })).toBeTruthy();
    await act(async () => {
      DeviceEventEmitter.emit("keyboardDidShow", {
        endCoordinates: { screenX: 0, screenY: 460, width: 360, height: 240 },
      });
    });
    expect(screen.queryByRole("tab", { name: "Home" })).toBeNull();
    expect(screen.getByLabelText("Search transactions")).toBeTruthy();
    await act(async () => {
      DeviceEventEmitter.emit("keyboardDidHide");
    });
    expect(screen.getByRole("tab", { name: "Home" })).toBeTruthy();
  });
});
