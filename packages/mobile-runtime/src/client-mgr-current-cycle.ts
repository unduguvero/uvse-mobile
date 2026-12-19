import type { MerryGoRoundClientStatus, ProgramView } from "@undugu/contracts";

export function isClientMgrPaymentEligible(
  program: ProgramView,
  status: MerryGoRoundClientStatus | undefined,
): boolean {
  if (!isClientMgrCurrentCycle(program, status)) return false;

  const remainingMinor = status.remaining_minor;
  if (!remainingMinor || !/^[0-9]+$/.test(remainingMinor)) return false;

  return BigInt(remainingMinor) > 0n;
}

export function isClientMgrCurrentCycle(
  program: ProgramView,
  status: MerryGoRoundClientStatus | undefined,
): status is MerryGoRoundClientStatus {
  if (!status || program.program_type !== "merry_go_round") return false;

  return (
    program.state === "active" &&
    status.program_id === program.program_id &&
    status.program_state === "active" &&
    program.participation_state === "approved" &&
    status.participation_state === "approved" &&
    Boolean(program.participation_id) &&
    program.cycle_participation_state === "enrolled" &&
    Boolean(program.cycle_id) &&
    program.cycle_state === "active" &&
    Number.isInteger(program.cycle_number) &&
    program.cycle_number === status.cycle_number &&
    status.cycle_state === "active" &&
    Number.isInteger(status.round_number) &&
    status.round_number! > 0 &&
    status.round_state === "collecting"
  );
}

export function isClientMgrNextCycle(
  program: ProgramView,
  status: MerryGoRoundClientStatus | undefined,
): boolean {
  return (
    program.program_type === "merry_go_round" &&
    Boolean(program.cycle_id) &&
    program.cycle_participation_state === "enrolled" &&
    (program.cycle_state === "enrolling" || program.cycle_state === "scheduled") &&
    Number.isInteger(program.cycle_number) &&
    (status?.cycle_number == null || program.cycle_number! > status.cycle_number)
  );
}
