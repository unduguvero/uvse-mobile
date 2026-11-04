import { ApiError } from "@undugu/api";
import type { OrganizationKind, WorkspaceView } from "@undugu/contracts";
import { useEffect, useRef, useState } from "react";
import { AppState, View } from "react-native";
import {
  MobileBrand,
  MobileButton,
  MobileField,
  MobileHeading,
  MobileLoading,
  MobileNotice,
  MobileScreen,
} from "@undugu/ui-kit";
import { createMobileIdempotencyKey } from "./idempotency";
import { MobileKycSetup } from "./kyc-setup";
import { useMobileSession } from "./session";

function WalletPinSecurity() {
  const session = useMobileSession();
  const [code, setCode] = useState("");
  const [oldPin, setOldPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [password, setPassword] = useState("");
  const [reset, setReset] = useState(false);
  const [proved, setProved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const mounted = useRef(false);
  const generation = useRef(0);
  function erase() {
    setCode("");
    setOldPin("");
    setNewPin("");
    setConfirmation("");
    setPassword("");
    setProved(false);
  }
  useEffect(() => {
    mounted.current = true;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        generation.current++;
        erase();
        setBusy(false);
      }
    });
    return () => {
      mounted.current = false;
      generation.current++;
      subscription.remove();
    };
  }, []);
  async function run(command: () => Promise<unknown>, success: string) {
    const ticket = ++generation.current;
    setBusy(true);
    setMessage(null);
    try {
      const result = await command();
      if (result && mounted.current && generation.current === ticket)
        setMessage(success);
    } catch (error) {
      if (mounted.current && generation.current === ticket)
        setMessage(
          error instanceof ApiError
            ? error.message
            : "Unable to update security. Please retry.",
        );
    } finally {
      if (mounted.current && generation.current === ticket) {
        erase();
        setBusy(false);
      }
    }
  }
  return (
    <View style={{ gap: 16 }}>
      <MobileHeading
        title="Wallet PIN security"
        subtitle="A new authenticator check is required for every PIN change or reset."
      />
      {!proved ? (
        <>
          <MobileField
            label="Authenticator code for PIN security"
            value={code}
            onChangeText={(value) =>
              setCode(value.replace(/[^0-9]/g, "").slice(0, 6))
            }
            keyboardType="number-pad"
            maxLength={6}
            autoComplete="off"
            editable={!busy}
          />
          <MobileButton
            label="Verify authenticator for PIN security"
            disabled={busy || !/^\d{6}$/.test(code)}
            loading={busy}
            onPress={() => {
              const ticket = ++generation.current;
              setBusy(true);
              setMessage(null);
              void session
                .proveBusinessTotp(code)
                .then((result) => {
                  if (
                    result &&
                    mounted.current &&
                    generation.current === ticket
                  )
                    setProved(true);
                })
                .catch((error) => {
                  if (mounted.current && generation.current === ticket)
                    setMessage(
                      error instanceof ApiError
                        ? error.message
                        : "Unable to verify authenticator.",
                    );
                })
                .finally(() => {
                  if (mounted.current && generation.current === ticket) {
                    setCode("");
                    setBusy(false);
                  }
                });
            }}
          />
        </>
      ) : (
        <>
          <MobileButton
            label={reset ? "Use current PIN instead" : "Forgot current PIN"}
            disabled={busy}
            variant="secondary"
            onPress={() => {
              setReset(!reset);
              setOldPin("");
              setPassword("");
            }}
          />
          {reset ? (
            <MobileField
              label="Account password for PIN reset"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              editable={!busy}
            />
          ) : (
            <MobileField
              label="Current Wallet PIN"
              value={oldPin}
              onChangeText={(value) =>
                setOldPin(value.replace(/[^0-9]/g, "").slice(0, 6))
              }
              keyboardType="number-pad"
              maxLength={6}
              secureTextEntry
              editable={!busy}
            />
          )}
          <MobileField
            label="New Wallet PIN"
            value={newPin}
            onChangeText={(value) =>
              setNewPin(value.replace(/[^0-9]/g, "").slice(0, 6))
            }
            keyboardType="number-pad"
            maxLength={6}
            secureTextEntry
            editable={!busy}
          />
          <MobileField
            label="Confirm new Wallet PIN"
            value={confirmation}
            onChangeText={(value) =>
              setConfirmation(value.replace(/[^0-9]/g, "").slice(0, 6))
            }
            keyboardType="number-pad"
            maxLength={6}
            secureTextEntry
            editable={!busy}
          />
          <MobileButton
            label={reset ? "Reset Wallet PIN" : "Change Wallet PIN"}
            disabled={
              busy ||
              !/^\d{6}$/.test(newPin) ||
              newPin !== confirmation ||
              (reset ? !password : !/^\d{6}$/.test(oldPin))
            }
            loading={busy}
            onPress={() => {
              void run(
                () =>
                  reset
                    ? session.resetWalletPin({
                        password,
                        new_pin: newPin,
                        confirmation,
                      })
                    : session.changeWalletPin({
                        old_pin: oldPin,
                        new_pin: newPin,
                        confirmation,
                      }),
                "Wallet PIN updated. Other sessions were invalidated.",
              );
            }}
          />
        </>
      )}
      {message ? <MobileNotice message={message} /> : null}
    </View>
  );
}

