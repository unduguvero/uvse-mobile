import { ApiError } from "@undugu/api";
import type { LoanApplicationView, LoanCollateralPreview } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { useMobileSession } from "./session";

const APPLICATION_STATE: Record<LoanApplicationView["state"], string> = {
  draft: "Draft",
  security_pending: "Collateral review",
  review_pending: "Approval review",
  approved: "Approved",
  rejected: "Declined",
  cancelled: "Cancelled",
  expired: "Expired",
};

type FormatAmount = (minor: string) => string;

export function LoanApplications({ format }: { format: FormatAmount }) {
  const { audience, state } = useMobileSession();
  const selected = state.kind === "business" ? state.session : null;
  if (audience !== "client" || !selected?.membership_id) return null;
  return <MemberApplications key={selected.session_id} format={format} />;
}

function MemberApplications({ format }: { format: FormatAmount }) {
  const [open, setOpen] = useState(false);
  return (
    <Surface style={{ gap: 10 }}>
      <NKText variant="label">Loan applications</NKText>
      <Button variant="secondary" onPress={() => setOpen(true)}>View loan applications</Button>
      {open ? <ApplicationList format={format} close={() => setOpen(false)} /> : null}
    </Surface>
  );
}

function ApplicationList({ format, close }: { format: FormatAmount; close: () => void }) {
  const { services } = useMobileSession();
  const [applications, setApplications] = useState<LoanApplicationView[]>();
  const [selected, setSelected] = useState<LoanApplicationView | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setFailed(false);
    void services.finance.readLoanApplications().then(({ items }) => {
      if (active) setApplications(items);
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, [retry, services]);

  return (
    <BottomSheet visible title={selected ? "Collateral preview" : "Your loan applications"}
      size="large" onClose={close} footer={selected
        ? <Button variant="secondary" onPress={() => setSelected(null)}>Back to applications</Button>
        : <Button variant="secondary" onPress={close}>Close applications</Button>}
    >
      {selected ? <CollateralPreview key={selected.application_id} application={selected} format={format} /> : (
        <View style={{ gap: 12 }}>
          {failed ? (
            <View style={{ gap: 6 }}>
              <InlineAlert tone="danger" message="Your applications could not be loaded." />
              <Button variant="secondary" onPress={() => setRetry((value) => value + 1)}>Retry applications</Button>
            </View>
          ) : !applications ? <NKText tone="muted">Loading your applications…</NKText> : null}
          {applications?.length === 0 ? <NKText tone="muted">You have no loan applications yet.</NKText> : null}
          {applications?.map((application) => (
            <View key={application.application_id} style={{ gap: 6 }}>
              <NKText>{format(application.requested_principal_minor)} · {APPLICATION_STATE[application.state]}</NKText>
              <NKText variant="caption">Created {new Date(application.created_at).toLocaleDateString()}</NKText>
              {["draft", "security_pending", "review_pending"].includes(application.state) ? (
                <Button variant="secondary" onPress={() => setSelected(application)}>Preview share collateral</Button>
              ) : null}
            </View>
          ))}
        </View>
      )}
    </BottomSheet>
  );
}

function CollateralPreview({ application, format }: { application: LoanApplicationView; format: FormatAmount }) {
  const { services } = useMobileSession();
  const [preview, setPreview] = useState<LoanCollateralPreview>();
  const [error, setError] = useState<{ message: string; retryable: boolean }>();
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setError(undefined);
    void services.finance.readLoanCollateralPreview(application.application_id).then((result) => {
      if (active) setPreview(result);
    }).catch((failure: unknown) => {
      if (!active) return;
      if (failure instanceof ApiError && ["finance_share_capital_reconciliation_required", "finance_personal_savings_reconciliation_required", "finance_fixed_deposit_reconciliation_required", "finance_fixed_deposit_collateral_total_unavailable"].includes(failure.code)) {
        setError({ message: "Your collateral records need reconciliation before they can be valued.", retryable: true });
      } else if (failure instanceof ApiError && ["finance_loan_collateral_sandbox_unavailable", "finance_loan_application_unavailable"].includes(failure.code)) {
        setError({ message: "A share collateral preview is unavailable for this application.", retryable: false });
      } else {
        setError({ message: "Your share collateral estimate could not be loaded.", retryable: true });
      }
    });
    return () => { active = false; };
  }, [application.application_id, retry, services]);

  return (
    <View style={{ gap: 10 }}>
      <NKText variant="caption">Requested principal · {format(application.requested_principal_minor)}</NKText>
      {error ? <InlineAlert tone="danger" message={error.message} /> : null}
      {error?.retryable ? (
        <Button variant="secondary" onPress={() => setRetry((value) => value + 1)}>Retry collateral preview</Button>
      ) : null}
      {!error && !preview ? <NKText tone="muted">Loading your share capital…</NKText> : null}
      {preview ? (
        <>
          <NKText variant="label">Estimated share collateral · {format(preview.share_collateral_estimate_minor)}</NKText>
          <NKText>Branch share capital · {format(preview.share_capital_minor)}</NKText>
          <NKText variant="caption">{preview.whole_share_units} whole shares valued at {preview.share_factor_basis_points / 100}%</NKText>
          {preview.residual_minor !== "0" ? (
            <NKText variant="caption">Capital toward the next share · {format(preview.residual_minor)}</NKText>
          ) : null}
          <NKText variant="label">Personal savings estimate · {format(preview.savings_principal_estimate_minor)}</NKText>
          <NKText variant="label">Fixed deposit principal estimate · {format(preview.fixed_deposit_principal_estimate_minor)}</NKText>
          <NKText tone="muted">This estimate reserves no funds or shares.</NKText>
        </>
      ) : null}
    </View>
  );
}
