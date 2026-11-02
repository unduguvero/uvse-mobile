# Native Phase 3 verification

The prior legacy-backend Maestro scripts have been removed. They exercised
unavailable workspace, financial and profile features and are not evidence for
the independent API. No complete Phase 3 native journey has been run by these
new fixture-free instructions alone.

Use only a disposable FastAPI-owned database, approved test legal versions,
local invitation/verification email capture and test identities. The Phase 3 bootstrap creates pending authority only. A fresh database cannot
complete this end-to-end procedure until Phases 4–5 provide real activation and
business login. Creating invitations through the scoped Admin API requires
that real eligible business authority; never edit rows or mint a fake session
to bypass it. Isolated backend integration fixtures seed authority explicitly
to test consumption rules; those fixtures are not an operator bootstrap path.
The steps below are prepared device checks, not a claim that the missing
activation/login prerequisites exist. The mobile Admin workspace is unavailable.

1. Launch the matching Client or Admin app and open its Join screen.
2. Paste the 43-character invitation proof or audience-specific custom-scheme
   link whose fragment is `#proof=…`; verify case and `-`/`_` survive.
3. Resolve the invitation, enter matching passwords of 15–128 characters, read
   and explicitly accept both current documents, and create the account.
4. Request an email verification code, retrieve it privately from the local
   email capture, and verify it. Observe the profile/KYC/security pending screen;
   no home or admin workspace should open.
5. Restart the app and verify setup restoration. Sign out, then Resume setup
   with the invited account's credentials. Check wrong password, expired proof,
   stale legal document, incorrect/expired code and resend throttling errors.
6. Visit old financial, workspace, MFA/PIN, recovery, approval and deletion deep
   links; each must show an unavailable feature and make no business request.
7. Repeat for both audiences, themes, accessibility labels and screen sizes.
   A Client invitation or continuation must not work in Admin, or conversely.

Keep proofs, passwords, OTPs, addresses, full invitation URLs and bearer values
out of committed fixtures, screenshots and logs. If an automation tool records
runtime values, use private transient output and remove it after review.
Capture only blank-field or sanitized result states. Record actual device,
backend/mobile revisions, commands and outcome; label unexecuted work clearly.

Jest integration tests exercise both actual app audiences through the shared
runtime and mocked FastAPI HTTP boundary. They verify payloads, explicit legal
selection, idempotency headers, code confirmation, restricted navigation,
logout, stale-legal rejection and failed credential resume. They do not prove
SMTP delivery, native SecureStore behavior or production readiness.