export function MobileBusinessHome() {
  const session = useMobileSession();
  const [workspace, setWorkspace] = useState<WorkspaceView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showKyc, setShowKyc] = useState(false);
  const [showSecurity, setShowSecurity] = useState(false);
  const [kind, setKind] = useState<OrganizationKind>("foundation");
  const [name, setName] = useState("");
  const [parent, setParent] = useState<string | null>(null);
  const mounted = useRef(false);
  const operation = useRef(0);
  const creationIntent = useRef<{ payload: string; key: string } | null>(null);
  const currentWorkspace = useRef<WorkspaceView | null>(null);
  const user =
    session.state.kind === "business"
      ? session.state.session?.user_id
      : undefined;
  async function load() {
    const ticket = ++operation.current;
    setError(null);
    try {
      const result = await session.readWorkspace();
      if (result && mounted.current && operation.current === ticket) {
        if (!workspace) {
          const initialKind: Record<string, OrganizationKind> = {
            platform_admin: "foundation",
            foundation_admin: "branch",
            branch_admin: "cbo",
            cbo_admin: "group",
          };
          setKind(initialKind[result.session.role] ?? "group");
          setParent(result.session.organization_id);
        }
        currentWorkspace.current = result;
        setWorkspace(result);
      }
    } catch (failure) {
      if (mounted.current && operation.current === ticket)
        setError(
          failure instanceof ApiError
            ? failure.message
            : "Unable to load the workspace. Please retry.",
        );
    }
  }
  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
      currentWorkspace.current = null;
      operation.current++;
    };
  }, [user, session.services]);
  const parentKind: Record<OrganizationKind, OrganizationKind | null> = {
    foundation: null,
    branch: "foundation",
    cbo: "branch",
    group: "cbo",
  };
  const canCreate =
    session.audience === "admin" &&
    workspace?.session.capabilities.includes("organizations.create");
  const availableKinds = (
    ["foundation", "branch", "cbo", "group"] as const
  ).filter(
    (value) =>
      canCreate &&
      (value === "foundation"
        ? workspace?.session.role === "platform_admin"
        : workspace?.organizations.some(
            (org) => org.kind === parentKind[value],
          )),
  );
  const validSelection =
    availableKinds.includes(kind) &&
    (kind === "foundation" ||
      workspace?.organizations.some(
        (org) => org.id === parent && org.kind === parentKind[kind],
      ));
  async function create() {
    if (
      !mounted.current ||
      !workspace ||
      currentWorkspace.current !== workspace ||
      busy ||
      !name.trim() ||
      !validSelection
    )
      return;
    const payload = {
      kind,
      name: name.trim(),
      parent_id: kind === "foundation" ? null : parent,
    };
    const serialized = JSON.stringify(payload);
    if (creationIntent.current?.payload !== serialized)
      creationIntent.current = {
        payload: serialized,
        key: createMobileIdempotencyKey(),
      };
    setBusy(true);
    setError(null);
    const ticket = operation.current;
    try {
      const result = await session.createOrganization(
        payload,
        creationIntent.current.key,
      );
      if (!result || !mounted.current || operation.current !== ticket) return;
      creationIntent.current = null;
      setName("");
      setParent(result.id);
      const next: Partial<Record<OrganizationKind, OrganizationKind>> = {
        foundation: "branch",
        branch: "cbo",
        cbo: "group",
      };
      if (next[kind]) setKind(next[kind]!);
      await load();
    } catch (failure) {
      if (mounted.current && operation.current === ticket)
        setError(
          failure instanceof ApiError
            ? failure.message
            : "Unable to create organization. Retry with the same details.",
        );
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  if (session.state.kind !== "business")
    return <MobileLoading label="Checking authorized session" />;
  return (
    <MobileScreen>
      <MobileBrand audience={session.audience} />
      <MobileHeading
        title={
          session.audience === "client" ? "Member home" : "Admin workspace"
        }
        subtitle="Your current account and authorized organization scope."
      />
      {workspace ? (
        <>
          <MobileNotice
            message={[
              workspace.profile?.first_name,
              workspace.profile?.middle_name,
              workspace.profile?.last_name,
            ]
              .filter(Boolean)
              .join(" ")}
          />
          <MobileNotice
            message={`${workspace.session.role.replaceAll("_", " ")} · ${workspace.session.organization_name ?? "Platform administration"}`}
          />
          <MobileNotice
            message={`Identity documents: ${workspace.kyc.status.replaceAll("_", " ")} (optional)`}
          />
          {workspace.organizations.map((org) => (
            <MobileNotice key={org.id} message={`${org.name} · ${org.kind}`} />
          ))}
          <MobileButton
            label={
              showKyc ? "Hide identity documents" : "Manage identity documents"
            }
            variant="secondary"
            onPress={() => setShowKyc(!showKyc)}
          />
          {showKyc ? <MobileKycSetup key={user} /> : null}
          <MobileButton
            label={showSecurity ? "Hide PIN security" : "Wallet PIN security"}
            variant="secondary"
            onPress={() => setShowSecurity(!showSecurity)}
          />
          {showSecurity ? <WalletPinSecurity key={user} /> : null}
          {canCreate ? (
            availableKinds.length ? (
              <View style={{ gap: 12 }}>
                <MobileHeading
                  title="Create organization"
                  subtitle="Create the next level in your authorized hierarchy."
                />
                {availableKinds.map((value) => (
                  <MobileButton
                    key={value}
                    label={`${value === kind ? "Selected: " : ""}${value}`}
                    disabled={busy}
                    variant="secondary"
                    onPress={() => {
                      setKind(value);
                      setParent(null);
                    }}
                  />
                ))}
                <MobileField
                  label="Organization name"
                  value={name}
                  onChangeText={setName}
                  editable={!busy}
                  maxLength={160}
                />
                {parentKind[kind] !== null
                  ? workspace.organizations
                      .filter((org) => org.kind === parentKind[kind])
                      .map((org) => (
                        <MobileButton
                          key={org.id}
                          label={`${parent === org.id ? "Selected parent: " : "Parent: "}${org.name}`}
                          disabled={busy}
                          variant="secondary"
                          onPress={() => setParent(org.id)}
                        />
                      ))
                  : null}
                <MobileButton
                  label="Create organization"
                  disabled={busy || !name.trim() || !validSelection}
                  loading={busy}
                  onPress={() => {
                    void create();
                  }}
                />
              </View>
            ) : (
              <MobileNotice message="No organization types are available in this workspace. Reload to check your current scope." />
            )
          ) : null}
        </>
      ) : null}
      {(error ?? session.error) ? (
        <MobileNotice message={error ?? session.error ?? ""} tone="error" />
      ) : null}
      <MobileButton
        label="Reload workspace"
        disabled={busy}
        variant="secondary"
        onPress={() => {
          void load();
        }}
      />
      <MobileButton
        label="Sign out"
        disabled={busy}
        variant="secondary"
        onPress={() => {
          void session.logout().catch(() => undefined);
        }}
      />
      <MobileButton
        label="Remove session from this device"
        disabled={busy}
        variant="secondary"
        onPress={() => {
          void session.clearLocal();
        }}
      />
    </MobileScreen>
  );
}
