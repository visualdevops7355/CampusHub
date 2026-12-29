# CampusHub institutional pilot

**Pre-deployment build for one academic cohort.** The public demo, local lab and hosted D1 workspace remain independent. This server starts with an empty SQLite database. It serves the same dashboard components, omits the fictional timetable, admissions and public role selector, and uses the four course subjects defined in core.js. All staff assigned to this cohort can access its students within their role. Separate cohorts need separate deployments or an additional authorization model.

## Provision a staging instance

Use Linux, Node.js 24+, one service identity, local durable storage and a private directory. The CLI reads an approved JSON array from standard input. Each record needs a unique uppercase college ID, unique verified email, display name, role and whole-rupee tuition amount. Staff amounts must be zero. The following example uses synthetic data only.

```sh
umask 077
mkdir -m 700 private
export CAMPUS_DB="$PWD/private/college.sqlite"
export CAMPUS_SOCKET="$PWD/private/portal.sock"
export CAMPUS_ORIGIN=https://college.example.invalid
node institutional/manage.js import <<'JSON'
[
  {"enrollment":"S001","name":"Demo Student","email":"student@example.invalid","role":"student","fee":18000},
  {"enrollment":"F001","name":"Demo Faculty","email":"faculty@example.invalid","role":"faculty","fee":0},
  {"enrollment":"A001","name":"Demo Admin","email":"admin@example.invalid","role":"admin","fee":0}
]
JSON
npm run institution
```

Import is insert-only and atomic. The registrar must verify identity and role before import. Keep real rosters and payment secrets out of source control. For revocation use `node institutional/manage.js disable S001` and revoke the SSO account. Reassignment and corrections require registrar review. Avoid reusing issued email addresses or enrollment numbers.

### Trusted gateway contract

The app only listens on the private Unix socket. A trusted HTTPS reverse proxy running with access to that socket must authenticate every browser request through the college identity provider, validate tokens and manage session expiration, MFA and logout. Terminate `/logout` at that gateway. Strip incoming identity headers and replace them using verified claims on every request.

| Header | Source |
| --- | --- |
| X-Campus-Subject | Stable subject scoped to the trusted issuer |
| X-Campus-Email | Verified institutional email |
| X-Campus-Verified | Literal true only for verified email |

Never expose the socket or let a browser set these values. At the proxy, limit requests per account and IP, cap bodies, preserve Origin and disable caching. Allow only POST /stripe/events without SSO for Stripe and preserve its original raw bytes and signature. This route independently verifies the event. Validate this setup in staging before admitting any student. An enrollment ID is a lookup field. Authentication comes from the gateway.

On first login, enter the registrar-issued ID. Activation binds the verified account to the subject. Staff can find a record by ID. Students can only access their own record. A staff member can publish assignments, record attendance or grade work as faculty. Admins can issue notices and resolve requests. No user can self-assign a role.

## Tuition

Payments default to off. Use a dedicated Stripe account or environment for this deployment. Supply credentials through the deployment secret manager. Never paste them into GitHub, logs or chat.

