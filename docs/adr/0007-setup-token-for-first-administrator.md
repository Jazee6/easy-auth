# Create the first Administrator with a setup token

A new Identity Domain has no Administrator, and the admin panel deliberately cannot grant that role (ADR-0004). The operator proves control of the deployment by entering its `SETUP_TOKEN` on `/setup`, which creates a new Account that is already verified and is an Administrator. Setup is available only while a token is configured and no Administrator exists.

Setup never promotes an existing Account. We rejected promoting the first registered Account, because open registration lets a visitor get there first, and promoting a configured email address, because a visitor can register that address with their own password before the operator verifies it and would then share the Administrator Account.

## Consequences

An operator whose email is already registered must use another address, or set the role directly in D1. Setup skips login email verification, since holding the token already proves more than access to the inbox. If every Administrator is removed in D1 while the token is still configured, setup becomes available again, so operators should remove the token after use.
