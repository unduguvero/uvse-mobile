import type { PrivateImage, WelfareProposalBeneficiary, WelfareProposalTerms } from "@undugu/api";
import type { WelfareFundProposalView, WelfareFundView } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert } from "@uvse/nativekit/components/feedback";
import { CheckboxField } from "@uvse/nativekit/components/inputs";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useEffect, useRef, useState } from "react";
import { AppState, View } from "react-native";
import { deadlineForDate } from "./grow-deadline";
import { formatGrowKes, parseGrowKesMinor } from "./grow-money";
import { createMobileIdempotencyKey } from "./idempotency";
import { pickPrivateDocument } from "./private-document";
import { PrivateFinanceEvidence } from "./private-finance-evidence";
import { useMobileSession } from "./session";
import { SessionTextField as TextField, SessionTOTPInput as TOTPInput } from "./session-activity";

const purposes = ["medical", "bereavement", "disaster", "education", "other"] as const;

function ProposalTerms({ terms }: { terms: WelfareFundProposalView | WelfareProposalTerms }) {
  return (
    <>
      <NKText>Purpose · {terms.purpose}</NKText>
      <NKText>Target · {formatGrowKes(terms.target_minor)}</NKText>
      <NKText>Deadline · {terms.closes_at.slice(0, 10)} at the end of the Nairobi calendar day</NKText>
      <NKText>{terms.allow_partial_before_target
        ? "A payout before target may be requested."
        : "Payout requests require the target to be met."}</NKText>
      <NKText>{terms.allow_residual_beneficiary_payout
        ? "After closure, residual funds may pay the same beneficiary if both reviewers approve."
        : "After closure, residual funds remain held for a case-specific decision."}</NKText>
      <NKText>Each payout requires independent CBO and Branch approval.</NKText>
    </>
  );
}

export function OpenWelfareProposal({ groupId, proposal, beneficiaryName, onOpened }: {
  groupId: string;
  proposal: WelfareFundProposalView;
  beneficiaryName?: string;
  onOpened: (fund: WelfareFundView) => void;
}) {
  const { services, proveBusinessTotp } = useMobileSession();
  const [review, setReview] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const request = useRef<AbortController | null>(null);
  const active = useRef(true);

  useEffect(() => {
    const listener = AppState.addEventListener("change", (state) => {
      active.current = state === "active";
      if (!active.current) setCode("");
    });
    return () => { request.current?.abort(); listener.remove(); };
  }, []);

  async function open() {
    if (request.current || !active.current || !/^\d{6}$/.test(code)) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError(undefined);
    try {
      if ((await proveBusinessTotp(code))?.verified !== true) {
        if (!controller.signal.aborted) setError("Authenticator verification could not be completed.");
        return;
      }
      if (controller.signal.aborted || !active.current) return;
      const fund = await services.welfareDiscovery.openAdminFund(groupId, proposal, controller.signal);
      if (!controller.signal.aborted) onOpened(fund);
    } catch {
      if (!controller.signal.aborted) {
        setError("Opening could not be confirmed. Check the proposal evidence and deadline, then retry this exact proposal.");
      }
    } finally {
      if (!controller.signal.aborted) {
        request.current = null;
        setCode("");
        setBusy(false);
      }
    }
  }

  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="subtitle">Welfare fund proposal</NKText>
      <NKText>Proposal reference · {proposal.proposal_id.slice(-8).toUpperCase()}</NKText>
      <NKText>Beneficiary · {beneficiaryName ?? proposal.beneficiary_membership_id.slice(-8).toUpperCase()}</NKText>
      <ProposalTerms terms={proposal} />
      <PrivateFinanceEvidence label="private proposal evidence" load={(signal) =>
        services.welfareDiscovery.readAdminProposalEvidence(groupId, proposal.proposal_id, signal)} />
      {review ? (
        <>
          <NKText>Opening the fund makes these terms available to eligible contributors.</NKText>
          <TOTPInput label="Authenticator code to open fund" value={code} onChange={setCode} length={6} disabled={busy} />
          <Button loading={busy} disabled={busy || code.length !== 6} onPress={() => void open()}>Confirm opening</Button>
          <Button variant="secondary" disabled={busy} onPress={() => { setCode(""); setReview(false); }}>Back to proposal</Button>
        </>
      ) : <Button variant="secondary" onPress={() => setReview(true)}>Review opening</Button>}
      {error ? <InlineAlert tone="danger" message={error} /> : null}
    </Surface>
  );
}

type ProposalReview = { terms: WelfareProposalTerms; key: string; name: string };
type BeneficiaryPage = { items: WelfareProposalBeneficiary[]; next_cursor: string | null };

