# Easy Auth

English ｜ [中文](./README.zh.md)

<img width="3588" height="1865" alt="Easy Auth interface preview" src="https://github.com/user-attachments/assets/40277e51-b2f9-4483-9288-b6a78c1e13b8" />

Easy Auth is a self-hosted unified identity entry point and OAuth 2.1 / OpenID Connect Authorization Server for Cloudflare.

Live Demo: <https://account.vuiki.com>

## Features

- Open or closed registration, login email verification, password reset, and Account Profile management
- Local password and Passkey Sign-in Methods, with optional GitHub and Google
- Explicit Linked Identity management without implicit account merging by matching email
- TOTP-based Two-Factor Authentication, Backup Codes, Trusted Devices, and an operations recovery procedure
- Account Session inspection, single-Session revocation, and all-Session revocation
- OAuth 2.1 / OpenID Connect Authorization Code flow, PKCE, refresh tokens, and authorization revocation
- Public and Confidential OAuth Clients with Web and Native Redirect URI management
- Per-application access lists that limit who can sign in to an application
- Unified sign-out: applications are told when an Account signs out or loses access
- English and Chinese interface and emails, following the application or the browser
- Administrator interfaces for Accounts, OAuth Clients, Management activity, and Security activity
- Cloudflare Turnstile, D1-backed rate limiting, and a deployment model designed for Cloudflare Free Tier

## Stack

- TanStack Start, React, and TanStack Router
- Better Auth, OAuth Provider, and Passkey
- Cloudflare Workers, D1, and Turnstile
- Drizzle ORM, Tailwind CSS, and shadcn/ui
- Resend, Bun, and TypeScript

## Deploy

You need a Cloudflare account, a [Resend](https://resend.com) account with a verified sending domain, and the hostname this instance will use. Decide on the hostname first: Passkeys stop working when it changes.

Create a managed [Turnstile](https://developers.cloudflare.com/turnstile/) widget for that hostname, then deploy with the button or from your machine.

### With the button

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/Jazee6/easy-auth)

Cloudflare copies the repository to your Git account, creates the D1 database, and asks for the values described in [Configuration](#configuration). Clear any optional value you do not use.

### From your machine

```bash
git clone https://github.com/Jazee6/easy-auth.git && cd easy-auth
bun install
bunx wrangler login
bunx wrangler d1 create easy-auth   # decline the offer to edit wrangler.jsonc
cp .dev.vars.example .production.vars
# Fill in .production.vars, then:
bun run deploy --secrets-file .production.vars
```

`bun run deploy` builds the app, applies database migrations, and deploys. The values stay in Cloudflare, so later deployments only need `bun run deploy`. Keep `.production.vars` private or delete it; Git ignores it.

### After the first deployment

1. In the Worker's **Settings > Domains & Routes**, add the hostname from `BETTER_AUTH_URL` as a custom domain. Skip this if you use the `workers.dev` address.
2. Open `<BETTER_AUTH_URL>/setup` and create the first Administrator with your `SETUP_TOKEN`. Then remove `SETUP_TOKEN` from the Worker's variables.
3. Add the rate limiting rule described in [Security and operations](#security-and-operations).
4. Review the Privacy Policy and Terms of Service pages for your deployment, in English and Chinese.

### Upgrade

Pull the new version, then run `bun install` and `bun run deploy`. If you deploy with Workers Builds, set its deploy command to `bun run deploy` so that migrations run too.

## Configuration

Set these values as Worker variables or secrets. [`.dev.vars.example`](./.dev.vars.example) lists all of them.

| Name                                       | Required | Purpose                                                                                           |
| ------------------------------------------ | -------- | ------------------------------------------------------------------------------------------------- |
| `BETTER_AUTH_URL`                          | Yes      | Public Easy Auth base URL                                                                         |
| `BETTER_AUTH_SECRET`                       | Yes      | Signing secret with at least 32 random characters                                                 |
| `RESEND_API_KEY`                           | Yes      | Resend API credential                                                                             |
| `EMAIL_FROM`                               | Yes      | Full verified sender identity, for example `Easy Auth <auth@example.com>`                         |
| `TURNSTILE_SITE_KEY`                       | Yes      | Turnstile widget site key; the `VITE_TURNSTILE_SITE_KEY` build variable still works as a fallback |
| `TURNSTILE_SECRET_KEY`                     | Yes      | Turnstile server verification key                                                                 |
| `SETUP_TOKEN`                              | Setup    | At least 32 characters; enables `/setup` until an Administrator exists                            |
| `REGISTRATION`                             | No       | `open` (default) or `closed`; closing it does not affect existing Accounts                        |
| `OPERATOR_NAME`, `OPERATOR_CONTACT`        | No       | Operator shown in the legal pages; the contact can be an email address or HTTPS URL               |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | No       | Set both to offer GitHub sign-in                                                                  |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | No       | Set both to offer Google sign-in                                                                  |

Register these callback URLs with the external identity providers you offer:

- GitHub: `<BETTER_AUTH_URL>/api/auth/callback/github`
- Google: `<BETTER_AUTH_URL>/api/auth/callback/google`

Before turning a provider off, make sure nobody relies on it alone: an Account whose only Sign-in Method is that provider can no longer sign in until it sets a password through password reset.

## Sign-out notifications

A Web application can end its own login when the Account signs out of Easy Auth. Set its **Sign-out notification URL** under **Admin → Clients**; it must be a public HTTPS address. Easy Auth follows [OpenID Connect Back-Channel Logout 1.0](https://openid.net/specs/openid-connect-backchannel-1_0.html) and sends a `POST` with a form field named `logout_token` when:

- a Session in which the Account used the application ends: sign-out, Session revocation, ban, password reset, or a Two-Factor Authentication change;
- the Account loses access to the application: it revokes the authorization, or the access list no longer includes it.

The application must:

1. Verify the JWT signature with `<BETTER_AUTH_URL>/api/auth/jwks`.
2. Check that `iss` is `<BETTER_AUTH_URL>/api/auth`, `aud` is its client ID, `iat` is recent, and `exp` has not passed.
3. Check that `events` contains `http://schemas.openid.net/event/backchannel-logout`, that there is no `nonce`, and that it has not seen this `jti` before.
4. End the local login whose ID token had the same `sid`. Without a `sid`, end every local login of `sub`.
5. Answer `200` or `204` within 5 seconds.

Each notification is sent once; failures appear only in the Worker logs, so keep a limited lifetime on local logins. Sessions that simply expire send nothing. Workers Free allows 50 outgoing requests per invocation, so restricting an application notifies at most 40 Accounts at a time.

## Develop

```bash
bun install
cp .dev.vars.example .dev.vars   # fill in the values; the file lists Turnstile test keys
bun run db:migrate:local
bun run dev
```

Create the first Administrator at `http://localhost:3000/setup`. To promote an existing Account instead, set its role in D1:

```bash
bunx wrangler d1 execute DB --local --command "UPDATE user SET role = 'admin' WHERE email = 'admin@example.com'"
```

## Security and operations

- Choose a stable `BETTER_AUTH_URL` before registering the first Passkey. Passkeys bind to that URL's hostname and origin; existing Passkeys stop working after a domain change.
- D1 rate limiting covers state-changing requests and Passkey sign-in options. To protect the Free Tier quota from floods of other `GET` requests, add a Cloudflare WAF rate limiting rule for `/api/auth/*`, for example 50 requests per 10 seconds per IP.
- Two-Factor Authentication Recovery is restricted to authorized operators; see [`docs/two-factor-recovery.md`](./docs/two-factor-recovery.md).
