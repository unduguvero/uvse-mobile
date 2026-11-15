import { ApiError } from "@undugu/api";
import type { ProgramPage, ProgramProposal, ProgramView } from "@undugu/contracts";
import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import {
  MobileButton,
  MobileFeatureState,
  MobileField,
  MobileLoading,
  MobileNotice,
  MobileSectionTitle,
  MobileSurface,
} from "@undugu/ui-kit";
import { createMobileIdempotencyKey } from "./idempotency";
import { formatGrowKes, parseGrowKesMinor } from "./grow-money";
import { useMobileSession } from "./session";

function deadlineForDate(value: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.toISOString().slice(0, 10) !== value) return null;
  return new Date(Date.UTC(year, month - 1, day, 20, 59, 59)).toISOString();
}

export function MobileGrowScreen() {
  const session = useMobileSession();
  const [items, setItems] = useState<ProgramPage["items"]>([]);
  const [scopeId, setScopeId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [step, setStep] = useState(1);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [paymentAmounts, setPaymentAmounts] = useState<Record<string, string>>({});
  const loadGeneration = useRef(0);
  const intent = useRef<{ body: string; key: string } | null>(null);
  const paymentIntents = useRef<Record<string, { body: string; key: string }>>({});
  const approvalIntents = useRef<Record<string, string>>({});

  const authorized =
    session.state.kind === "business" &&
    session.state.audience === session.audience &&
    session.state.session?.audience === session.audience;
  const adminCanManage =
    session.audience === "admin" &&
    session.state.kind === "business" &&
    session.state.session?.capabilities.includes("finance.contribution.manage") === true;

  async function load() {
    const generation = ++loadGeneration.current;
    setLoading(true);
    setError(null);
    try {
      const workspace = await session.readWorkspace();
      if (!workspace || generation !== loadGeneration.current) return;
      const organizationId = workspace.session.organization_id;
      setScopeId(organizationId);
      if (session.audience === "client") {
        const page = await session.services.finance.readClientGrowPrograms();
        if (generation === loadGeneration.current) setItems(page.items);
      } else if (adminCanManage && organizationId) {
        const page = await session.services.finance.readAdminGrowPrograms(organizationId);
        if (generation === loadGeneration.current) setItems(page.items);
      } else {
        setItems([]);
      }
    } catch (failure) {
      if (generation === loadGeneration.current)
        setError(
          failure instanceof ApiError
            ? failure.message
            : "Unable to load Grow programs. Please retry.",
        );
    } finally {
      if (generation === loadGeneration.current) setLoading(false);
    }
  }

  useEffect(() => {
    if (authorized) void load();
    else setLoading(false);
    return () => {
      loadGeneration.current++;
    };
  }, [authorized, adminCanManage, session.services, session.audience]);

  async function createProgram() {
    if (!scopeId) return;
    const dueAt = deadlineForDate(dueDate);
    const targetMinor = parseGrowKesMinor(targetAmount);
    if (!dueAt) {
      setError("Enter a valid deadline using YYYY-MM-DD.");
      return;
    }
    if (!targetMinor) {
      setError("Enter a valid goal amount in KES (up to two decimal places).");
      return;
    }
    const body: ProgramProposal = {
      scope_organization_id: scopeId,
      program_type: "personal_goal",
      funding_mode: "fixed_total",
      title: title.trim(),
      description: description.trim(),
      target_minor: targetMinor,
      due_at: dueAt,
    };
    const bodyKey = JSON.stringify(body);
    if (!intent.current || intent.current.body !== bodyKey)
      intent.current = { body: bodyKey, key: createMobileIdempotencyKey() };
    setBusyId("create");
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.createClientGrowProgram(body, intent.current.key);
      intent.current = null;
      setTitle("");
      setDescription("");
      setTargetAmount("");
      setDueDate("");
      setStep(1);
      setNotice("Your goal was submitted for Admin review.");
      await load();
    } catch (failure) {
      setError(
        failure instanceof ApiError
          ? failure.message
          : "The goal could not be submitted. Your details are still saved on this screen.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function approveProgram(programId: string) {
    setBusyId(programId);
    setError(null);
    setNotice(null);
    try {
      const key = approvalIntents.current[programId] ?? createMobileIdempotencyKey();
      approvalIntents.current[programId] = key;
      await session.services.finance.approveAdminGrowProgram(
        programId,
        key,
      );
      delete approvalIntents.current[programId];
      setNotice("The goal was approved and its first cycle is active.");
      await load();
    } catch (failure) {
      setError(
        failure instanceof ApiError
          ? failure.message
          : "The goal could not be approved. Refresh and check its current state.",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function payProgram(program: ProgramView) {
    if (!program.cycle_id || !program.participation_id) return;
    const amount = parseGrowKesMinor(paymentAmounts[program.program_id] ?? "");
    if (!amount) {
      setError("Enter a contribution amount in KES (up to two decimal places).");
      return;
    }
    setBusyId(program.program_id);
    setError(null);
    setNotice(null);
    const body = {
      participation_id: program.participation_id,
      amount_minor: amount,
    };
    const bodyKey = JSON.stringify(body);
    const priorIntent = paymentIntents.current[program.program_id];
    const intentKey =
      priorIntent?.body === bodyKey ? priorIntent.key : createMobileIdempotencyKey();
    paymentIntents.current[program.program_id] = { body: bodyKey, key: intentKey };
    try {
      await session.services.finance.payClientGrowCycle(
        program.cycle_id,
        body,
        intentKey,
      );
      delete paymentIntents.current[program.program_id];
      setNotice("Your contribution payment was posted.");
      await load();
    } catch (failure) {
      setError(
        failure instanceof ApiError
          ? failure.message
          : "The payment could not be posted. Check your wallet and retry.",
      );
    } finally {
      setBusyId(null);
    }
  }

  if (!authorized)
    return (
      <MobileFeatureState
        kind="no-access"
        title="Grow needs an active business session"
        description="Sign in to the correct Client or Admin app to continue."
      />
    );
  if (loading) return <MobileLoading label="Loading Grow programs" />;
  if (error && items.length === 0)
    return (
      <MobileFeatureState
        kind="error"
        title="Grow programs did not load"
        description={error}
        onRetry={() => void load()}
      />
    );

  return (
    <View className="gap-5">
      {error ? <MobileNotice message={error} tone="error" /> : null}
      {notice ? <MobileNotice message={notice} tone="success" /> : null}
      {session.audience === "client" ? (
        <>
          <MobileSectionTitle title="Start a personal goal" action={`Step ${step} of 3`} />
          <MobileSurface>
            {step === 1 ? (
              <>
                <MobileField
                  label="Goal name"
                  value={title}
                  onChangeText={setTitle}
                  maxLength={160}
                  placeholder="For example, school fees"
                />
                <MobileField
                  label="What are you saving toward?"
                  value={description}
                  onChangeText={setDescription}
                  maxLength={2000}
                  multiline
                  placeholder="Add a short description"
                />
                <MobileButton
                  label="Next"
                  disabled={title.trim().length < 3}
                  onPress={() => setStep(2)}
                />
              </>
            ) : null}
            {step === 2 ? (
              <>
                <MobileField
                  label="Target amount (KES)"
                  value={targetAmount}
                  onChangeText={setTargetAmount}
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                />
                <MobileField
                  label="Deadline (YYYY-MM-DD)"
                  value={dueDate}
                  onChangeText={setDueDate}
                  placeholder="2026-12-31"
                />
                <View className="flex-row gap-3">
                  <View className="flex-1">
                    <MobileButton label="Back" variant="secondary" onPress={() => setStep(1)} />
                  </View>
                  <View className="flex-1">
                    <MobileButton
                      label="Review"
                      disabled={!parseGrowKesMinor(targetAmount) || !deadlineForDate(dueDate)}
                      onPress={() => setStep(3)}
                    />
                  </View>
                </View>
              </>
            ) : null}
            {step === 3 ? (
              <>
                <Text className="text-base font-semibold text-basaltBlack dark:text-ivory">{title}</Text>
                <Text className="text-sm text-seaGrey dark:text-radiantDawn">{description || "Personal goal"}</Text>
                <Text className="text-sm text-basaltBlack dark:text-ivory">Target: {formatGrowKes(parseGrowKesMinor(targetAmount) ?? "0")}</Text>
                <Text className="text-sm text-basaltBlack dark:text-ivory">Deadline: {dueDate}</Text>
                <MobileNotice message="An Admin must approve your goal before its first contribution cycle begins." />
                <View className="flex-row gap-3">
                  <View className="flex-1">
                    <MobileButton label="Back" variant="secondary" disabled={busyId !== null} onPress={() => setStep(2)} />
                  </View>
                  <View className="flex-1">
                    <MobileButton label="Submit goal" loading={busyId === "create"} disabled={busyId !== null} onPress={() => void createProgram()} />
                  </View>
                </View>
              </>
            ) : null}
          </MobileSurface>
          <MobileNotice message="Organization goals require an Executive appointment. Invitations, matched contributions, recurring cycles and merry-go-round are not available yet." />
        </>
      ) : adminCanManage ? (
        <>
          <MobileSectionTitle title="Scoped goal review" />
          <MobileNotice message="Review applies only to your active CBO or Group assignment. Branch custody approvals are separate." />
        </>
      ) : (
        <MobileFeatureState
          kind="no-access"
          title="No contribution review access"
          description="Select a CBO Admin or Group Leader workspace to review scoped goals."
        />
      )}

      {items.length ? (
        <>
          <MobileSectionTitle title={session.audience === "admin" ? "Programs in this scope" : "Your community goals"} />
          {items.map((program) => (
            <MobileSurface key={program.program_id}>
              <View className="flex-row items-start justify-between gap-3">
                <View className="flex-1 gap-1">
                  <Text className="text-base font-semibold text-basaltBlack dark:text-ivory">{program.title}</Text>
                  <Text className="text-sm text-seaGrey dark:text-radiantDawn">{formatGrowKes(program.target_minor)} · due {program.due_at.slice(0, 10)}</Text>
                  <Text className="text-sm text-seaGrey dark:text-radiantDawn">{program.state.replaceAll("_", " ")}</Text>
                </View>
              </View>
              {session.audience === "admin" && program.state === "proposed" ? (
                <MobileButton
                  label="Approve and start cycle"
                  loading={busyId === program.program_id}
                  disabled={busyId !== null}
                  onPress={() => void approveProgram(program.program_id)}
                />
              ) : null}
              {session.audience === "client" && program.state === "active" && program.participation_id ? (
                <>
                  <MobileField
                    label="Contribute (KES)"
                    value={paymentAmounts[program.program_id] ?? ""}
                    onChangeText={(value) => setPaymentAmounts((previous) => ({ ...previous, [program.program_id]: value }))}
                    keyboardType="decimal-pad"
                    placeholder="0.00"
                  />
                  <MobileButton
                    label="Pay from my wallet"
                    loading={busyId === program.program_id}
                    disabled={busyId !== null}
                    onPress={() => void payProgram(program)}
                  />
                </>
              ) : null}
            </MobileSurface>
          ))}
        </>
      ) : null}
      {items.length === 0 && (session.audience === "client" || adminCanManage) ? (
        <MobileNotice
          message={
            session.audience === "admin"
              ? "No goals are waiting for review in this workspace."
              : "No community goals are active yet."
          }
        />
      ) : null}
    </View>
  );
}
