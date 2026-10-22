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
runtime; never commit them, put them in screenshots or logs, or use production
accounts. Verification codes should be read from the local test database by the
authorized test operator and passed to Maestro as environment values.

Start an Android emulator, then invoke the flows with Maestro's `-e NAME=value`
options. Supply verification codes at runtime from the local E2E server's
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

For an Admin-created invitation followed by Client onboarding, run
`admin-create-member-invitation.yaml` with an authorized Admin account and a
test invitee email. Use a local-only email sender that captures the invitation
URL to a private runtime file so the token can be passed to the Client flow;
never print or persist that URL in repository files, screenshots, or logs.
