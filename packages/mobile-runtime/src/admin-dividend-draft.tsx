import type { DividendDeclarationOption, DividendDeclarationOptionsPage, DividendDraftRequest, DividendPreview } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useEffect, useRef, useState } from "react";
import { parseGrowKesMinor } from "./grow-money";
import { createMobileIdempotencyKey } from "./idempotency";
import { ConfirmGovernance, type GovernanceReview } from "./mgr-governance";
import { CapitalEvidencePicker, type CapitalEvidenceRef } from "./private-capital-evidence";
import { SessionTextField as TextField } from "./session-activity";
import { useMobileSession } from "./session";

type Format = (minor: string) => string;

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

function nairobiInstant(day: string, time: string) {
  return validDate(day) && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)
    ? `${day}T${time}:00+03:00` : undefined;
}

function parseNonnegativeKes(value: string): string | null {
  return /^0+(?:\.0{1,2})?$/.test(value.trim()) ? "0" : parseGrowKesMinor(value);
}

export function AdminDividendDraft({ branchId, format, close, saved }: {
  branchId: string;
  format: Format;
  close: () => void;
  saved: () => void;
}) {
  const { services } = useMobileSession();
  const api = services.releaseAdminCapital;
  const [declarationId] = useState(createMobileIdempotencyKey);
  const [recordDay, setRecordDay] = useState("");
  const [recordTime, setRecordTime] = useState("");
  const [budgetText, setBudgetText] = useState("");
  const [parameters, setParameters] = useState<{ recordAt: string; gross: string }>();
  const [cursor, setCursor] = useState<string>();
  const [page, setPage] = useState<DividendDeclarationOptionsPage>();
  const [option, setOption] = useState<DividendDeclarationOption>();
  const [preview, setPreview] = useState<DividendPreview>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!parameters || option) return;
    const controller = new AbortController();
    setPage(undefined);
    setError(undefined);
    void api.listDividendOptions(branchId, parameters.recordAt, cursor, controller.signal).then((value) => {
      if (!controller.signal.aborted) setPage(value);
    }).catch(() => {
      if (!controller.signal.aborted) setError("Eligible issuer terms and a source wallet could not be confirmed.");
    });
    return () => controller.abort();
  }, [api, branchId, cursor, option, parameters]);

  useEffect(() => {
    if (!parameters || !option) return;
    const controller = new AbortController();
    setPreview(undefined);
    setError(undefined);
    void api.previewDividend(branchId, {
      declaration_id: declarationId, issuer_terms_id: option.issuer_terms_id,
      record_at: parameters.recordAt, gross_budget_minor: parameters.gross,
    }, controller.signal).then((value) => {
      if (!controller.signal.aborted) setPreview(value);
    }).catch(() => {
      if (!controller.signal.aborted) setError("The exact paid-up register and allocation could not be confirmed.");
    });
    return () => controller.abort();
  }, [api, branchId, declarationId, option, parameters]);

  const recordAt = nairobiInstant(recordDay, recordTime);
  const gross = parseGrowKesMinor(budgetText);

  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="label">Draft a dividend declaration</NKText>
      {!parameters ? (
        <>
          <TextField label="Record date (YYYY-MM-DD)" value={recordDay} onChangeText={setRecordDay} />
          <TextField label="Record time in Nairobi (HH:MM)" value={recordTime} onChangeText={setRecordTime} />
          <TextField label="Gross dividend budget in KES" value={budgetText} onChangeText={setBudgetText} keyboardType="decimal-pad" />
          <Button variant="secondary" disabled={!recordAt || !gross} onPress={() => {
            if (recordAt && gross) setParameters({ recordAt, gross });
          }}>Find eligible share classes</Button>
        </>
      ) : null}
      {parameters && !option ? (
        <>
          {!page && !error ? <StateCard state="loading" title="Loading eligible issuer terms" /> : null}
          {page?.items.length === 0 ? <StateCard state="empty" title="No payable issuer classes are available for this record date" /> : null}
          {page?.items.map((value) => (
            <Button key={value.issuer_terms_id} variant="secondary" onPress={() => setOption(value)}>
              {value.class_code} · Terms {value.issuer_terms_id.slice(-8)}
            </Button>
          ))}
          {page?.next_after ? <Button variant="secondary" onPress={() => setCursor(page.next_after ?? undefined)}>More share classes</Button> : null}
        </>
      ) : null}
      {option && !preview && !error ? <StateCard state="loading" title="Verifying paid-up holdings" /> : null}
      {option && preview && parameters ? (
        <DividendDraftTerms branchId={branchId} option={option} preview={preview}
          recordDay={recordDay} recordAt={parameters.recordAt} format={format} saved={saved} />
      ) : null}
      {error ? <InlineAlert tone="warning" message={error} /> : null}
      {parameters ? <Button variant="secondary" onPress={() => {
        setOption(undefined);
        setParameters(undefined);
        setCursor(undefined);
        setError(undefined);
      }}>Change record date or budget</Button> : null}
      <Button variant="secondary" onPress={close}>Back to dividend declarations</Button>
    </Surface>
  );
}

