import type { GuaranteeProposal, GuaranteeView } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useRef, useState } from "react";
import { formatGrowKes, parseGrowKesMinor } from "./grow-money";
import { ConfirmGovernance, type GovernanceReview } from "./mgr-governance";
import { useMobileSession } from "./session";
import { SessionTextField as TextField } from "./session-activity";

type DraftInstallment = { key: number; due: string; amount: string };

export function MgrGuaranteeProposal({
  obligationId, revision, outstanding, onSubmitted,
}: {
  obligationId: string;
  revision: number;
  outstanding: string;
  onSubmitted: (result: GuaranteeView) => void;
}) {
  const { services } = useMobileSession();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<DraftInstallment[]>([{ key: 1, due: "", amount: "" }]);
  const [review, setReview] = useState<GovernanceReview>();
  const result = useRef<GuaranteeView | undefined>(undefined);
  const nextKey = useRef(2);
  const installments = rows.map((row) => ({ due_date: row.due.trim(), amount_minor: parseGrowKesMinor(row.amount) }));
  const principal = installments.reduce((sum, installment) => sum + BigInt(installment.amount_minor ?? "0"), 0n);
  const valid = principal > 0n && principal <= BigInt(outstanding) &&
    installments.every((item, index) =>
      item.amount_minor !== null && /^\d{4}-\d{2}-\d{2}$/.test(item.due_date) &&
      !item.due_date.startsWith("0000") &&
      new Date(`${item.due_date}T12:00:00Z`).toJSON()?.slice(0, 10) === item.due_date &&
      (index === 0 || (installments[index - 1]?.due_date ?? "") < item.due_date));

  function changeRow(key: number, change: Partial<Pick<DraftInstallment, "due" | "amount">>) {
    setRows((existing) => existing.map((row) => row.key === key ? { ...row, ...change } : row));
  }

  function start() {
    if (!valid) return;
    const body: GuaranteeProposal = {
      expected_revision: revision,
      principal_minor: String(principal),
      installments: installments.map((row) => ({ due_date: row.due_date, amount_minor: row.amount_minor ?? "" })),
    };
    setReview({
      title: "Propose a CBO guarantee",
      description: `Request ${formatGrowKes(String(principal))} in ${rows.length} scheduled installments. Executive and independent CBO Admin approval are required. You will review and accept the written agreement separately.`,
      submit: async () => { result.current = await services.mgrGuarantee.proposeForObligation(obligationId, body); },
    });
  }

  return (
    <Surface style={{ gap: 8 }}>
      {!open ? <Button variant="secondary" onPress={() => setOpen(true)}>Propose a CBO guarantee</Button> : (
        <>
          <NKText variant="label">Proposed repayment schedule</NKText>
          {rows.map((row, index) => (
            <Surface key={row.key} style={{ gap: 6 }}>
              <TextField label={`Installment ${index + 1} date (YYYY-MM-DD)`} value={row.due}
                onChangeText={(due) => changeRow(row.key, { due })} maxLength={10} />
              <TextField label={`Installment ${index + 1} amount in KES`} value={row.amount}
                onChangeText={(amount) => changeRow(row.key, { amount })} keyboardType="decimal-pad" />
              {rows.length > 1 ? (
                <Button variant="secondary" onPress={() => setRows((existing) => existing.filter((item) => item.key !== row.key))}>
                  Remove installment {index + 1}
                </Button>
              ) : null}
            </Surface>
          ))}
          <NKText>Total requested · {formatGrowKes(String(principal))}</NKText>
          {rows.length < 120 ? (
            <Button variant="secondary" onPress={() => {
              const key = nextKey.current++;
              setRows((existing) => [...existing, { key, due: "", amount: "" }]);
            }}>Add installment</Button>
          ) : null}
          <Button disabled={!valid} onPress={start}>Review guarantee request</Button>
          <Button variant="secondary" onPress={() => setOpen(false)}>Close request</Button>
        </>
      )}
      {review ? (
        <ConfirmGovernance review={review} close={() => setReview(undefined)} saved={() => {
          const submitted = result.current;
          result.current = undefined;
          setReview(undefined);
          if (submitted) onSubmitted(submitted);
        }} />
      ) : null}
    </Surface>
  );
}