export function WelfareFundSetup({ groupId, onChanged }: { groupId: string; onChanged: () => void }) {
  const { services, proveBusinessTotp } = useMobileSession();
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState<BeneficiaryPage>();
  const [beneficiary, setBeneficiary] = useState<WelfareProposalBeneficiary>();
  const [purpose, setPurpose] = useState<WelfareProposalTerms["purpose"]>("medical");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState("");
  const [partial, setPartial] = useState(false);
  const [residual, setResidual] = useState(false);
  const [hasEvidence, setHasEvidence] = useState(false);
  const [review, setReview] = useState<ProposalReview>();
  const [created, setCreated] = useState<WelfareFundProposalView>();
  const [opened, setOpened] = useState<WelfareFundView>();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string>();
  const request = useRef<AbortController | null>(null);
  const image = useRef<PrivateImage | null>(null);
  const attachment = useRef<{ evidence_id: string; evidence_sha256: string } | null>(null);
  const mounted = useRef(true);
  const active = useRef(true);
  const amountMinor = parseGrowKesMinor(amount);
  const closesAt = deadlineForDate(date);

  function eraseImage() {
    const body = image.current?.body;
    if (body instanceof ArrayBuffer) new Uint8Array(body).fill(0);
    image.current = null;
  }

  useEffect(() => {
    mounted.current = true;
    const listener = AppState.addEventListener("change", (state) => {
      active.current = state === "active";
      if (!active.current) setCode("");
    });
    return () => {
      mounted.current = false;
      request.current?.abort();
      eraseImage();
      listener.remove();
    };
  }, []);

  async function run(action: (signal: AbortSignal) => Promise<void>, failure: string) {
    if (request.current || !active.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError(undefined);
    try {
      await action(controller.signal);
    } catch {
      if (!controller.signal.aborted) setError(failure);
    } finally {
      if (!controller.signal.aborted) {
        request.current = null;
        setCode("");
        setBusy(false);
      }
    }
  }

  function loadBeneficiaries(cursor?: string) {
    return run(async (signal) => {
      if (!cursor && (await proveBusinessTotp(code))?.verified !== true) {
        if (!signal.aborted) setError("Authenticator verification could not be completed.");
        return;
      }
      if (signal.aborted || !active.current) return;
      const result = await services.welfareDiscovery.listAdminProposalBeneficiaries(groupId, cursor, signal);
      if (!signal.aborted) setPage(result);
    }, "The selected Group beneficiary list could not be loaded. Verify your assignment and try again.");
  }

  async function chooseImage() {
    if (busy || review) return;
    setBusy(true);
    setError(undefined);
    try {
      const file = await pickPrivateDocument();
      if (!file) return;
      if (!mounted.current) {
        if (file.body instanceof ArrayBuffer) new Uint8Array(file.body).fill(0);
        return;
      }
      eraseImage();
      image.current = file;
      attachment.current = null;
      setHasEvidence(true);
    } catch {
      if (mounted.current) setError("Choose a valid JPEG or PNG image up to 4 MiB.");
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  function beginReview() {
    if (!beneficiary || !amountMinor || !closesAt || Date.parse(closesAt) <= Date.now() || !image.current) return;
    setError(undefined);
    setReview({
      key: createMobileIdempotencyKey(), name: beneficiary.display_name,
      terms: {
        beneficiary_id: beneficiary.beneficiary_id, beneficiary_membership_id: beneficiary.beneficiary_membership_id,
        purpose, target_minor: amountMinor, closes_at: closesAt,
        allow_partial_before_target: partial, allow_residual_beneficiary_payout: residual,
      },
    });
  }

  function changeBeneficiary() {
    eraseImage();
    attachment.current = null;
    setHasEvidence(false);
    setReview(undefined);
    setBeneficiary(undefined);
  }

  async function submit() {
    if (!review || !/^\d{6}$/.test(code)) return;
    await run(async (signal) => {
      if ((await proveBusinessTotp(code))?.verified !== true) {
        if (!signal.aborted) setError("Authenticator verification could not be completed.");
        return;
      }
      if (signal.aborted || !active.current) return;
      if (!attachment.current && image.current) {
        const evidence = await services.welfareDiscovery.uploadAdminProposalEvidence(groupId, review.terms, image.current, review.key, signal);
        if (signal.aborted) return;
        attachment.current = { evidence_id: evidence.evidence_id, evidence_sha256: evidence.evidence_sha256 };
        eraseImage();
      }
      if (!attachment.current || !active.current) return;
      setSubmitted(true);
      const proposal = await services.welfareDiscovery.proposeAdminFund(
        groupId, { ...review.terms, ...attachment.current }, review.key, signal,
      );
      if (!signal.aborted) {
        setCreated(proposal);
        onChanged();
      }
    }, "The proposal could not be confirmed. Retry the exact reviewed proposal, or check it in Group welfare funds.");
  }

  function close() {
    eraseImage();
    attachment.current = null;
    setOpen(false);
    setPage(undefined);
    setBeneficiary(undefined);
    setPurpose("medical");
    setAmount("");
    setDate("");
    setPartial(false);
    setResidual(false);
    setHasEvidence(false);
    setReview(undefined);
    setCreated(undefined);
    setOpened(undefined);
    setCode("");
    setSubmitted(false);
    setError(undefined);
  }

  if (!open) return <Button variant="secondary" onPress={() => setOpen(true)}>Propose welfare fund</Button>;
  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="subtitle">Propose welfare fund</NKText>
      {opened ? <InlineAlert tone="success" message={opened.state === "open" ? "Welfare fund is open." : "The fund is closed."} />
        : created ? <OpenWelfareProposal groupId={groupId} proposal={created} beneficiaryName={review?.name} onOpened={(fund) => {
          setOpened(fund);
          onChanged();
        }} />
        : review ? (
          <>
            <NKText>Beneficiary · {review.name}</NKText>
            <ProposalTerms terms={review.terms} />
            <NKText>Private proposal evidence attached.</NKText>
            <TOTPInput label="Authenticator code for proposal" value={code} onChange={setCode} length={6} disabled={busy} />
            <Button loading={busy} disabled={busy || code.length !== 6} onPress={() => void submit()}>
              {submitted ? "Retry this proposal" : "Submit welfare proposal"}
            </Button>
            {!submitted ? <Button variant="secondary" disabled={busy} onPress={() => {
              setReview(undefined);
              setHasEvidence(image.current !== null);
              attachment.current = null;
              setCode("");
              setError(undefined);
            }}>Edit proposal</Button> : null}
          </>
        ) : beneficiary ? (
          <>
            <NKText>Beneficiary · {beneficiary.display_name}</NKText>
            <Button variant="secondary" disabled={busy} onPress={changeBeneficiary}>Change beneficiary</Button>
            <NKText variant="label">Purpose</NKText>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {purposes.map((value) => <Button key={value} variant={value === purpose ? "primary" : "secondary"}
                disabled={busy} onPress={() => setPurpose(value)}>{value}</Button>)}
            </View>
            <TextField label="Target in KES" aria-label="Target in KES" keyboardType="decimal-pad" value={amount}
              editable={!busy} onChangeText={setAmount} />
            <TextField label="Deadline (YYYY-MM-DD)" aria-label="Deadline (YYYY-MM-DD)"
              hint="The fund closes at the end of this day in Nairobi." value={date}
              editable={!busy} onChangeText={setDate} />
            <CheckboxField label="Allow payout requests before the target is met" checked={partial}
              disabled={busy} onChange={setPartial} />
            <CheckboxField label="Allow a case-specific residual payout to this beneficiary" checked={residual}
              disabled={busy} onChange={setResidual} />
            <Button variant="secondary" loading={busy} disabled={busy} onPress={() => void chooseImage()}>
              {hasEvidence ? "Replace proposal evidence image" : "Choose proposal evidence image"}
            </Button>
            <Button disabled={busy || !hasEvidence || !amountMinor || !closesAt || Date.parse(closesAt) <= Date.now()}
              onPress={beginReview}>Review welfare proposal</Button>
          </>
        ) : page ? (
          <>
            <NKText variant="label">Choose an active Group member as beneficiary</NKText>
            {page.items.length === 0 ? <NKText>No eligible beneficiaries are available in this Group.</NKText> : null}
            {page.items.map((item) => (
              <Button key={item.beneficiary_membership_id} variant="secondary" disabled={busy}
                onPress={() => setBeneficiary(item)}>{item.display_name}</Button>
            ))}
            {page.next_cursor ? <Button variant="secondary" disabled={busy}
              onPress={() => void loadBeneficiaries(page.next_cursor ?? undefined)}>Next beneficiaries</Button> : null}
            <Button variant="secondary" disabled={busy} onPress={() => { setPage(undefined); setCode(""); }}>
              Verify and reload beneficiaries
            </Button>
          </>
        ) : (
          <>
            <TOTPInput label="Authenticator code for beneficiaries" value={code} onChange={setCode} length={6} disabled={busy} />
            <Button disabled={busy || code.length !== 6} loading={busy} onPress={() => void loadBeneficiaries()}>
              Verify and load beneficiaries
            </Button>
          </>
        )}
      {error ? <InlineAlert tone="danger" message={error} /> : null}
      {(!submitted || created) && <Button variant="secondary" disabled={busy} onPress={close}>Close setup</Button>}
    </Surface>
  );
}