function DividendDraftTerms({ branchId, option, preview, recordDay, recordAt, format, saved }: {
  branchId: string;
  option: DividendDeclarationOption;
  preview: DividendPreview;
  recordDay: string;
  recordAt: string;
  format: Format;
  saved: () => void;
}) {
  const { services } = useMobileSession();
  const [startDay, setStartDay] = useState("");
  const [endDay, setEndDay] = useState("");
  const [expiresDay, setExpiresDay] = useState("");
  const [expiresTime, setExpiresTime] = useState("");
  const [surplus, setSurplus] = useState("");
  const [reserve, setReserve] = useState("");
  const [accounts, setAccounts] = useState<CapitalEvidenceRef>();
  const [resolution, setResolution] = useState<CapitalEvidenceRef>();
  const [withholdingPolicy, setWithholdingPolicy] = useState<CapitalEvidenceRef>();
  const [withholding, setWithholding] = useState<Record<string, string>>({});
  const [review, setReview] = useState<GovernanceReview>();
  const resultScope = { branchId, issuerTermsId: option.issuer_terms_id, caseId: preview.declaration_id };
  const expiresAt = nairobiInstant(expiresDay, expiresTime);
  const surplusMinor = parseGrowKesMinor(surplus);
  const reserveMinor = parseNonnegativeKes(reserve);
  const withheld = preview.items.map((row) => ({
    row, minor: parseNonnegativeKes(withholding[row.entitlement_id] ?? ""),
  }));
  const completeDeductions = withheld.every(({ row, minor }) => minor !== null && BigInt(minor) <= BigInt(row.gross_minor));
  const datesValid = validDate(startDay) && validDate(endDay) && startDay <= endDay && endDay <= recordDay
    && expiresAt !== undefined && Date.parse(expiresAt) > Math.max(Date.parse(recordAt), Date.now());
  const budgetValid = surplusMinor !== null && reserveMinor !== null && BigInt(surplusMinor) >= BigInt(preview.gross_budget_minor);
  const valid = datesValid && budgetValid && preview.items.length > 0 && completeDeductions
    && !!accounts && !!resolution && !!withholdingPolicy;

  function reviewDraft() {
    if (!valid || !accounts || !resolution || !withholdingPolicy || !expiresAt || surplusMinor === null || reserveMinor === null) return;
    const amounts = Object.fromEntries(withheld.map(({ row, minor }) => [row.entitlement_id, minor ?? "0"]));
    const totalWithheld = Object.values(amounts).reduce((total, value) => total + BigInt(value), 0n);
    const body: DividendDraftRequest = {
      declaration_id: preview.declaration_id, issuer_terms_id: option.issuer_terms_id,
      record_at: recordAt, gross_budget_minor: preview.gross_budget_minor, snapshot_sha256: preview.snapshot_sha256,
      source_wallet_id: option.source_wallet_id, period_starts_on: startDay, period_ends_on: endDay,
      payment_expires_at: expiresAt, distributable_surplus_minor: surplusMinor, issuer_reserve_floor_minor: reserveMinor,
      accounts_evidence_id: accounts.id, accounts_sha256: accounts.digest,
      resolution_evidence_id: resolution.id, resolution_sha256: resolution.digest,
      withholding_evidence_id: withholdingPolicy.id, withholding_sha256: withholdingPolicy.digest,
      withholding_by_entitlement: amounts,
    };
    setReview({
      title: "Record exact dividend declaration",
      description: `Gross ${format(preview.gross_budget_minor)} for ${preview.items.length} eligible holders, with ${format(totalWithheld.toString())} in withholding. Funding requires independent approval.`,
      submit: (key) => services.releaseAdminCapital.createDividendDraft(branchId, body, key),
    });
  }

  return (
    <Surface style={{ gap: 8 }}>
      <NKText>{option.class_code} · {preview.items.length} eligible holders · {format(preview.gross_budget_minor)} gross</NKText>
      <TextField label="Period start (YYYY-MM-DD)" value={startDay} onChangeText={setStartDay} />
      <TextField label="Period end (YYYY-MM-DD)" value={endDay} onChangeText={setEndDay} />
      <TextField label="Payment expiry date (YYYY-MM-DD)" value={expiresDay} onChangeText={setExpiresDay} />
      <TextField label="Payment expiry time in Nairobi (HH:MM)" value={expiresTime} onChangeText={setExpiresTime} />
      <TextField label="Audited distributable surplus in KES" value={surplus} onChangeText={setSurplus} keyboardType="decimal-pad" />
      <TextField label="Issuer reserve floor in KES" value={reserve} onChangeText={setReserve} keyboardType="decimal-pad" />
      <CapitalEvidencePicker scope={{ ...resultScope, purpose: "dividend_accounts" }} label="audited accounts" selected={accounts} onSelected={setAccounts} />
      <CapitalEvidencePicker scope={{ ...resultScope, purpose: "dividend_resolution" }} label="issuer resolution" selected={resolution} onSelected={setResolution} />
      <CapitalEvidencePicker scope={{ ...resultScope, purpose: "dividend_withholding" }} label="approved withholding record" selected={withholdingPolicy} onSelected={setWithholdingPolicy} />
      {withholdingPolicy && preview.items.length > 1 ? (
        <Button variant="secondary" onPress={() => setWithholding(Object.fromEntries(
          preview.items.map((item) => [item.entitlement_id, "0"]),
        ))}>Apply zero withholding to all entitlements</Button>
      ) : null}
      {preview.items.map((item) => (
        <Surface key={item.entitlement_id} style={{ gap: 5 }}>
          <NKText>{item.entitlement_id.slice(-8)} · {item.paid_up_units} shares · {format(item.gross_minor)} gross</NKText>
          <TextField label={`Withholding in KES for ${item.entitlement_id.slice(-8)}`}
            value={withholding[item.entitlement_id] ?? ""} keyboardType="decimal-pad"
            onChangeText={(value) => setWithholding((current) => ({ ...current, [item.entitlement_id]: value }))} />
        </Surface>
      ))}
      <Button variant="secondary" disabled={!valid} onPress={reviewDraft}>Review exact declaration</Button>
      {review ? <ConfirmGovernance review={review} close={() => setReview(undefined)} saved={saved} /> : null}
    </Surface>
  );
}