1. Configure PAYMENT_MODE=test with STRIPE_SECRET and STRIPE_WEBHOOK_SECRET from Stripe test mode. Register the HTTPS /stripe/events endpoint for checkout.session.completed and checkout.session.expired.
2. Run the [Stripe Checkout fulfillment walkthrough](https://docs.stripe.com/checkout/fulfillment) in staging. Verify success, decline, cancellation, retries and delayed callbacks. The browser redirect never posts a credit. Refresh Fees after webhook delivery.
3. Monitor webhook failures and pending orders. Checkout uses one idempotency key per pending order. After 23 hours unresolved orders require reconciliation with Stripe. A verified expiry releases the pending order. Never manually delete an unresolved order to permit a second charge.
4. Before live operation obtain merchant approval for INR card payments, institution approval for actual fee amounts and an approved process for settlements, refunds, disputes and receipts. Complete provider testing and reconciliation first. Use a separate clean live database and live webhook endpoint with their own secrets. Only live mode with ENABLE_LIVE_CHARGES=YES and the corresponding live credentials enables charges.

One tuition balance per student is supported. Refunds, chargebacks, partial payments and automated settlement reconciliation are outside this pilot. Keep charges disabled until the finance team owns those workflows. See [signed webhook delivery](https://docs.stripe.com/webhooks) and [idempotency](https://docs.stripe.com/api/idempotent_requests).

## Backup and restore

Back up to a new private path each time. The command prints the SHA-256 digest. Save it separately in trusted storage. Encrypt snapshots at rest, restrict access and keep off-site copies. The SQLite file contains personal data.

```sh
archive="$PWD/private/backup-$(date -u +%Y%m%dT%H%M%SZ).sqlite"
digest=$(node institutional/manage.js backup "$archive") || exit 1
CAMPUS_DB="$PWD/private/recovered.sqlite" node institutional/manage.js restore "$archive" "$digest"
```

Restore checks the digest, schema identifier, integrity and foreign keys and refuses to overwrite an existing database. Run recovery on an isolated host. Compare enrollment, ledger, orders and audit history to the source. Reconcile Stripe events and account revocations since the snapshot before cutover. Stop traffic, retain the old database, switch CAMPUS_DB to the verified restored copy and run read-only smoke checks before reopening writes. This procedure applies only to the institutional SQLite service. Schedule encrypted backups and define retention, recovery targets and drills with the college.

## Engineering checks

Run `npm test` and `npm run load` from the repository root. The original 200-client measurements below used the fetch transport (repeat with `npm run load -- --fetch`). The load script creates a temporary file and targets its own loopback server. It checks the student ID, balance, attendance count and persisted ticket writes. It never targets a deployed endpoint.

| Local synthetic run | Observed |
| --- | --- |
| Students / attendance rows | 10,000 / 200,000 |
| Concurrent clients / requests | 200 / 25,000 |
| State reads / ticket writes | 22,500 / 2,500 |
| Failed requests | 0 |
| Throughput | 1,384 requests/s |
| Median / p95 / p99 | 83 / 175 / 390 ms |

This single-machine run excludes TLS, SSO, actual payments, WAN latency, a populated course history and multiple app instances. Repeat under expected peak traffic in staging, including large classes, provider delays and storage failure. The synchronous database and unpaginated history need review before increasing capacity.

### Security review and release gates

Automated checks cover roster imports, disabled accounts, identity binding, origin checks, per-student isolation, role enforcement, payment replay, invalid event signatures, restore consistency and rejection of corrupted backups. Payment fixtures run offline. The UI checks use a minimal document stub. The Unix socket startup test is mandatory in Linux CI.

Outstanding gates are an independent security review, real gateway and merchant verification, browser acceptance tests, privacy and retention approval, monitoring and incident response, and an off-site recovery exercise on the intended infrastructure. Record a named owner and sign-off for each before admitting real users. See the [OWASP authorization checklist](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html).

## Scheduled encrypted recovery drills

The [service](../ops/campushub-backup.service) and [timer](../ops/campushub-backup.timer) are deployment templates for an institutional host. They are inactive in the public portfolio. Each run takes a consistent SQLite snapshot, encrypts it with AES-256-GCM, reads the encrypted artifact back, checks the recovered bytes and restores a trial database with integrity and foreign-key checks. A backup is published only after verification. The sealed archive contains sensitive records. Neither keys nor data belong in the repository.

1. Install the app under /srv/campushub with Node 24+ at /usr/bin/node. Use a dedicated campushub service account. Keep the database in private/ on an encrypted volume with space for three more database copies.
2. Use a key management system to provision a random 32-byte binary key at /etc/campushub/vault.key. Restrict access to the service credential mechanism. Escrow a recovery copy separately, record the key version, and retain older keys while their archives are retained. Never store a key beside a backup.
3. Provision a separate, protected backup mount at /mnt/campushub-backups with hard-link support. The job stops if the mount is missing. Configure external retention, independent replication and alerts for job failures, stale snapshots and low space. A host crash may leave temporary copies in private .campus-* directories. Inspect these only after confirming no job is running.
4. Review the units and adapt paths and schedule on the approved server. Run systemd-analyze verify on both units. Install them under /etc/systemd/system, reload systemd, run the service once and inspect the journal and archive. Enable the timer only after a successful manual recovery. The example runs daily at 02:00 UTC with up to five minutes of jitter.
5. For recovery, use the matching key via CAMPUS_KEY_FILE and a fresh CAMPUS_DB path on an isolated host. Run the following from the repository root with private environment variables already set.

```sh
node institutional/manage.js recover "$ARCHIVE_PATH"
```

Perform the separate financial and identity reconciliation described above. To run an individual backup with the same checks, use `node institutional/manage.js seal "$NEW_ARCHIVE_PATH"`. Existing destinations are preserved. The earlier plain backup commands are for controlled local drills only.

## Verification scope

The internal review covers code paths and synthetic data. It does not certify the security of any college's identity gateway, billing account or deployed network. The test suite checks activation and fee statement rendering with headless Chrome in GitHub Actions. Enrollment is submitted through the API in that smoke test. A full interactive walkthrough with institutional users is still needed.

## Larger synthetic workload and recovery results

Run `npm run load -- --large` from the repository root on an isolated machine. The fixture creates 50,000 synthetic accounts, 1,000,000 attendance entries and 400,000 graded submissions. Four hundred virtual clients each issue 250 operations. The mix is 90,000 state reads and 10,000 ticket writes. The timeout is 15 seconds, including waiting for a connection. The process exits with a failure code on any incorrect response, timeout, write-count discrepancy or restore count mismatch.

| Transport | Failed requests | Ticket rows | p95 | p99 |
| --- | ---: | ---: | ---: | ---: |
| Node fetch, default pool | 1,656 | 9,998 | 312 ms | 15,045 ms |
| Node HTTP, up to 400 sockets | 1,237 | 10,000 | 368 ms | 15,038 ms |
| Node HTTP, up to 128 sockets with client queue | 0 | 10,000 | 647 ms | 904 ms |

In the 128-socket run, all 100,000 requests completed in 103.22 seconds, about 969 requests/s. Median latency including queuing was 378 ms. The subsequent SQLite backup took 6.009 seconds. Recovery and count verification took 7.192 seconds. All five measured row counts matched. These results apply only to this workload and hardware.

The first run did not classify individual errors. The second recorded timeout errors. After the second run a SQLite backup took 4.652 seconds and a fresh restore with integrity and count checks took 6.694 seconds. All 50,000 people, 1,000,000 attendance entries, 400,000 submissions, 10,000 tickets and 10,000 audit events were present in the recovered database. These timings concern SQLite only. The encrypted archive round trip is covered separately by the automated tests.

Use `--large --fetch` for the original transport or `--large --unbounded` for one possible socket per client. The default HTTP agent limits open sockets to 128 and queues further work in the client. The client pool does not change the deployed server. These measurements do not establish a root cause or a production capacity guarantee. Verify limits, overload behavior, latency and error budgets with the intended reverse proxy and application hosted separately from the load generator before rollout.
