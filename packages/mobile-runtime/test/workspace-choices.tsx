import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { Button } from "@uvse/nativekit/components/buttons";
import type { GestureResponderEvent } from "react-native";
import { createMemorySessionStorage } from "@undugu/auth";
import { businessPair } from "@undugu/auth";
import type { BusinessSessionResponse, WorkspaceView } from "@undugu/contracts";
import {
  MobileBusinessHome,
  MobileSessionProvider,
  createMobileServices,
  useMobileSession,
} from "../src";

jest.mock("expo-crypto", () => {
  let sequence = 0;
  return {
    randomUUID: jest.fn(
      () => `10000000-0000-4000-8000-${String(++sequence).padStart(12, "0")}`,
    ),
  };
});
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  deleteItemAsync: jest.fn(async () => undefined),
  setItemAsync: jest.fn(async () => undefined),
}));

const foundation = {
  id: "00000000-0000-4000-8000-000000000011",
  kind: "foundation",
  name: "Foundation",
  parent_id: null,
  state: "active",
  version: 1,
  contact_name: null,
  contact_email: null,
  contact_phone: null,
  contact_public: false,
} as const;
const branch = {
  id: "00000000-0000-4000-8000-000000000012",
  kind: "branch",
  name: "Branch",
  parent_id: foundation.id,
  state: "active",
  version: 1,
  contact_name: null,
  contact_email: null,
  contact_phone: null,
  contact_public: false,
} as const;
const cbo = {
  id: "00000000-0000-4000-8000-000000000013",
  kind: "cbo",
  name: "Kawangware Community CBO",
  parent_id: branch.id,
  state: "active",
  version: 1,
  contact_name: null,
  contact_email: null,
  contact_phone: null,
  contact_public: false,
} as const;
const group = {
  id: "00000000-0000-4000-8000-000000000014",
  kind: "group",
  name: "Group",
  parent_id: cbo.id,
  state: "active",
  version: 1,
  contact_name: null,
  contact_email: null,
  contact_phone: null,
  contact_public: false,
} as const;

function BusinessHome() {
  const session = useMobileSession();
  return session.state.kind === "business" ? <MobileBusinessHome /> : null;
}

