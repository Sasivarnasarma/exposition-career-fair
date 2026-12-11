<div align="center">

<img src="public/images/brand/exposition-issue-22-email.png" alt="Exposition Issue 22" width="360" />

# Exposition Industrial Week

**Connecting university talent with the professional world.**

A standalone Industrial Week portal for candidates and the organising team.<br />
Built for Exposition Issue 22 at the University of Kelaniya, in collaboration with IEEE Sri Lanka.

![Next.js](https://img.shields.io/badge/Next.js-16-0c0c0c?logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169e1?logo=postgresql&logoColor=white)
![pnpm](https://img.shields.io/badge/pnpm-f69220?logo=pnpm&logoColor=black)

[Industrial Week](https://industrialweek.exposition.lk) · [Exposition](https://exposition.lk) · [Get started](#get-started) · [Configuration](#configuration) · [Deployment](#deployment)

</div>

---

## The experience

### For candidates

An accessible, responsive four-step form collects personal details, academic background and career preferences. Candidates review their information, complete a security check and receive a registration reference.

- Searchable university suggestions with free-text entry for unlisted institutions.
- Multiple career interests and opportunity types, with one first preference.
- Optional GPA, profile links and Industrial Week updates.
- Session-only draft recovery, inline validation and linked error summaries.
- Confirmation and verification emails with Exposition branding.
- A WhatsApp community action after successful registration.

Every registered participant can take part in an interview at Industrial Week. Employment is not guaranteed.

### For organisers

The protected workspace helps authorised organisers prepare for the event:

- View event statistics and registration breakdowns.
- Search, filter and review candidate records.
- Move registrations to the bin and restore them, comparing records when an email has been used again.
- Keep an audit record of deletion, restoration and conflict decisions; permanent deletion is restricted to the super administrator.
- Export filtered or event-wide CSV files.
- Review invitation and email-delivery status.
- Review the read-only activity log as a super administrator, with date, administrator, action and event filters, pagination and safe record details.
- Work with mobile card views, desktop tables and pagination.

Candidate details cannot be edited. Lifecycle actions are checked on the server, and bin records are excluded from active lists, dashboard totals and exports.

## Built with

| Layer            | Technology                                           |
| ---------------- | ---------------------------------------------------- |
| Application      | Next.js App Router, React, TypeScript                |
| Interface        | Tailwind CSS, Radix UI, Motion, Lucide               |
| Forms            | React Hook Form and Zod                              |
| Database         | PostgreSQL, Prisma and the pg adapter                |
| Authentication   | Better Auth with database-backed sessions            |
| Email            | Resend with a durable delivery queue                 |
| Abuse protection | Cloudflare Turnstile and database-backed rate limits |
| Hosting          | Vercel, with Supabase PostgreSQL                     |

The interface follows Exposition’s black, gold and ivory identity, using real previous-fair photography, responsive images, purposeful motion and reduced-motion support.

## Get started

### 1. Install dependencies

Use **Node.js 22.12+** and the **pnpm version pinned in `package.json`**.

```sh
pnpm install
cp .env.example .env.local
```

Fill in `.env.local` using the configuration reference below. Keep environment files and database certificates out of Git.

### 2. Prepare the database

Confirm that the connection points to the intended database before running these commands.

```sh
pnpm db:generate
pnpm db:validate
pnpm db:deploy
pnpm db:seed
```

Migrations create the schema. Seeding adds missing event and form catalogs without resetting existing operator settings. A newly seeded event starts with registration closed.

### 3. Provision the initial super administrator

After applying migrations, confirm the command is connected to the intended database, then run it in an interactive terminal:

```sh
pnpm admin:provision
```

Enter a display name, email address and password when prompted. The password is hidden and must contain **12–128 characters**. The command creates the initial active super-administrator account, hashes its password and records the provisioning action.

- Running it again for the same eligible account leaves its credentials unchanged.
- It does not promote an existing ordinary account or create another super administrator when one already exists.
- Operational scripts load `.env.local` and `.env`; explicitly supply production environment values when provisioning production. They do not automatically load `.env.production.local`.
- For secure automation, `pnpm admin:provision --stdin` accepts a JSON object with `name`, `email` and `password`. Keep credentials out of command arguments, shell history and tracked files.

Once provisioned, sign in at `/admin/login`. Use the organiser workspace to invite additional administrators.

### 4. Start development

```sh
pnpm dev
```

Open [localhost:3000](http://localhost:3000). The organiser sign-in page is at `/admin/login`.

## Configuration

Use [.env.example](.env.example) as the complete reference. Values prefixed with `NEXT_PUBLIC_` are public and embedded into browser bundles at build time. Rebuild after changing them.

| Area               | Environment variables                                                                   | Notes                                                                                  |
| ------------------ | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Application        | `NEXT_PUBLIC_APP_URL`, `BETTER_AUTH_URL`                                                | Use the canonical HTTPS origin in production.                                          |
| Database           | `DATABASE_URL`, `DIRECT_DATABASE_URL`, `DATABASE_POOL_MAX`                              | The direct/session URL is optional for migrations.                                     |
| Database TLS       | `DATABASE_CA_CERT`, `DATABASE_CA_CERT_FILE`                                             | Inline PEM takes precedence over a local file. Remote connections verify certificates. |
| Signing            | `BETTER_AUTH_SECRET`, `RATE_LIMIT_SECRET`, `REGISTRATION_RECEIPT_SECRET`                | Use separate random values of at least 32 characters.                                  |
| Turnstile          | `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `TURNSTILE_ALLOWED_HOSTNAMES` | Hostnames are comma-separated. Production rejects public test keys.                    |
| Registration       | `REGISTRATION_EVENT_ID`, `REGISTRATION_DEV_PREVIEW`                                     | Preview submission is development-only and still checks event availability.            |
| Email sender       | `RESEND_API_KEY`, `EMAIL_FROM`                                                          | Alternatively use `RESEND_FROM_EMAIL` and `FROM_NAME`. The sender must be verified.    |
| Email operations   | `EMAIL_DELIVERY_ENABLED`, `EMAIL_PAYLOAD_SECRET`, `CRON_SECRET`                         | Payload encryption requires exactly 64 hexadecimal characters.                         |
| Email branding     | `EMAIL_LOGO_URL`                                                                        | Optional PNG logo URL. Keep the WhatsApp icon in the same asset directory.             |
| Community          | `NEXT_PUBLIC_WHATSAPP_COMMUNITY_URL`                                                    | Enables the community action and candidate-email link.                                 |
| Local email checks | `EMAIL_TEST_RECIPIENT`                                                                  | Restricts non-production live delivery to an approved recipient.                       |
| Proxy integration  | `TRUSTED_CLIENT_IP_HEADER`                                                              | Leave unset until the hosting proxy is verified to replace this header.                |

<details>
<summary><strong>Certificate content, secrets and environment loading</strong></summary>

`DATABASE_CA_CERT` accepts the complete PEM certificate with actual line breaks or literal `\n` separators. Application connections use it directly; Prisma migration commands temporarily materialise it as a certificate file and clean it up on exit. Certificate verification remains enabled.

Generate a fresh random secret with:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Run the command separately for each signing secret. Its 64-character hexadecimal output also fits `EMAIL_PAYLOAD_SECRET`.

Do not rotate the email encryption key while queued messages still depend on it. Environments sharing a queue must use the same payload encryption key.

Next.js supports `.env.production.local` for local production builds. Hosted deployments use environment variables configured on the hosting platform. Standalone database and operational scripts load `.env.local` and `.env`; explicitly provide the target environment when operating against production.

</details>

## Registration and privacy

Submission requires an enabled site flag in `src/config/site.ts`, an open database event, a published privacy version and an unexpired event closing time, if set. The workspace’s event selector changes the viewed event; it does not create events or open registration.

- Email addresses are normalized and unique within an event. The same address can register for another edition.
- Repeated submissions with the same request key and normalized payload return the existing reference.
- Duplicate-email attempts direct candidates to the organisers for corrections.
- Accuracy and privacy confirmations are required. Event updates are optional, checked by default for new forms, and can be unchecked.
- Drafts stay in the current tab for up to 24 hours. Restoring a draft resets the mandatory confirmations. Challenge tokens are never stored in drafts.
- Signed receipt cookies are HTTP-only, secure in production and expire after 15 minutes.
- Candidate retention is **90 days after the event**. The organising team must carry out deletion and manage exports and provider backups; no automatic retention deletion is currently configured.

## Google Sheets sync

Google Sheets mirroring is optional and disabled by default. It uses signed Apps Script requests and a durable database queue. New registrations, verification and deletion/restoration changes sync one way; Google Sheets edits do not update the app. See the [Google Sheets setup and recovery guide](integrations/google-sheets/README.md). Admins can review delivery status and retry failed jobs; only the super administrator can import existing event registrations. The private sheet and any downloads follow the event retention policy.

## Telegram registration alerts

1. Create a bot with [BotFather](https://t.me/BotFather). Add it to a private group for authorised organisers and give it permission to send messages.
2. Send a command addressed to the bot in the group. Use the Bot API's [getUpdates method](https://core.telegram.org/bots/api#getupdates) to find the negative `message.chat.id` for that group. Keep the token private.
3. Before enabling live alerts, update the registration privacy notice to cover Telegram and apply the event's retention period to the group messages.
4. Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` in the Vercel Production environment. Set `TELEGRAM_NOTIFICATIONS_ENABLED=true` and redeploy. For local testing, use a separate private test group and dummy registrations.

Each new registration triggers one delivery attempt after the registration response. The message contains the candidate's name, institution, degree, graduation year, first preference, reference and a link to the signed-in admin record. Vercel Preview deployments skip Telegram delivery. The application logs Telegram delivery failures and continues processing registrations.

## Email delivery

Registration data, consent and confirmation-email work are saved in one transaction. The request schedules an immediate delivery attempt after returning its response, so temporary email failures do not undo a saved registration.

Vercel Hobby’s daily recovery cron calls the protected `/api/internal/email-jobs` endpoint. It recovers queued work; it is not required for the initial send. Daily recovery may delay retries during an outage.

| Message                   | Purpose                                       | Link lifetime |
| ------------------------- | --------------------------------------------- | ------------- |
| Registration confirmation | Registration reference and email verification | 48 hours      |
| Candidate verification    | A fresh verification link                     | 48 hours      |
| Organiser invitation      | Create an ordinary administrator account      | 48 hours      |
| Password reset            | Recover an organiser account                  | 1 hour        |

Links are single-use. Delivery status **Sent** means accepted by the email provider, not confirmed inbox delivery. Candidate verification is recorded separately.

```sh
pnpm email:preview  # Generate placeholder HTML and plaintext locally
pnpm email:work     # Process a bounded batch of queued messages
```

The queue uses encrypted payloads, leased work, bounded retries and stable provider idempotency keys. Preview deployments never drain it. Failed deliveries require an explicitly fresh request after terminal failure.

## Development commands

| Command                             | Purpose                                                      |
| ----------------------------------- | ------------------------------------------------------------ |
| `pnpm check`                        | Formatting, lint and TypeScript checks                       |
| `pnpm check:ci`                     | Code checks, Prisma validation, tests and production build   |
| `pnpm test`                         | Automated validation, security and disposable database tests |
| `pnpm build` / `pnpm start`         | Build and serve the production application                   |
| `pnpm format` / `pnpm format:check` | Apply or verify formatting                                   |
| `pnpm lint` / `pnpm lint:fix`       | Check or fix lint issues; warnings fail validation           |
| `pnpm db:check`                     | Verify database connectivity without exposing credentials    |
| `pnpm db:migrate`                   | Create and apply migrations during development               |
| `pnpm assets:report`                | Report image, font and compiled asset sizes                  |
| `pnpm audit:security`               | Check dependency advisories                                  |

<details>
<summary><strong>Integration verification</strong></summary>

The `db:verify`, `auth:verify`, `registration:verify`, `admin:verify`, `email:verify` and `http:verify` commands require `DATABASE_TEST_MODE=dedicated-development` and an appropriate disposable development database. Some also require the official Turnstile development keys. Do not run them against live candidate data.

These checks create scoped fixtures and clean them up. The HTTP verifier starts its own loopback server and disables email delivery. `pnpm turnstile:verify` checks the official test-key behaviours. `pnpm email:test` is a separate, explicit live-send command restricted to the configured test recipient outside production.

Use `EXPOSITION_QA=true` for an isolated `.next-qa` development cache. Its optional Web Vitals output contains recognized metric names and numeric values only; development timings are not production performance scores.

</details>

## Deployment

1. Import the project into Vercel using the **Next.js** framework preset and `pnpm build`.
2. Configure production environment values, verified sender DNS, the canonical domain and real Turnstile keys with the production hostname allowed.
3. Run reviewed migrations against the intended production database and confirm authorised organiser access.
4. Verify registration, email verification, admin permissions, invitations, CSV export, community links and email recovery on the deployed site.
5. Confirm backups, restoration, monitoring, event details and organiser ownership of retention and support.

Vercel builds use `.next`. Local production builds use `.next-production` so an active development server can retain its cache. The deployment includes a daily email recovery cron in [vercel.json](vercel.json).

### Visitor analytics

Vercel Web Analytics records public page views on production deployments only. Enable Web Analytics in the Vercel project, deploy, then visit a public page to check collection. Administrator and unknown routes are excluded; tracked page URLs omit query strings and fragments. No custom events or candidate form values are sent. Local development and preview deployments do not load the analytics component.

### Search and sharing

The canonical origin is [industrialweek.exposition.lk](https://industrialweek.exposition.lk). Public pages include canonical URLs, Open Graph and Twitter metadata, a branded 1200×630 share image, a favicon and device icons.

- `/sitemap.xml` lists the homepage and Privacy Notice.
- `/robots.txt` provides crawl guidance; it does not replace access control.
- Registration, receipt, verification and organiser pages retain `noindex` protection.
- Development and Vercel preview environments disable indexing and publish an empty sitemap.
- Search Console ownership verification and sitemap submission require the organiser’s account access.
- Event rich-result markup awaits a confirmed date and venue.

## Project structure

```text
src/
  app/            Public pages, organiser routes, APIs and metadata
  components/     Shared UI, registration, workspace and email-verification screens
  config/         Event identity, privacy, security headers and SEO
  server/         Authentication, persistence, exports, email and abuse controls
  shared/         Validation schemas, normalization and form contracts
  assets/         Optimized previous-fair photographs
prisma/           Database schema, versioned migrations and seed catalogs
public/           Brand artwork, email images and social assets
scripts/          Provisioning, verification and operational commands
tests/            Automated regression coverage
```

## Security model

Validation runs on the server as well as in the browser. The application combines bounded JSON requests, strict schemas, database integrity constraints, parameterized queries, role-based access, Turnstile and shared rate limits. Administrator permissions are checked server-side; disabling an account revokes its sessions.

Candidate pages and APIs use private caching controls. CSV exports neutralize spreadsheet formulas and are audited. Email HTML escapes user-controlled text; account links are protected in storage.

The Content Security Policy accommodates Next.js Cache Components, Motion and Turnstile. It allows inline scripts and styles, while production blocks eval. This is a baseline policy; browser, accessibility, production-performance and live-integration checks remain part of release acceptance.

---

<div align="center">

**Exposition Industrial Week · Issue 22**<br />
Organised by the Industrial Management Science Students’ Association, University of Kelaniya.<br />
In collaboration with IEEE Sri Lanka.

Developed by [Sasivarnasarma](https://github.com/Sasivarnasarma).

</div>
