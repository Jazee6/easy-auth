# Application access belongs to the OAuth client

By default every Account in the Identity Domain can use every trusted application. The Administrator who owns an OAuth client can instead restrict it to an Application Access List of existing Accounts. The list is client configuration, so ADR-0003 applies: only the owner reads or changes it, and changes go to that owner's Management activity rather than to Security activity (ADR-0004). Administrators, including the owner, are not exempt from it.

Easy Auth answers only whether an Account may use an application. Roles and permissions inside the application stay with the application. An email address without an Account cannot be listed, because access would then go to whoever verifies that address first.

## Enforcement

Every check reads D1 and runs inside the OAuth provider's own callbacks: before consent, before a code is issued, and before any token is written for a code exchange or refresh. We rejected a hook on the authorize endpoint, because the provider resumes authorization internally after sign-in and consent and would bypass it. If the client of a request cannot be determined, the request is refused.

Removing an Account, or restricting a client, deletes the affected codes and tokens in the same batch as the change. It keeps the Application Authorization, since only the Account withdraws that decision, so restored access needs no new consent.

## Consequences

An owner can end another Account's access to that one application without any wider authority over the Account. ID tokens already delivered and the application's own session are outside Easy Auth's control. An exchange that passed its check just before a removal can still store an access token; it cannot be refreshed and expires within an hour. `access_mode` and `oauth_client_access` are Easy Auth's own additions, so they are absent from the schema that `auth:generate` produces.
