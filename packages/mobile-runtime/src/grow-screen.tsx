import { ApiError } from "@undugu/api";
import type {
  AdminCommunityResponse,
  AdminPeopleResponse,
  ClientCommunityResponse,
  OrganizationKind,
  ParticipationPage,
  ProgramPage,
  ProgramProposal,
  ProgramView,
  ReleaseQueuePage,
  MerryGoRoundAdminStatus,
  MerryGoRoundClientStatus,
} from "@undugu/contracts";
import { useEffect, useRef, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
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
  const [invitations, setInvitations] = useState<ParticipationPage["items"]>([]);
  const [clientDirectory, setClientDirectory] = useState<ClientCommunityResponse["members"]>([]);
  const [adminPeople, setAdminPeople] = useState<AdminPeopleResponse["memberships"]>([]);
  const [adminOrganizations, setAdminOrganizations] = useState<AdminCommunityResponse["organizations"]>([]);
  const [participants, setParticipants] = useState<Record<string, ParticipationPage["items"]>>({});
  const [clientRounds, setClientRounds] = useState<Record<string, MerryGoRoundClientStatus>>({});
  const [adminRounds, setAdminRounds] = useState<Record<string, MerryGoRoundAdminStatus>>({});
  const [selectedRoundMembers, setSelectedRoundMembers] = useState<Record<string, string[]>>({});
  const [releaseQueue, setReleaseQueue] = useState<ReleaseQueuePage | null>(null);
  const [workspaceKind, setWorkspaceKind] = useState<OrganizationKind | null>(null);
  const [clientExecutiveOffice, setClientExecutiveOffice] = useState<ClientCommunityResponse["group_executive_office"]>(null);
  const [scopeId, setScopeId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("goals");
  const [step, setStep] = useState(1);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [recurrence, setRecurrence] = useState<ProgramProposal["recurrence"]>(null);
  const [proposalType, setProposalType] = useState<"personal_goal" | "merry_go_round">("personal_goal");
  const [paymentAmounts, setPaymentAmounts] = useState<Record<string, string>>({});
  const [assignmentAmounts, setAssignmentAmounts] = useState<Record<string, string>>({});
  const [extensionDates, setExtensionDates] = useState<Record<string, string>>({});
  const [extensionReasons, setExtensionReasons] = useState<Record<string, string>>({});
  const loadGeneration = useRef(0);
  const intent = useRef<{ body: string; key: string } | null>(null);
  const paymentIntents = useRef<Record<string, { body: string; key: string }>>({});
  const approvalIntents = useRef<Record<string, string>>({});
  const merryApprovalIntents = useRef<Record<string, { body: string; key: string }>>({});
  const merryLifecycleIntents = useRef<Record<string, { version: number; key: string }>>({});
  const participationIntents = useRef<Record<string, string>>({});
  const extensionIntents = useRef<Record<string, { body: string; key: string }>>({});
  const cycleScheduleIntents = useRef<Record<string, string>>({});
  const cycleOptOutIntents = useRef<Record<string, string>>({});
  const organizationInviteIntents = useRef<Record<string, string>>({});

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
      setWorkspaceKind(
        workspace.organizations.find((item) => item.id === organizationId)?.kind ?? null,
      );
      if (session.audience === "client") {
        const [page, invitePage, community] = await Promise.all([
          session.services.finance.readClientGrowPrograms(),
          session.services.finance.readClientGrowInvitations(),
          session.services.community.readClientCommunity(undefined, 100),
        ]);
        if (generation === loadGeneration.current) {
          setItems(page.items);
          setInvitations(invitePage.items);
          setClientDirectory(community.members);
          setClientExecutiveOffice(community.group_executive_office);
          setReleaseQueue(null);
        }
        const roundStatuses = await Promise.all(
          page.items
            .filter((item) => item.program_type === "merry_go_round")
            .map(async (item) => [item.program_id, await session.services.finance.readClientMerryGoRound(item.program_id)] as const),
        );
        if (generation === loadGeneration.current)
          setClientRounds(Object.fromEntries(roundStatuses));
      } else if (adminCanManage && organizationId) {
        const workspaceKind = workspace.organizations.find((item) => item.id === organizationId)?.kind;
        const releases = await session.services.finance.readAdminGrowReleases(organizationId);
        const [page, people, community, organizationInvitations] = workspaceKind === "branch"
          ? [
              { items: [] as ProgramPage["items"] },
              { memberships: [] as AdminPeopleResponse["memberships"] },
              { organizations: [] as AdminCommunityResponse["organizations"] },
              { items: [] as ParticipationPage["items"] },
            ]
          : await Promise.all([
              session.services.finance.readAdminGrowPrograms(organizationId),
              session.services.community.readAdminPeople(organizationId, undefined, 50),
              session.services.community.readAdminCommunity(undefined, 100, undefined, "group"),
              workspaceKind === "group"
                ? session.services.finance.readAdminGrowOrganizationInvitations(organizationId)
                : Promise.resolve({ items: [] as ParticipationPage["items"] }),
            ]);
        if (generation === loadGeneration.current) {
          setItems(page.items);
          setAdminPeople(people.memberships);
          setAdminOrganizations(community.organizations);
          setInvitations(organizationInvitations.items);
          setReleaseQueue(releases);
        }
        const roundStatuses = await Promise.all(
          page.items
            .filter((item) => item.program_type === "merry_go_round")
            .map(async (item) => [item.program_id, await session.services.finance.readAdminMerryGoRound(item.program_id)] as const),
        );
        if (generation === loadGeneration.current)
          setAdminRounds(Object.fromEntries(roundStatuses));
      } else {
        setItems([]);
        setInvitations([]);
        setAdminOrganizations([]);
        setReleaseQueue(null);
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

  useEffect(() => {
    setActiveTab(session.audience === "client" ? "goals" : "programs");
  }, [session.audience]);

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
      funding_mode: proposalType === "merry_go_round" ? "rotation" : "fixed_total",
      title: title.trim(),
      description: description.trim(),
      target_minor: targetMinor,
      due_at: dueAt,
      recurrence: recurrence ?? null,
    };
    if (proposalType === "merry_go_round") {
      body.program_type = "merry_go_round";
      if (!recurrence) {
        setError("Choose weekly or monthly rounds for a merry-go-round.");
        return;
      }
    }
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
      setRecurrence(null);
      setProposalType("personal_goal");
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

  async function approveMerryGoRound(program: ProgramView) {
    const rows = participants[program.program_id] ?? [];
    const selected = selectedRoundMembers[program.program_id] ?? [];
    const ready = selected
      .map((membershipId) => rows.find((row) => row.membership_id === membershipId))
      .filter((row): row is ParticipationPage["items"][number] => Boolean(row?.membership_id && (row.state === "requested" || row.state === "accepted")));
    const amount = parseGrowKesMinor(assignmentAmounts[program.program_id] ?? "");
    if (ready.length < 2 || ready.length !== selected.length) {
      setError("Select at least two members who requested or accepted this round.");
      return;
    }
    if (!amount) {
      setError("Enter the contribution amount each member will pay per round.");
      return;
    }
    const body = {
      expected_program_version: program.version,
      participant_membership_ids: ready.map((row) => row.membership_id!),
      per_member_minor: amount,
    };
    const bodyKey = JSON.stringify(body);
    const intent = merryApprovalIntents.current[program.program_id];
    const key = intent?.body === bodyKey
      ? intent.key
      : createMobileIdempotencyKey();
    merryApprovalIntents.current[program.program_id] = { body: bodyKey, key };
    setBusyId(program.program_id);
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.approveAdminMerryGoRound(
        program.program_id,
        body,
        key,
      );
      delete merryApprovalIntents.current[program.program_id];
      setNotice("The rotation roster and round amount are approved. The first recipient is set.");
      await load();
      await loadParticipants(program.program_id);
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "The rotation could not be approved. Refresh and review the member requests.");
    } finally {
      setBusyId(null);
    }
  }

  async function changeMerryGoRoundState(program: ProgramView, action: "restart" | "stop") {
    const intentId = `${action}:${program.program_id}`;
    const priorIntent = merryLifecycleIntents.current[intentId];
    const key = priorIntent?.version === program.version
      ? priorIntent.key
      : createMobileIdempotencyKey();
    merryLifecycleIntents.current[intentId] = { version: program.version, key };
    setBusyId(intentId);
    setError(null);
    setNotice(null);
    try {
      const body = { expected_program_version: program.version };
      if (action === "restart") await session.services.finance.restartAdminMerryGoRound(program.program_id, body, key);
      else await session.services.finance.stopAdminMerryGoRound(program.program_id, body, key);
      delete merryLifecycleIntents.current[intentId];
      setNotice(action === "restart" ? "The next rotation round is prepared for scheduling." : "The merry-go-round was stopped.");
      await load();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "The merry-go-round state could not be changed.");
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

  async function scheduleCycle(program: ProgramView) {
    if (!program.cycle_id) return;
    const cycleId = program.cycle_id;
    const key = cycleScheduleIntents.current[cycleId] ?? createMobileIdempotencyKey();
    cycleScheduleIntents.current[cycleId] = key;
    setBusyId(`schedule:${cycleId}`);
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.scheduleAdminGrowCycle(cycleId, {}, key);
      delete cycleScheduleIntents.current[cycleId];
      setNotice("The next contribution cycle is scheduled. Members can opt out before it starts.");
      await load();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "The next cycle could not be scheduled.");
    } finally {
      setBusyId(null);
    }
  }

  async function optOutCycle(program: ProgramView) {
    if (!program.cycle_id) return;
    const cycleId = program.cycle_id;
    const key = cycleOptOutIntents.current[cycleId] ?? createMobileIdempotencyKey();
    cycleOptOutIntents.current[cycleId] = key;
    setBusyId(`opt-out:${cycleId}`);
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.optOutClientGrowCycle(cycleId, key);
      delete cycleOptOutIntents.current[cycleId];
      setNotice("You will not be included in this contribution cycle.");
      await load();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "You could not opt out of this cycle.");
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

  async function requestExtension(program: ProgramView) {
    if (!program.cycle_id) return;
    const dueAt = deadlineForDate(extensionDates[program.cycle_id] ?? "");
    const reason = (extensionReasons[program.cycle_id] ?? "").trim();
    if (!dueAt || new Date(dueAt) <= new Date(program.due_at)) {
      setError("Choose a new deadline after the current deadline.");
      return;
    }
    if (reason.length < 10 || reason.length > 500) {
      setError("Explain why the goal needs more time (10 to 500 characters).");
      return;
    }
    const body = { requested_due_at: dueAt, reason };
    const bodyKey = JSON.stringify(body);
    const prior = extensionIntents.current[program.cycle_id];
    const key = prior?.body === bodyKey ? prior.key : createMobileIdempotencyKey();
    extensionIntents.current[program.cycle_id] = { body: bodyKey, key };
    setBusyId(`extension:${program.cycle_id}`);
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.requestClientGrowExtension(program.cycle_id, body, key);
      delete extensionIntents.current[program.cycle_id];
      setNotice("Your extension request was sent to the Admin for review.");
      await load();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "The extension request could not be sent.");
    } finally {
      setBusyId(null);
    }
  }

  async function decideExtension(program: ProgramView, decision: "approve" | "decline") {
    const extensionId = program.extension_request_id;
    if (!extensionId) return;
    const intentId = `${extensionId}:${decision}`;
    setBusyId(intentId);
    setError(null);
    setNotice(null);
    try {
      const key = approvalIntents.current[intentId] ?? createMobileIdempotencyKey();
      approvalIntents.current[intentId] = key;
      await session.services.finance.decideAdminGrowExtension(extensionId, { decision }, key);
      delete approvalIntents.current[intentId];
      setNotice(decision === "approve" ? "The new contribution deadline was approved." : "The extension request was declined.");
      await load();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "The extension decision could not be saved.");
    } finally {
      setBusyId(null);
    }
  }

  async function requestParticipation(program: ProgramView) {
    setBusyId(program.program_id);
    setError(null);
    setNotice(null);
    try {
      const key = participationIntents.current[program.program_id] ?? createMobileIdempotencyKey();
      participationIntents.current[program.program_id] = key;
      await session.services.finance.requestClientGrowParticipation(program.program_id, key);
      delete participationIntents.current[program.program_id];
      setNotice("Your request to join is waiting for Admin review.");
      await load();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Your join request could not be sent.");
    } finally {
      setBusyId(null);
    }
  }

  async function respondInvitation(programId: string, decision: "accept" | "decline") {
    setBusyId(programId);
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.respondClientGrowInvitation(
        programId,
        { decision },
        createMobileIdempotencyKey(),
      );
      setNotice(decision === "accept" ? "Invitation accepted. An Admin will assign your amount." : "Invitation declined.");
      await load();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Your invitation response could not be saved.");
    } finally {
      setBusyId(null);
    }
  }

  async function suggestParticipant(program: ProgramView, membershipId: string) {
    setBusyId(program.program_id);
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.suggestClientGrowParticipant(
        program.program_id,
        { membership_id: membershipId },
        createMobileIdempotencyKey(),
      );
      setNotice("Your invitation suggestion was sent for Admin review.");
      await load();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Your invitation suggestion could not be sent.");
    } finally {
      setBusyId(null);
    }
  }

  async function loadParticipants(programId: string, selectProposalStarter = false) {
    setBusyId(`participants:${programId}`);
    setError(null);
    try {
      const page = await session.services.finance.readAdminGrowParticipants(programId);
      setParticipants((current) => ({ ...current, [programId]: page.items }));
      if (selectProposalStarter && page.items[0]?.membership_id) {
        setSelectedRoundMembers((current) => current[programId]?.length
          ? current
          : { ...current, [programId]: [page.items[0]!.membership_id!] });
      }
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Participants could not be loaded.");
    } finally {
      setBusyId(null);
    }
  }

  async function approveRelease(releaseId: string, releaseType: "payout" | "refund") {
    if (!releaseQueue) return;
    setBusyId(releaseId);
    setError(null);
    setNotice(null);
    try {
      if (releaseType === "payout") {
        await session.services.finance.approveAdminGrowPayout(
          releaseId,
          releaseQueue.approval_side,
          createMobileIdempotencyKey(),
        );
      } else {
        await session.services.finance.approveAdminGrowRefund(
          releaseId,
          releaseQueue.approval_side,
          createMobileIdempotencyKey(),
        );
      }
      setNotice(releaseType === "payout" ? "Payout approval was recorded." : "Refund approval was recorded.");
      await load();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "The release approval could not be recorded.");
    } finally {
      setBusyId(null);
    }
  }

  async function reconcileCycle(program: ProgramView) {
    if (!scopeId || !program.cycle_id) return;
    setBusyId(`reconcile:${program.cycle_id}`);
    setError(null);
    setNotice(null);
    try {
      const result = await session.services.finance.reconcileAdminGrowCycle(
        program.cycle_id,
        scopeId,
        createMobileIdempotencyKey(),
      );
      setNotice(`Escrow balanced at ${formatGrowKes(result.ledger_balance_minor)}.`);
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Escrow reconciliation could not be completed.");
    } finally {
      setBusyId(null);
    }
  }

  async function requestPayout(program: ProgramView) {
    if (!program.cycle_id) return;
    setBusyId(program.program_id);
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.requestAdminGrowPayout(
        program.cycle_id,
        createMobileIdempotencyKey(),
      );
      setNotice("Payout sent to the Branch and goal-owner approval queue.");
      await load();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "The payout request could not be created.");
    } finally {
      setBusyId(null);
    }
  }

  function confirmRefundRequest(program: ProgramView) {
    if (!program.cycle_id) return;
    Alert.alert(
      "Request member refunds?",
      "The cycle will stop accepting contributions. Each payer’s funds return only after Branch and goal-owner approval.",
      [
        { text: "Keep cycle open", style: "cancel" },
        {
          text: "Request refunds",
          style: "destructive",
          onPress: () => void requestRefunds(program),
        },
      ],
    );
  }

  async function requestRefunds(program: ProgramView) {
    if (!program.cycle_id) return;
    setBusyId(program.program_id);
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.requestAdminGrowRefunds(
        program.cycle_id,
        createMobileIdempotencyKey(),
      );
      setNotice("Payer refunds were sent to the Branch and goal-owner approval queue.");
      await load();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "The refund request could not be created.");
    } finally {
      setBusyId(null);
    }
  }

  async function inviteParticipant(program: ProgramView, membershipId: string) {
    setBusyId(`invite:${membershipId}`);
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.inviteAdminGrowParticipant(
        program.program_id,
        membershipId,
        createMobileIdempotencyKey(),
      );
      setNotice("Invitation sent. The member must accept before an amount is assigned.");
      await loadParticipants(program.program_id, true);
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "The invitation could not be sent.");
    } finally {
      setBusyId(null);
    }
  }

  async function inviteOrganization(program: ProgramView, organizationId: string) {
    const intentKey = `${program.program_id}:${organizationId}`;
    const key = organizationInviteIntents.current[intentKey] ?? createMobileIdempotencyKey();
    organizationInviteIntents.current[intentKey] = key;
    setBusyId(`organization-invite:${organizationId}`);
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.inviteAdminGrowOrganization(
        program.program_id,
        organizationId,
        key,
      );
      delete organizationInviteIntents.current[intentKey];
      setNotice("Group invitation sent. Its Group Leader must accept before members can join.");
      await loadParticipants(program.program_id, true);
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "The Group invitation could not be sent.");
    } finally {
      setBusyId(null);
    }
  }

  async function respondToOrganizationInvitation(
    participationId: string,
    decision: "accept" | "decline",
  ) {
    setBusyId(participationId);
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.respondAdminGrowOrganizationInvitation(
        participationId,
        { decision },
        createMobileIdempotencyKey(),
      );
      setNotice(decision === "accept" ? "Group invitation accepted." : "Group invitation declined.");
      await load();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "The Group invitation could not be updated.");
    } finally {
      setBusyId(null);
    }
  }

  async function approveParticipant(
    program: ProgramView,
    participant: ParticipationPage["items"][number],
  ) {
    if (!participant.membership_id) return;
    const amount = parseGrowKesMinor(assignmentAmounts[participant.participation_id] ?? "");
    if (!amount) {
      setError("Enter a valid assigned amount in KES.");
      return;
    }
    setBusyId(participant.participation_id);
    setError(null);
    setNotice(null);
    try {
      await session.services.finance.approveAdminGrowParticipant(
        program.program_id,
        participant.membership_id,
        { assigned_minor: amount, expected_program_version: participant.program_version },
        createMobileIdempotencyKey(),
      );
      setNotice("Member amount approved and saved.");
      await load();
      await loadParticipants(program.program_id);
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "The member amount could not be approved.");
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

  const tabs = session.audience === "client"
    ? [
        { id: "goals", label: "Goals", count: items.filter((item) => item.program_type !== "merry_go_round").length },
        { id: "rotations", label: "Rotations", count: items.filter((item) => item.program_type === "merry_go_round").length },
        { id: "invitations", label: "Invitations", count: invitations.length },
      ]
    : workspaceKind === "branch"
      ? [{ id: "escrow", label: "Escrow", count: releaseQueue?.items.length ?? 0 }]
      : [
          { id: "programs", label: "Programs", count: items.length },
          { id: "invitations", label: "Invitations", count: invitations.length },
          { id: "escrow", label: "Escrow", count: releaseQueue?.items.length ?? 0 },
        ];
  const selectedTab = tabs.some((tab) => tab.id === activeTab) ? activeTab : tabs[0]!.id;
  const displayedPrograms = items.filter((program) => {
    if (session.audience === "client")
      return selectedTab === "rotations"
        ? program.program_type === "merry_go_round"
        : selectedTab === "goals" && program.program_type !== "merry_go_round";
    return selectedTab === "programs" || selectedTab === "escrow";
  });

  return (
    <View className="gap-5">
      {error ? <MobileNotice message={error} tone="error" /> : null}
      {notice ? <MobileNotice message={notice} tone="success" /> : null}
      <View className="flex-row rounded-2xl bg-sand dark:bg-basaltBlack/60 p-1">
        {tabs.map((tab) => {
          const selected = tab.id === selectedTab;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected }}
              key={tab.id}
              onPress={() => setActiveTab(tab.id)}
              className={`min-h-11 flex-1 flex-row items-center justify-center gap-1 rounded-xl px-2 ${selected ? "bg-white dark:bg-basaltBlack" : ""}`}
            >
              <Text className={`text-xs font-semibold ${selected ? "text-deepForest dark:text-ivory" : "text-seaGrey dark:text-radiantDawn"}`}>
                {tab.label}{tab.count > 0 ? ` · ${tab.count}` : ""}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {session.audience === "client" ? (
        <>
          {selectedTab === "goals" ? <>
          <MobileSectionTitle title={proposalType === "merry_go_round" ? "Propose a merry-go-round" : "Start a personal goal"} action={`Step ${step} of 3`} />
          <MobileSurface>
            {step === 1 ? (
              <>
                <Text className="text-sm font-semibold text-basaltBlack dark:text-ivory">What would you like to start?</Text>
                <View className="flex-row gap-2">
                  <View className="flex-1">
                    <MobileButton label="Personal goal" variant={proposalType === "personal_goal" ? "primary" : "secondary"} onPress={() => { setProposalType("personal_goal"); setRecurrence(null); }} />
                  </View>
                  {clientExecutiveOffice ? <View className="flex-1"><MobileButton label="Merry-go-round" variant={proposalType === "merry_go_round" ? "primary" : "secondary"} disabled={workspaceKind !== "group"} onPress={() => { setProposalType("merry_go_round"); setRecurrence("monthly"); }} /></View> : null}
                </View>
                {proposalType === "merry_go_round" ? <MobileNotice message="A Group Executive can propose a recurring rotation. Members request or accept invitations first; the Group Leader approves the roster and equal per-round amount." /> : null}
                <MobileField
                  label={proposalType === "merry_go_round" ? "Rotation name" : "Goal name"}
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
                  label={proposalType === "merry_go_round" ? "Proposed amount per member (KES)" : "Target amount (KES)"}
                  value={targetAmount}
                  onChangeText={setTargetAmount}
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                />
                <MobileField
                  label="Deadline (YYYY-MM-DD)"
                  value={dueDate}
                  onChangeText={setDueDate}
                  placeholder="YYYY-MM-DD"
                />
                <View className="gap-2">
                  <Text className="text-sm font-semibold text-basaltBlack dark:text-ivory">Repeat this goal</Text>
                  <View className="flex-row gap-2">
                    {proposalType === "personal_goal" ? <View className="flex-1"><MobileButton label="No repeat" variant={recurrence === null ? "primary" : "secondary"} onPress={() => setRecurrence(null)} /></View> : null}
                    <View className="flex-1">
                      <MobileButton label="Weekly" variant={recurrence === "weekly" ? "primary" : "secondary"} onPress={() => setRecurrence("weekly")} />
                    </View>
                    <View className="flex-1">
                      <MobileButton label="Monthly" variant={recurrence === "monthly" ? "primary" : "secondary"} onPress={() => setRecurrence("monthly")} />
                    </View>
                  </View>
                  {recurrence ? <MobileNotice message={proposalType === "merry_go_round" ? `The recipient rotation repeats ${recurrence}. The Group Leader schedules each round after review.` : `A new cycle is prepared ${recurrence}. An Admin confirms it before it opens.`} /> : null}
                </View>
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
                <Text className="text-sm text-seaGrey dark:text-radiantDawn">{description || (proposalType === "merry_go_round" ? "Member rotation" : "Personal goal")}</Text>
                <Text className="text-sm text-basaltBlack dark:text-ivory">{proposalType === "merry_go_round" ? "Proposed amount per member:" : "Target:"} {formatGrowKes(parseGrowKesMinor(targetAmount) ?? "0")}</Text>
                <Text className="text-sm text-basaltBlack dark:text-ivory">Deadline: {dueDate}</Text>
                {recurrence ? <Text className="text-sm text-basaltBlack dark:text-ivory">Repeats: {recurrence}</Text> : null}
                <MobileNotice message={proposalType === "merry_go_round" ? "The Group Leader will confirm the participants, equal contribution amount and first recipient before the rotation begins." : "An Admin must approve your goal before its first contribution cycle begins."} />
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
          {!clientExecutiveOffice ? <MobileNotice message="Merry-go-round proposals are available to the appointed Group Executives. Ask your Group Admin to assign an Executive office if you should have this responsibility." /> : null}
          </> : null}
          {selectedTab === "invitations" ? (
            <>
              <MobileSectionTitle title="Contribution invitations" action={`${invitations.length} pending`} />
              {invitations.length === 0 ? <MobileNotice message="Invitations addressed to you will appear here." /> : null}
              {invitations.map((invitation) => (
                <MobileSurface key={invitation.participation_id}>
                  <Text className="text-base font-semibold text-basaltBlack dark:text-ivory">{invitation.title}</Text>
                  <Text className="text-sm text-seaGrey dark:text-radiantDawn">Accept to join. An Admin assigns your contribution amount after acceptance.</Text>
                  <View className="flex-row gap-3">
                    <View className="flex-1"><MobileButton label="Accept" loading={busyId === invitation.program_id} disabled={busyId !== null} onPress={() => void respondInvitation(invitation.program_id, "accept")} /></View>
                    <View className="flex-1"><MobileButton label="Decline" variant="secondary" loading={busyId === invitation.program_id} disabled={busyId !== null} onPress={() => void respondInvitation(invitation.program_id, "decline")} /></View>
                  </View>
                </MobileSurface>
              ))}
            </>
          ) : null}
        </>
      ) : adminCanManage ? (
        <>
          {selectedTab === "programs" || selectedTab === "escrow" ? <>
            <MobileSectionTitle title={workspaceKind === "branch" ? "Branch release workspace" : selectedTab === "escrow" ? "Escrow and releases" : "Scoped goal review"} />
            <MobileNotice message={workspaceKind === "branch" ? "Review payout and refund custody for CBOs and Groups in this Branch. Goal proposals remain with their owner Admins." : "Goal review follows your active CBO or Group assignment. Branch Admins review release custody in their Branch workspace."} />
          </> : null}
        </>
      ) : (
        <MobileFeatureState
          kind="no-access"
          title="No contribution review access"
          description="Select a CBO Admin or Group Leader workspace to review scoped goals."
        />
      )}

      {session.audience === "admin" && selectedTab === "invitations" ? (
        <>
          <MobileSectionTitle title="Organization invitations" action={`${invitations.length} pending`} />
          {workspaceKind !== "group" ? (
            <MobileNotice message="CBO Group invitations are sent from each eligible goal. Group Leaders review incoming invitations here." />
          ) : invitations.length === 0 ? (
            <MobileNotice message="No organization invitations are waiting for this Group." />
          ) : invitations.map((invitation) => (
            <MobileSurface key={invitation.participation_id}>
              <Text className="text-base font-semibold text-basaltBlack dark:text-ivory">{invitation.title}</Text>
              <Text className="text-sm text-seaGrey dark:text-radiantDawn">Your Group was invited to participate in this CBO goal. Accepting makes eligible Group members able to request to join.</Text>
              <View className="flex-row gap-3">
                <View className="flex-1"><MobileButton label="Accept Group invite" loading={busyId === invitation.participation_id} disabled={busyId !== null} onPress={() => void respondToOrganizationInvitation(invitation.participation_id, "accept")} /></View>
                <View className="flex-1"><MobileButton label="Decline" variant="secondary" loading={busyId === invitation.participation_id} disabled={busyId !== null} onPress={() => void respondToOrganizationInvitation(invitation.participation_id, "decline")} /></View>
              </View>
            </MobileSurface>
          ))}
        </>
      ) : null}

      {session.audience === "admin" && selectedTab === "escrow" && releaseQueue ? (
        <>
          <MobileSectionTitle
            title={releaseQueue.approval_side === "branch_custodian" ? "Branch release approvals" : "Goal-owner release approvals"}
            action={`${releaseQueue.items.length} pending`}
          />
          {releaseQueue.items.length === 0 ? (
            <MobileNotice message="No payout or refund approvals are waiting in this workspace." />
          ) : null}
          {releaseQueue.items.map((release) => (
            <MobileSurface key={`${release.release_type}:${release.release_id}`}>
              <Text className="text-base font-semibold text-basaltBlack dark:text-ivory">{release.title}</Text>
              <Text className="text-sm text-seaGrey dark:text-radiantDawn">
                {release.release_type === "payout" ? "Goal payout" : "Payer refunds"} · {formatGrowKes(release.amount_minor)} · {release.state.replaceAll("_", " ")}
              </Text>
              <Text className="text-sm text-seaGrey dark:text-radiantDawn">
                Branch {release.branch_approved ? "approved" : "waiting"} · Goal owner {release.owner_approved ? "approved" : "waiting"}
              </Text>
              <MobileButton
                label={releaseQueue.approval_side === "branch_custodian" ? "Approve Branch release" : "Approve goal-owner release"}
                loading={busyId === release.release_id}
                disabled={busyId !== null}
                onPress={() => void approveRelease(release.release_id, release.release_type)}
              />
            </MobileSurface>
          ))}
        </>
      ) : null}

      {displayedPrograms.length ? (
        <>
          <MobileSectionTitle title={session.audience === "admin" ? "Programs in this scope" : selectedTab === "rotations" ? "Merry-go-rounds" : "Your community goals"} />
          {displayedPrograms.map((program) => (
            <MobileSurface key={program.program_id}>
              <View className="flex-row items-start justify-between gap-3">
                <View className="flex-1 gap-1">
                  <Text className="text-base font-semibold text-basaltBlack dark:text-ivory">{program.title}</Text>
                  <Text className="text-sm text-seaGrey dark:text-radiantDawn">{formatGrowKes(program.target_minor)} · due {program.due_at.slice(0, 10)}</Text>
                  <Text className="text-sm text-seaGrey dark:text-radiantDawn">Collected {formatGrowKes(program.collected_minor)}</Text>
                  <Text className="text-sm text-seaGrey dark:text-radiantDawn">{program.state.replaceAll("_", " ")}</Text>
                  {program.recurrence ? <Text className="text-sm text-seaGrey dark:text-radiantDawn">Cycle {program.cycle_number ?? 1} · repeats {program.recurrence}</Text> : null}
                </View>
              </View>
              {session.audience === "admin" && program.state === "proposed" && program.program_type !== "merry_go_round" ? (
                <MobileButton
                  label="Approve and start cycle"
                  loading={busyId === program.program_id}
                  disabled={busyId !== null}
                  onPress={() => void approveProgram(program.program_id)}
                />
              ) : null}
              {session.audience === "admin" && program.state === "proposed" && program.program_type === "merry_go_round" ? (
                <View className="gap-3 rounded-2xl border border-seaGrey/20 p-4">
                  <Text className="text-sm font-semibold text-basaltBlack dark:text-ivory">Review rotation roster</Text>
                  <Text className="text-sm text-seaGrey dark:text-radiantDawn">Only members who requested to join or accepted an invitation can be selected. The proposal starter is included first by default; arrange the remaining recipient order before approval. At least two members are required.</Text>
                  <MobileButton
                    label={participants[program.program_id] ? "Refresh member requests" : "Load member requests"}
                    variant="secondary"
                    loading={busyId === `participants:${program.program_id}`}
                    disabled={busyId !== null}
                    onPress={() => void loadParticipants(program.program_id, true)}
                  />
                  {participants[program.program_id]?.filter((row) => row.state === "requested" || row.state === "accepted").map((participant) => {
                    const member = adminPeople.find((item) => item.membership_id === participant.membership_id);
                    const selected = (selectedRoundMembers[program.program_id] ?? []).includes(participant.membership_id ?? "");
                    const isStarter = participant.membership_id === participants[program.program_id]?.[0]?.membership_id;
                    const position = (selectedRoundMembers[program.program_id] ?? []).indexOf(participant.membership_id ?? "");
                    return participant.membership_id ? <MobileButton
                      key={participant.participation_id}
                      label={`${selected ? `${position + 1}. ` : "＋ "}${isStarter ? "Proposal starter · " : ""}${member?.display_name ?? "Member"} · ${participant.state}`}
                      variant={selected ? "primary" : "secondary"}
                      disabled={busyId !== null || (isStarter && selected)}
                      onPress={() => setSelectedRoundMembers((current) => {
                        const existing = current[program.program_id] ?? [];
                        return { ...current, [program.program_id]: selected ? existing.filter((id) => id !== participant.membership_id) : [...existing, participant.membership_id!] };
                      })}
                    /> : null;
                  })}
                  {participants[program.program_id] ? <>
                    <MobileField
                      label="Amount per member each round (KES)"
                      value={assignmentAmounts[program.program_id] ?? ""}
                      onChangeText={(value) => setAssignmentAmounts((current) => ({ ...current, [program.program_id]: value }))}
                      keyboardType="decimal-pad"
                      placeholder="0.00"
                    />
                    <Text className="text-sm text-seaGrey dark:text-radiantDawn">Invite eligible Group members</Text>
                    {adminPeople.filter((member) => member.group_id === program.scope_organization_id && !(participants[program.program_id] ?? []).some((participant) => participant.membership_id === member.membership_id)).slice(0, 10).map((member) => <MobileButton
                      key={member.membership_id}
                      label={`Invite ${member.display_name}`}
                      variant="secondary"
                      loading={busyId === `invite:${member.membership_id}`}
                      disabled={busyId !== null}
                      onPress={() => void inviteParticipant(program, member.membership_id)}
                    />)}
                    <MobileButton
                      label="Approve rotation and lock roster"
                      loading={busyId === program.program_id}
                      disabled={busyId !== null || (selectedRoundMembers[program.program_id] ?? []).length < 2 || !parseGrowKesMinor(assignmentAmounts[program.program_id] ?? "")}
                      onPress={() => void approveMerryGoRound(program)}
                    />
                  </> : null}
                </View>
              ) : null}
              {session.audience === "admin" && program.state === "active" && program.recurrence && program.cycle_state === "enrolling" ? (
                <View className="gap-2 rounded-2xl border border-seaGrey/20 p-4">
                  <Text className="text-sm text-seaGrey dark:text-radiantDawn">
                    Review cycle {program.cycle_number} · target {formatGrowKes(program.target_minor)} · starts {program.cycle_starts_at?.slice(0, 10)} · due {program.due_at.slice(0, 10)}
                  </Text>
                  <MobileButton
                    label="Confirm and schedule cycle"
                    loading={busyId === `schedule:${program.cycle_id}`}
                    disabled={busyId !== null || !program.cycle_id}
                    onPress={() => void scheduleCycle(program)}
                  />
                </View>
              ) : null}
              {session.audience === "admin" && program.extension_request_id ? (
                <View className="gap-3 rounded-2xl border border-seaGrey/20 p-4">
                  <Text className="text-sm font-semibold text-basaltBlack dark:text-ivory">Deadline extension request</Text>
                  <Text className="text-sm text-seaGrey dark:text-radiantDawn">New deadline: {program.extension_requested_due_at?.slice(0, 10)}</Text>
                  <Text className="text-sm text-seaGrey dark:text-radiantDawn">{program.extension_reason}</Text>
                  <View className="flex-row gap-3">
                    <View className="flex-1">
                      <MobileButton
                        label="Decline"
                        variant="secondary"
                        loading={busyId === `${program.extension_request_id}:decline`}
                        disabled={busyId !== null}
                        onPress={() => void decideExtension(program, "decline")}
                      />
                    </View>
                    <View className="flex-1">
                      <MobileButton
                        label="Approve deadline"
                        loading={busyId === `${program.extension_request_id}:approve`}
                        disabled={busyId !== null}
                        onPress={() => void decideExtension(program, "approve")}
                      />
                    </View>
                  </View>
                </View>
              ) : null}
              {session.audience === "admin" && program.state === "active" ? (
                <>
                  {program.program_type === "merry_go_round" && adminRounds[program.program_id] ? (
                    <View className="gap-2 rounded-2xl border border-seaGrey/20 p-4">
                      <Text className="text-sm font-semibold text-basaltBlack dark:text-ivory">Round {adminRounds[program.program_id]!.round_number ?? 1} · {adminRounds[program.program_id]!.round_state ?? adminRounds[program.program_id]!.cycle_state ?? "preparing"}</Text>
                      <Text className="text-sm text-seaGrey dark:text-radiantDawn">Recipient: {adminPeople.find((member) => member.membership_id === adminRounds[program.program_id]!.recipient_membership_id)?.display_name ?? "Not selected"}</Text>
                      <Text className="text-sm text-seaGrey dark:text-radiantDawn">Escrow target {formatGrowKes(adminRounds[program.program_id]!.target_minor ?? "0")} · collected {formatGrowKes(adminRounds[program.program_id]!.collected_minor ?? "0")}</Text>
                      {adminRounds[program.program_id]!.participants.map((participant) => <Text key={participant.membership_id} className="text-sm text-seaGrey dark:text-radiantDawn">{participant.position}. {adminPeople.find((member) => member.membership_id === participant.membership_id)?.display_name ?? "Member"}: paid {formatGrowKes(participant.paid_minor)}{participant.remaining_minor ? ` · remaining ${formatGrowKes(participant.remaining_minor)}` : ""}</Text>)}
                    </View>
                  ) : null}
                  {program.cycle_id ? (
                    <MobileButton
                      label="Reconcile escrow"
                      variant="secondary"
                      loading={busyId === `reconcile:${program.cycle_id}`}
                      disabled={busyId !== null}
                      onPress={() => void reconcileCycle(program)}
                    />
                  ) : null}
                  {program.cycle_id && BigInt(program.collected_minor) >= BigInt(program.target_minor) ? (
                    <MobileButton
                      label="Request goal payout"
                      loading={busyId === program.program_id}
                      disabled={busyId !== null}
                      onPress={() => void requestPayout(program)}
                    />
                  ) : null}
                  {program.cycle_id && BigInt(program.collected_minor) > 0n && BigInt(program.collected_minor) < BigInt(program.target_minor) ? (
                    <MobileButton
                      label="Request payer refunds"
                      variant="secondary"
                      loading={busyId === program.program_id}
                      disabled={busyId !== null}
                      onPress={() => confirmRefundRequest(program)}
                    />
                  ) : null}
                  {program.program_type !== "merry_go_round" ? <MobileButton
                    label={participants[program.program_id] ? "Refresh participation" : "Manage participation"}
                    loading={busyId === `participants:${program.program_id}`}
                    disabled={busyId !== null}
                    variant="secondary"
                    onPress={() => void loadParticipants(program.program_id)}
                  /> : null}
                  {program.program_type !== "merry_go_round" ? (participants[program.program_id] ?? []).map((participant) => {
                    const member = adminPeople.find((item) => item.membership_id === participant.membership_id);
                    return (
                      <View className="gap-2 border-t border-seaGrey/20 pt-3" key={participant.participation_id}>
                        <Text className="text-sm font-semibold text-basaltBlack dark:text-ivory">
                          {member?.display_name ?? "Member"} · {participant.state.replaceAll("_", " ")}
                        </Text>
                        {participant.state === "invited" ? (
                          <Text className="text-sm text-seaGrey dark:text-radiantDawn">Waiting for the member to accept.</Text>
                        ) : null}
                        {participant.state === "accepted" || participant.state === "requested" ? (
                          <>
                            <MobileField
                              label={`Assign amount to ${member?.display_name ?? "member"} (KES)`}
                              value={assignmentAmounts[participant.participation_id] ?? ""}
                              onChangeText={(value) => setAssignmentAmounts((current) => ({ ...current, [participant.participation_id]: value }))}
                              keyboardType="decimal-pad"
                              placeholder="0.00"
                            />
                            <MobileButton
                              label="Approve amount"
                              loading={busyId === participant.participation_id}
                              disabled={busyId !== null || !member}
                              onPress={() => void approveParticipant(program, participant)}
                            />
                          </>
                        ) : null}
                        {participant.state === "approved" && participant.assigned_minor ? (
                          <Text className="text-sm text-seaGrey dark:text-radiantDawn">Assigned {formatGrowKes(participant.assigned_minor)}</Text>
                        ) : null}
                      </View>
                    );
                  }) : null}
                  {(selectedRoundMembers[program.program_id] ?? []).length ? <View className="gap-2 border-t border-seaGrey/20 pt-3"><Text className="text-sm font-semibold text-basaltBlack dark:text-ivory">Recipient order</Text>{(selectedRoundMembers[program.program_id] ?? []).map((membershipId, index, ordered) => <View key={membershipId} className="flex-row items-center justify-between gap-2"><Text className="flex-1 text-sm text-seaGrey dark:text-radiantDawn">{index + 1}. {adminPeople.find((member) => member.membership_id === membershipId)?.display_name ?? "Member"}</Text>{index > 0 ? <MobileButton label="Move earlier" variant="secondary" onPress={() => setSelectedRoundMembers((current) => { const members = [...(current[program.program_id] ?? [])]; [members[index - 1], members[index]] = [members[index]!, members[index - 1]!]; return { ...current, [program.program_id]: members }; })} /> : null}{index < ordered.length - 1 ? <MobileButton label="Move later" variant="secondary" onPress={() => setSelectedRoundMembers((current) => { const members = [...(current[program.program_id] ?? [])]; [members[index], members[index + 1]] = [members[index + 1]!, members[index]!]; return { ...current, [program.program_id]: members }; })} /> : null}</View>)}</View> : null}
                  {program.program_type !== "merry_go_round" && participants[program.program_id]
                    ? adminPeople
                        .filter((member) =>
                          (program.scope_organization_id === member.cbo_id || program.scope_organization_id === member.group_id) &&
                          !(participants[program.program_id] ?? []).some((participant) => participant.membership_id === member.membership_id),
                        )
                        .slice(0, 10)
                        .map((member) => (
                          <MobileButton
                            key={member.membership_id}
                            label={`Invite ${member.display_name}`}
                            variant="secondary"
                            loading={busyId === `invite:${member.membership_id}`}
                            disabled={busyId !== null || !participants[program.program_id]}
                            onPress={() => void inviteParticipant(program, member.membership_id)}
                          />
                        ))
                    : null}
                  {workspaceKind === "cbo" && program.program_type === "organization_goal" ? (
                    <View className="gap-2 border-t border-seaGrey/20 pt-3">
                      <Text className="text-sm font-semibold text-basaltBlack dark:text-ivory">Child Group participation</Text>
                      <Text className="text-sm text-seaGrey dark:text-radiantDawn">Invite a Group to the goal. Its Group Leader must accept before its members can join.</Text>
                      {!participants[program.program_id] ? (
                        <MobileButton label="Load Group participation" variant="secondary" loading={busyId === `participants:${program.program_id}`} disabled={busyId !== null} onPress={() => void loadParticipants(program.program_id, true)} />
                      ) : null}
                      {adminOrganizations.filter((organization) => organization.kind === "group" && organization.parent_id === program.scope_organization_id).map((organization) => {
                        const participation = participants[program.program_id]?.find((row) => row.target_organization_id === organization.id);
                        return (
                          <View key={organization.id} className="flex-row items-center justify-between gap-2 rounded-xl border border-seaGrey/15 px-3 py-2">
                            <View className="flex-1">
                              <Text className="text-sm font-semibold text-basaltBlack dark:text-ivory">{organization.name}</Text>
                              {participation ? <Text className="text-xs capitalize text-seaGrey dark:text-radiantDawn">{participation.state.replaceAll("_", " ")}</Text> : null}
                            </View>
                            {!participation || participation.state === "declined" || participation.state === "removed" ? (
                              <MobileButton label="Invite" variant="secondary" loading={busyId === `organization-invite:${organization.id}`} disabled={busyId !== null} onPress={() => void inviteOrganization(program, organization.id)} />
                            ) : null}
                          </View>
                        );
                      })}
                      {adminOrganizations.every((organization) => organization.kind !== "group" || organization.parent_id !== program.scope_organization_id) ? <MobileNotice message="No active child Groups are available in this CBO scope." /> : null}
                    </View>
                  ) : null}
                  {program.program_type === "merry_go_round" && adminRounds[program.program_id]?.program_state === "paused" ? <View className="flex-row gap-3"><View className="flex-1"><MobileButton label="Restart rotation" loading={busyId === `restart:${program.program_id}`} disabled={busyId !== null} onPress={() => void changeMerryGoRoundState(program, "restart")} /></View><View className="flex-1"><MobileButton label="Stop rotation" variant="secondary" loading={busyId === `stop:${program.program_id}`} disabled={busyId !== null} onPress={() => void changeMerryGoRoundState(program, "stop")} /></View></View> : null}
                </>
              ) : null}
              {session.audience === "client" && (program.program_type === "merry_go_round" ? program.state === "proposed" : program.state === "active") && !program.participation_id ? (
                <MobileButton
                  label="Request to join"
                  loading={busyId === program.program_id}
                  disabled={busyId !== null}
                  onPress={() => void requestParticipation(program)}
                />
              ) : null}
              {session.audience === "admin" && program.program_type === "merry_go_round" && program.state === "paused" && adminRounds[program.program_id] ? (
                <View className="gap-3 rounded-2xl border border-seaGrey/20 p-4">
                  <Text className="text-sm font-semibold text-basaltBlack dark:text-ivory">Rotation paused · round {adminRounds[program.program_id]!.round_number ?? "complete"}</Text>
                  <Text className="text-sm text-seaGrey dark:text-radiantDawn">The prior round is terminal. Restart prepares the next scheduled turn; stop completes this program.</Text>
                  <View className="flex-row gap-3"><View className="flex-1"><MobileButton label="Restart rotation" loading={busyId === `restart:${program.program_id}`} disabled={busyId !== null} onPress={() => void changeMerryGoRoundState(program, "restart")} /></View><View className="flex-1"><MobileButton label="Stop rotation" variant="secondary" loading={busyId === `stop:${program.program_id}`} disabled={busyId !== null} onPress={() => void changeMerryGoRoundState(program, "stop")} /></View></View>
                </View>
              ) : null}
              {session.audience === "client" && program.program_type === "merry_go_round" && clientRounds[program.program_id] ? <View className="gap-1 rounded-2xl border border-seaGrey/20 p-4"><Text className="text-sm font-semibold text-basaltBlack dark:text-ivory">{clientRounds[program.program_id]!.round_number ? `Round ${clientRounds[program.program_id]!.round_number}` : "Rotation proposal"} · {clientRounds[program.program_id]!.program_state.replaceAll("_", " ")}</Text><Text className="text-sm text-seaGrey dark:text-radiantDawn">{clientRounds[program.program_id]!.recipient_membership_id ? `Current recipient: ${clientDirectory.find((member) => member.membership_id === clientRounds[program.program_id]!.recipient_membership_id)?.display_name ?? "Group member"}` : "Recipient order is confirmed when the Group Leader approves the roster."}</Text>{clientRounds[program.program_id]!.assigned_minor ? <Text className="text-sm text-seaGrey dark:text-radiantDawn">Your round amount {formatGrowKes(clientRounds[program.program_id]!.assigned_minor!)} · paid {formatGrowKes(clientRounds[program.program_id]!.paid_minor ?? "0")} · remaining {formatGrowKes(clientRounds[program.program_id]!.remaining_minor ?? "0")}</Text> : null}<Text className="text-sm text-seaGrey dark:text-radiantDawn">Group escrow {formatGrowKes(clientRounds[program.program_id]!.collected_minor ?? "0")} / {formatGrowKes(clientRounds[program.program_id]!.target_minor ?? "0")}</Text></View> : null}
              {session.audience === "client" && (program.state === "active" || program.program_type === "merry_go_round") && program.participation_state === "requested" ? (
                <MobileNotice message="Your request to join is waiting for Admin review." />
              ) : null}
              {session.audience === "client" && program.state === "active" && program.participation_state === "accepted" ? (
                <MobileNotice message="You accepted this invitation. An Admin must assign your amount before you contribute." />
              ) : null}
              {session.audience === "client" && program.extension_request_id ? (
                <MobileNotice message="Your deadline extension request is waiting for Admin review. Contributions are paused until it is decided." />
              ) : null}
              {session.audience === "client" && program.can_request_extension && program.cycle_id && !program.extension_request_id && (program.cycle_state === "active" || program.cycle_state === "expired") && BigInt(program.collected_minor) < BigInt(program.target_minor) ? (
                <View className="gap-3 rounded-2xl border border-seaGrey/20 p-4">
                  <Text className="text-sm font-semibold text-basaltBlack dark:text-ivory">Need more time?</Text>
                  <MobileField
                    label="New deadline (YYYY-MM-DD)"
                    value={extensionDates[program.cycle_id] ?? ""}
                    onChangeText={(value) => setExtensionDates((current) => ({ ...current, [program.cycle_id!]: value }))}
                    placeholder="2027-01-31"
                  />
                  <MobileField
                    label="Why is an extension needed?"
                    value={extensionReasons[program.cycle_id] ?? ""}
                    onChangeText={(value) => setExtensionReasons((current) => ({ ...current, [program.cycle_id!]: value }))}
                    maxLength={500}
                    multiline
                    placeholder="Briefly explain the change in circumstances"
                  />
                  <MobileButton
                    label="Request more time"
                    loading={busyId === `extension:${program.cycle_id}`}
                    disabled={busyId !== null}
                    variant="secondary"
                    onPress={() => void requestExtension(program)}
                  />
                </View>
              ) : null}
              {session.audience === "client" && program.state === "active" && program.cycle_state === "extension_requested" ? (
                <MobileNotice message={program.can_request_extension ? "Your deadline extension request is waiting for Admin review. Contributions are paused until it is decided." : "Contributions are temporarily paused while an Admin reviews a deadline request."} />
              ) : null}
              {session.audience === "client" && program.recurrence && program.cycle_id && program.cycle_participation_state === "enrolled" && (program.cycle_state === "enrolling" || program.cycle_state === "scheduled") && program.cycle_starts_at && new Date(program.cycle_starts_at) > new Date() ? (
                <View className="gap-2 rounded-2xl border border-seaGrey/20 p-4">
                  <Text className="text-sm text-seaGrey dark:text-radiantDawn">
                    Cycle {program.cycle_number} starts {program.cycle_starts_at.slice(0, 10)}. You can opt out before then.
                  </Text>
                  <MobileButton
                    label="Opt out of this cycle"
                    variant="secondary"
                    loading={busyId === `opt-out:${program.cycle_id}`}
                    disabled={busyId !== null}
                    onPress={() => void optOutCycle(program)}
                  />
                </View>
              ) : null}
              {session.audience === "client" && program.recurrence && program.cycle_state === "scheduled" && program.cycle_starts_at ? (
                <MobileNotice message={`Next cycle starts ${program.cycle_starts_at.slice(0, 10)}. Contributions open at that time.`} />
              ) : null}
              {session.audience === "client" && program.state === "active" && program.cycle_state === "active" && program.participation_id && program.participation_state === "approved" ? (
                <>
                  {program.cycle_assigned_minor ?? program.assigned_minor ? <Text className="text-sm text-seaGrey dark:text-radiantDawn">Assigned amount: {formatGrowKes(program.cycle_assigned_minor ?? program.assigned_minor!)}</Text> : null}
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
              {session.audience === "client" && program.program_type !== "merry_go_round" && program.state === "active" && clientDirectory.length > 0 ? (
                <View className="gap-2 border-t border-seaGrey/20 pt-3">
                  <Text className="text-sm font-semibold text-basaltBlack dark:text-ivory">Suggest a member to invite</Text>
                  {clientDirectory.slice(0, 10).map((member) => (
                    <MobileButton
                      key={member.membership_id}
                      label={`Suggest ${member.display_name}`}
                      variant="secondary"
                      disabled={busyId !== null || program.participation_state === "suggested"}
                      onPress={() => void suggestParticipant(program, member.membership_id)}
                    />
                  ))}
                </View>
              ) : null}
            </MobileSurface>
          ))}
        </>
      ) : null}
      {displayedPrograms.length === 0 && ((session.audience === "client" && selectedTab !== "invitations") || (adminCanManage && workspaceKind !== "branch" && selectedTab !== "invitations")) ? (
        <MobileNotice
          message={
            session.audience === "admin"
              ? "No goals are waiting for review in this workspace."
              : selectedTab === "rotations" ? "No merry-go-rounds are available yet." : "No community goals are active yet."
          }
        />
      ) : null}
    </View>
  );
}
