import type { ProviderPayoutCost } from "@undugu/api";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useEffect, useState } from "react";
import { formatGrowKes } from "./grow-money";
import { ConfirmGovernance, type GovernanceReview } from "./mgr-governance";
import { useMobileSession } from "./session";
import { SessionTOTPInput as TOTPInput } from "./session-activity";

const statusText: Record<ProviderPayoutCost["state"], string> = {
  unreconciled: "Awaiting matched payout", pending_review: "Awaiting independent review", posted: "Expense posted",
};

export function ProviderPayoutCosts({ batchId, close }: { batchId: string; close: () => void }) {
  const { services, proveBusinessTotp } = useMobileSession();
  const api = services.finance;
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState<string>();
  const [costs, setCosts] = useState<ProviderPayoutCost[]>();
  const [review, setReview] = useState<GovernanceReview>();

  useEffect(() => {
    if (!verified) return;
    const controller = new AbortController();
    void api.readProviderPayoutCosts(batchId, controller.signal).then((value) => {
      if (!controller.signal.aborted) setCosts(value);
    }).catch(() => {
      if (!controller.signal.aborted) {
        setError("Payout costs could not be confirmed for this statement and workspace.");
        setVerified(false);
        setCosts(undefined);
      }
    });
    return () => controller.abort();
  }, [api, batchId, verified]);

  async function verify() {
    if (busy || !/^\d{6}$/.test(code)) return;
    setBusy(true);
    setError(undefined);
    try {
      if ((await proveBusinessTotp(code))?.verified !== true) throw new Error("Authenticator failed");
      setVerified(true);
    } catch {
      setError("Authenticator verification could not be completed.");
    } finally {
      setCode("");
      setBusy(false);
    }
  }

  function reviewCost(cost: ProviderPayoutCost) {
    if (!cost.can_post || cost.state !== "pending_review") return;
    setReview({
      title: "Confirm provider expense",
      description: `Post the exact ${formatGrowKes(cost.amount_minor)} provider charge on line ${cost.line_number}, payout receipt ending in ${cost.receipt_suffix}, to the provider expense account.`,
      submit: async (key) => {
        const receipt = await api.postProviderPayoutCost(batchId, cost, key);
        setCosts((current) => current?.map((item) => item.statement_line_id === receipt.statement_line_id ? receipt : item));
      },
    });
  }

  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="label">Payout provider costs</NKText>
      {!verified ? (
        <>
          <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
          <Button disabled={busy || code.length !== 6} loading={busy} onPress={() => void verify()}>Verify and load statement costs</Button>
        </>
      ) : null}
      {error ? <InlineAlert tone="warning" message={error} /> : null}
      {verified && !costs ? <StateCard state="loading" title="Loading exact statement costs" /> : null}
      {costs?.length === 0 ? <StateCard state="empty" title="No provider payout charges on this statement" /> : null}
      {costs?.map((cost) => (
        <Surface key={cost.statement_line_id} style={{ gap: 6 }}>
          <NKText>{formatGrowKes(cost.amount_minor)} · {statusText[cost.state]}</NKText>
          <NKText>Line {cost.line_number} · Receipt ending in {cost.receipt_suffix}</NKText>
          {cost.journal_batch_id ? <NKText variant="caption">Journal {cost.journal_batch_id.slice(-8)}</NKText> : null}
          {cost.can_post && cost.state === "pending_review" ? (
            <Button variant="secondary" onPress={() => reviewCost(cost)}>Review provider expense</Button>
          ) : null}
        </Surface>
      ))}
      <Button variant="secondary" onPress={close}>Back to statements</Button>
      {review ? <ConfirmGovernance review={review} close={() => setReview(undefined)} saved={() => setReview(undefined)} /> : null}
    </Surface>
  );
}
