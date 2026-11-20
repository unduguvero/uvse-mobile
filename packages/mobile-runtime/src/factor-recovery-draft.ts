let emailForRecovery: string | null = null;

export function setFactorRecoveryEmail(email: string): void {
  emailForRecovery = email.trim();
}

export function getFactorRecoveryEmail(): string | null {
  return emailForRecovery;
}

export function clearFactorRecoveryEmail(): void {
  emailForRecovery = null;
}
