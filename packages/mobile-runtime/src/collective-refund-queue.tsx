import type { CollectiveResidualQueue } from "@undugu/api";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useEffect, useState } from "react";
import { collectiveRefundStates, ResidualRefundCase } from "./collective-residual-refund";
import { useMobileSession } from "./session";
import { SessionTOTPInput as TOTPInput } from "./session-activity";

type WorkItem = Pick<CollectiveResidualQueue["items"][number], "goal_id" | "closeout_id" | "amount_minor" | "state">;
type QueuePage = { items: WorkItem[]; next_after: string | null };

export function CollectiveRefundQueue({ audience, format }: {
  audience: "client" | "admin";
  format: (minor: string) => string;
}) {
  const { services, proveBusinessTotp } = useMobileSession();
  const api = services.collectiveGovernance;
  const [open, setOpen] = useState(false);
  const [verified, setVerified] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [cursor, setCursor] = useState<string>();
  const [page, setPage] = useState<QueuePage>();
  const [selected, setSelected] = useState<WorkItem>();

  useEffect(() => {
    if (!verified || selected) return;
    const controller = new AbortController();
    setPage(undefined);
    void api.readResidualQueue(audience, cursor, controller.signal).then((value) => {
      if (!controller.signal.aborted) setPage(value);
    }).catch(() => {
      if (!controller.signal.aborted) {
        setError("Refund cases could not be confirmed in your current workspace. Verify again to reload.");
        setCursor(undefined);
        setVerified(false);
      }
    });
    return () => controller.abort();
  }, [api, audience, cursor, selected, verified]);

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

  return (
    <Surface style={{ gap: 8 }}>
      {!open ? <Button variant="secondary" onPress={() => setOpen(true)}>Review collective goal refunds</Button> : null}
      {open && !verified ? (
        <>
          <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
          <Button loading={busy} disabled={busy || code.length !== 6} onPress={() => void verify()}>Verify and load eligible refunds</Button>
        </>
      ) : null}
      {error ? <InlineAlert tone="warning" message={error} /> : null}
      {verified && !selected ? (
        <>
          {!page ? <StateCard state="loading" title="Loading eligible refunds" /> : null}
          {page?.items.length === 0 ? <StateCard state="empty" title="No collective refunds await your review" /> : null}
          {page?.items.map((item) => (
            <Surface key={item.closeout_id} style={{ gap: 6 }}>
              <NKText>{format(item.amount_minor)} · {collectiveRefundStates[item.state]}</NKText>
              <Button variant="secondary" onPress={() => setSelected(item)}>Review refund {item.closeout_id.slice(-8)}</Button>
            </Surface>
          ))}
          {page?.next_after ? <Button variant="secondary" onPress={() => setCursor(page.next_after ?? undefined)}>More refund cases</Button> : null}
        </>
      ) : null}
      {selected ? (
        <>
          <ResidualRefundCase key={selected.closeout_id} goalId={selected.goal_id} closeoutId={selected.closeout_id}
            audience={audience} format={format} startVerified />
          <Button variant="secondary" onPress={() => { setCursor(undefined); setSelected(undefined); }}>Back to eligible refunds</Button>
        </>
      ) : null}
    </Surface>
  );
}