export function workspaceChoices(audience: "admin" | "client") {
  describe(`${audience} workspace creation choices`, () => {
    async function mount(
      role: string,
      organizations: WorkspaceView["organizations"],
      capabilities = ["organizations.read", "organizations.create"],
      loseResponse = false,
    ) {
      const selected =
        role === "platform_admin"
          ? null
          : role === "foundation_admin"
            ? foundation
            : role === "branch_admin"
              ? branch
              : cbo;
      const business: BusinessSessionResponse = {
        access_token: "B".repeat(43),
        token_type: "Bearer",
        refresh_token: `uvr1_${"R".repeat(43)}`,
        refresh_expires_at: "2099-01-02T00:00:00Z",
        refresh_absolute_expires_at: "2099-02-01T00:00:00Z",
        family_id: "00000000-0000-4000-8000-000000000007",
        session_id: "00000000-0000-4000-8000-000000000001",
        user_id: "00000000-0000-4000-8000-000000000002",
        audience,
        purpose: "business",
        expires_at: "2099-01-01T00:00:00Z",
        role,
        organization_id: selected?.id ?? null,
        organization_name: selected?.name ?? null,
        membership_id:
          audience === "client" ? "00000000-0000-4000-8000-000000000003" : null,
        assignment_id:
          audience === "admin" && role !== "platform_admin"
            ? "00000000-0000-4000-8000-000000000004"
            : null,
        platform_grant_id:
          role === "platform_admin"
            ? "00000000-0000-4000-8000-000000000005"
            : null,
        capabilities,
        receipt_id: "00000000-0000-4000-8000-000000000006",
      };
      const businessView = {
        session_id: business.session_id,
        user_id: business.user_id,
        audience: business.audience,
        purpose: business.purpose,
        expires_at: business.expires_at,
        role: business.role,
        organization_id: business.organization_id,
        organization_name: business.organization_name,
        membership_id: business.membership_id,
        assignment_id: business.assignment_id,
        platform_grant_id: business.platform_grant_id,
        capabilities: business.capabilities,
      };
      const workspace: WorkspaceView = {
        session: businessView,
        organizations,
        profile: null,
        kyc: {
          status: "skipped",
          revision: 1,
          documents: [],
          organization_id: business.organization_id,
        },
      };
      const requests: { body: unknown; key: string | null }[] = [];
      let workspaceReads = 0;
      const fetchImpl: typeof fetch = async (input, init) => {
        const path = new URL(String(input)).pathname;
        expect(new Headers(init?.headers).get("Authorization")).toBe(
          `Bearer ${business.access_token}`,
        );
        if (path === "/api/v1/auth/session") return Response.json(businessView);
        if (
          path ===
          (audience === "admin"
            ? "/api/v1/admin/workspace"
            : "/api/v1/client/home")
        ) {
          workspaceReads++;
          return Response.json(workspace);
        }
        if (path === "/api/v1/admin/organizations") {
          const body = JSON.parse(String(init?.body));
          requests.push({
            body,
            key: new Headers(init?.headers).get("Idempotency-Key"),
          });
          if (loseResponse && requests.length === 1)
            throw new TypeError("Lost response");
          return Response.json(
            {
              id: "00000000-0000-4000-8000-000000000099",
              state: "active",
              version: 1,
              contact_name: null,
              contact_email: null,
              contact_phone: null,
              contact_public: false,
              ...body,
            },
            { status: 201 },
          );
        }
        throw new Error(`Unexpected request: ${path}`);
      };
      const services = createMobileServices(audience, {
        baseUrl: "https://api.example",
        fetchImpl,
        storage: createMemorySessionStorage(
          businessPair(
            business,
            { audience, user_id: business.user_id },
            Date.now(),
          ),
        ),
      });
      const screen = await render(
        <MobileSessionProvider audience={audience} services={services}>
          <BusinessHome />
        </MobileSessionProvider>,
      );
      await waitFor(() => expect(workspaceReads).toBe(1));
      const matchingOrganization = organizations.find((organization) => organization.id === business.organization_id);
      const workspaceTypeLabels = {
        foundation: "Foundation",
        branch: "Branch",
        cbo: "CBO",
        group: "Group",
      } as const;
      const workspaceLabel = business.organization_id
        ? `${matchingOrganization ? `${workspaceTypeLabels[matchingOrganization.kind]} · ` : ""}${business.organization_name ?? "Organization workspace"}`
        : "Platform workspace";
      await waitFor(() => {
        const workspace = screen.getByRole("button", { name: "Open workspace switcher" });
        expect(workspace).toHaveProp("accessibilityValue", { text: workspaceLabel });
        if (business.organization_id) {
          expect(workspace.props.accessibilityValue.text).not.toContain(business.organization_id);
        }
      });
      async function reload(
        next: WorkspaceView["organizations"],
        nextCapabilities = capabilities,
      ) {
        if (screen.queryByRole("button", { name: "Close bottom sheet" })) {
          await fireEvent.press(
            screen.getByRole("button", { name: "Close bottom sheet" }),
          );
        }
        workspace.organizations = next;
        workspace.session = { ...businessView, capabilities: nextCapabilities };
        const previous = workspaceReads;
        await fireEvent.press(
          screen.getByRole("button", { name: "Reload workspace" }),
        );
        await waitFor(() => expect(workspaceReads).toBe(previous + 1));
      }
      return { screen, requests, reload };
    }

    if (audience === "client") {
      it("keeps creation unavailable to members even if a response includes the capability", async () => {
        const { screen, requests } = await mount("member", [cbo, group]);
        expect(screen.queryByLabelText("Organization name")).toBeNull();
        expect(
          screen.queryByRole("button", { name: "Create organization" }),
        ).toBeNull();
        expect(requests).toEqual([]);
      });
      return;
    }

    async function openCreateForm(screen: Awaited<ReturnType<typeof mount>>["screen"]) {
      await fireEvent.press(
        screen.getByRole("button", { name: "Open organization creation" }),
      );
      expect(screen.getByText(/Step 1 of [23]/)).toBeTruthy();
    }

    async function goToParentSelection(
      screen: Awaited<ReturnType<typeof mount>>["screen"],
      name = "New group",
    ) {
      await fireEvent.press(screen.getByRole("radio", { name: "group" }));
      await fireEvent.press(screen.getByRole("button", { name: "Next" }));
      await fireEvent.changeText(screen.getByLabelText("Organization name"), name);
      await fireEvent.press(screen.getByRole("button", { name: "Next" }));
    }

    it.each([
      {
        role: "cbo_admin",
        organizations: [cbo, group],
        choices: ["group"],
        initial: "group",
      },
      {
        role: "branch_admin",
        organizations: [branch, cbo],
        choices: ["cbo", "group"],
        initial: "cbo",
      },
      {
        role: "foundation_admin",
        organizations: [foundation, branch, cbo],
        choices: ["branch", "cbo", "group"],
        initial: "branch",
      },
      {
        role: "platform_admin",
        organizations: [],
        choices: ["foundation"],
        initial: "foundation",
      },
      {
        role: "platform_admin",
        organizations: [foundation, branch, cbo],
        choices: ["foundation", "branch", "cbo", "group"],
        initial: "foundation",
      },
    ])(
      "offers only kinds with visible valid parents for $role with $choices",
      async ({ role, organizations, choices, initial }) => {
        const { screen } = await mount(role, organizations);
        await openCreateForm(screen);
        for (const kind of ["foundation", "branch", "cbo", "group"]) {
          const choice = screen.queryByRole("radio", { name: kind });
          if (choices.includes(kind)) expect(choice).toBeTruthy();
          else expect(choice).toBeNull();
        }
        expect(
          screen.getByRole("radio", { name: initial, selected: true }),
        ).toBeTruthy();
      },
    );

    it("hides creation without the current workspace capability", async () => {
      const { screen, requests } = await mount(
        "cbo_admin",
        [cbo, group],
        ["organizations.read"],
      );
      expect(screen.queryByLabelText("Organization name")).toBeNull();
      expect(
        screen.queryByRole("button", { name: "Create organization" }),
      ).toBeNull();
      expect(requests).toEqual([]);
    });

    it("shows an explicit empty action state when the session has no shortcuts", async () => {
      const { screen } = await mount("branch_admin", [branch], []);
      expect(screen.getByText("No quick actions for this scope")).toBeTruthy();
      expect(screen.queryByRole("button", { name: /Invite staff/ })).toBeNull();
      expect(screen.queryByRole("button", { name: /KYC review/ })).toBeNull();
    });

    it("shows a bounded notice when no visible parent supports creation", async () => {
      const { screen, requests } = await mount("cbo_admin", [group]);
      expect(
        screen.getByText(/No organization types are available/),
      ).toBeTruthy();
      expect(screen.queryByLabelText("Organization name")).toBeNull();
      expect(
        screen.queryByRole("button", { name: "Create organization" }),
      ).toBeNull();
      expect(requests).toEqual([]);
    });

    it("creates beneath the explicitly selected visible descendant parent", async () => {
      const { screen, requests } = await mount("branch_admin", [branch, cbo]);
      await openCreateForm(screen);
      expect(
        screen.getByRole("radio", { name: "cbo", selected: true }),
      ).toBeTruthy();
      await goToParentSelection(screen, " New group ");
      await fireEvent.press(
        screen.getByRole("radio", { name: cbo.name }),
      );
      await fireEvent.press(
        screen.getByRole("button", { name: "Create organization" }),
      );
      await waitFor(() => expect(requests).toHaveLength(1));
      expect(requests[0]?.body).toEqual({
        kind: "group",
        name: "New group",
        parent_id: cbo.id,
      });
      expect(requests[0]?.key?.length).toBeGreaterThanOrEqual(16);
    });

    it.each([true, false])(
      "prevents a stale parent from submitting after reload (kind remains available: %s)",
      async (keepKind) => {
        const { screen, requests, reload } = await mount("branch_admin", [
          branch,
          cbo,
        ]);
        await openCreateForm(screen);
        await goToParentSelection(screen);
        await fireEvent.press(
          screen.getByRole("radio", { name: cbo.name }),
        );
        expect(
          screen.getByRole("button", { name: "Create organization" }),
        ).toBeEnabled();
        const replacement = {
          ...cbo,
          id: "00000000-0000-4000-8000-000000000088",
          name: "Other CBO",
        };
        await reload(keepKind ? [branch, replacement] : [branch]);
        await openCreateForm(screen);
        if (keepKind) {
          await goToParentSelection(screen);
          expect(
            screen.queryByRole("radio", {
              name: cbo.name,
              selected: true,
            }),
          ).toBeNull();
          expect(screen.getByRole("radio", { name: "Other CBO" })).toBeTruthy();
          expect(
            screen.getByRole("button", { name: "Create organization" }),
          ).toBeDisabled();
        } else {
          expect(screen.getByRole("radio", { name: "cbo", selected: true })).toBeTruthy();
          expect(
            screen.queryByRole("radio", { name: "group" }),
          ).toBeNull();
        }
        expect(requests).toEqual([]);
      },
    );

    it.each(["parent", "capability"])(
      "rejects a retained enabled submit handler after its %s disappears",
      async (removed) => {
        const { screen, requests, reload } = await mount("branch_admin", [
          branch,
          cbo,
        ]);
        await openCreateForm(screen);
        await goToParentSelection(screen);
        await fireEvent.press(
          screen.getByRole("radio", { name: cbo.name }),
        );
        const submit = jest
          .mocked(Button)
          .mock.calls.slice()
          .reverse()
          .find(([props]) => props.children === "Create organization")![0].onPress;
        if (!submit) throw new Error("organization_submit_handler_missing");
        await reload(
          removed === "parent" ? [branch] : [branch, cbo],
          removed === "capability" ? ["organizations.read"] : undefined,
        );
        await act(async () => {
          submit({} as GestureResponderEvent);
        });
        expect(requests).toEqual([]);
      },
    );

    it("retains the organization intent key when retrying after a lost response", async () => {
      const { screen, requests } = await mount(
        "cbo_admin",
        [cbo, group],
        undefined,
        true,
      );
      await openCreateForm(screen);
      await fireEvent.press(screen.getByRole("button", { name: "Next" }));
      await fireEvent.changeText(screen.getByLabelText("Organization name"), "New group");
      await fireEvent.press(screen.getByRole("button", { name: "Next" }));
      await fireEvent.press(
        screen.getByRole("radio", { name: cbo.name }),
      );
      await fireEvent.press(
        screen.getByRole("button", { name: "Create organization" }),
      );
      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: "Create organization" }),
        ).toBeEnabled(),
      );
      await fireEvent.press(
        screen.getByRole("button", { name: "Create organization" }),
      );
      await waitFor(() => expect(requests).toHaveLength(2));
      expect(requests[0]).toEqual(requests[1]);
      expect(requests[0]?.body).toEqual({
        kind: "group",
        name: "New group",
        parent_id: cbo.id,
      });
      expect(requests[0]?.key?.length).toBeGreaterThanOrEqual(16);
    });
  });
}
