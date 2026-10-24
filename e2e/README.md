# Native mobile E2E

The Maestro flows in `maestro/` exercise the Android Admin and Client apps
against the local Django API. They cover Admin sign-in, scoped Member invitation
creation, membership approval, plus a Client invitee's acceptance, verification
resend, email verification, profile completion, approval, and subsequent
sign-in. The Admin invitation flow is available from an assigned CBO Admin or
Group Leader workspace and uses that exact CBO or Group scope. Higher-level
Admin roles cannot issue Member invitations from a parent scope in the current
mobile app.

`client-verify-and-complete-onboarding.yaml` resumes at the email challenge when
an interrupted local run has already accepted the invitation, and
`client-resend-onboarding-code.yaml` exercises the resend action independently.
The continuous `client-invitation-onboarding.yaml` flow includes acceptance,
resend, verification, and profile completion in one Maestro run.

Run flows only against an isolated local development database and a local API.
The invitation token, passwords, OTPs, and identity values must be supplied at
runtime; never commit them, put them in evidence screenshots, or use production
accounts. Verification codes should be read from the local test database by the
authorized test operator and passed to Maestro as environment values. Follow
the private transient-output requirement below because Maestro serializes those
values into its local debug log.

Start an Android emulator and keep the Admin Metro dev server running while
testing a debug APK. From the `uvse-mobile` root, run
`pnpm --filter @undugu/admin-mobile dev` in a separate terminal and configure
the emulator's Metro port with `adb reverse tcp:8081 tcp:8081`. Then invoke the
flows with Maestro's `-e NAME=value` options. Supply verification codes at
runtime from the local E2E server's
configured `E2E_VERIFICATION_CODE` or the isolated test database; never hardcode
them in the flow. The Client invitation flow uses the
`undugu-client:///join?email=<url-encoded-email>&token=<invitation-token>` deep
link. Wait for the app's initial screen before opening this link so the cold
start does not race the invitation route.
The Admin approval flow requires the CBO Admin to be authorized for the CBO to
which the invitation was issued.

`admin-staff-invitation-onboarding.yaml` exercises the invited staff member's
journey in the Admin app: open a scoped-role invitation deep link, create the
account, verify email, complete the required profile, and confirm the resulting
workspace name and role. Supply the invitation URL, invitee identity, OTP, and
expected workspace labels only as runtime Maestro environment values. The
backend integration suite covers Foundation Admin, Branch Admin, CBO Admin,
and Group Leader invitation scopes; the Maestro flow can be repeated for each
role using a fresh invitation.

`admin-login.yaml` verifies Admin sign-in, the assigned workspace, all five
primary tabs in light and dark appearance modes, the notifications unavailable
state, and the target-specific workspace step-up prompt. Supply
`ADMIN_EXPECTED_WORKSPACE_NAME` and `ADMIN_EXPECTED_WORKSPACE_ROLE` at runtime
so the flow asserts the authenticated account's scope and role rather than only
the generic workspace screen. The flow stops at the switch challenge; a
successful switch requires a verified TOTP factor and must use a valid,
runtime-only authenticator code.

`client-login.yaml` verifies Client sign-in, all five primary tabs in light and
dark appearance modes, and the notifications unavailable state. It also opens
the first step of the local Daraja top-up sheet in both themes and closes it
without submitting a provider request.

`client-invitation-code-onboarding.yaml` and
`admin-staff-invitation-code-onboarding.yaml` exercise the email-code fallback
from the first-launch Invite entry point through verification and onboarding.
The invitation code, OTP, account details, and test identities are runtime-only
Maestro values. Codes are hashed in the backend database; use an isolated local
SMTP sink or another private test mail capture to obtain the emailed code, and
never capture the full message or place the code in screenshots or committed
files. Each flow completes email verification, clears the app's local state to
simulate an interrupted device journey, and re-enters the same email and code.
The backend sends a fresh onboarding verification code; completing it resumes
the saved profile step and finishes at the Member approval-pending or assigned
Admin workspace state.

Maestro includes `-e` values in its local debug output. For flows that pass
invitation links, passwords, or verification codes, direct `--debug-output` and
`--test-output-dir` to a private transient directory (preferably tmpfs), do not
upload or archive those files, and remove them immediately after the run. Do
not use the default `~/.maestro/tests` output for sensitive flows.

The identity, invitation, login, and approval flows include `takeScreenshot`
checkpoints for the blank-field and completed states. They are written beneath
Maestro's test-output directory; review each image for identity or code leakage
before copying it into `unduguip/evidence/screenshots/mobile/`. Capture both
light and dark themes and record role, state, device, source revision, and
verification result in the screenshot manifest. Do not promote screenshots
from failed or incomplete flows to evidence.

The current staged onboarding flows also accept both active legal documents at
invitation acceptance, exercise the profile-to-KYC-to-review path, and accept
the same exact document versions before final completion. Provide
`LEGAL_PRIVACY_ACCEPT_ACCESSIBILITY_LABEL` and
`LEGAL_TERMS_ACCEPT_ACCESSIBILITY_LABEL` at runtime; each value must exactly
match the current accessibility label exposed by the app, for example
`Accept <document title>, version <version>`. Use an isolated Sanity dataset
with approved, effective test-only legal documents. Seeded legal templates are
drafts and deliberately cannot be accepted by onboarding until an authorized
legal reviewer approves and publishes appropriate test versions.

For an Admin-created invitation followed by Client onboarding, run
`admin-create-member-invitation.yaml` with an authorized Admin account and a
test invitee email. Use a local-only email sender that captures the invitation
URL to a private runtime file so the token can be passed to the Client flow;
never print or persist that URL in repository files, screenshots, or logs.
