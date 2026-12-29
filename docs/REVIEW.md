# Institutional pilot engineering review

**Scope.** Internal review of the single-cohort SQLite service, synthetic data and offline payment events. This is a release checklist for an operator, not an independent security assessment. The public Worker has its own data store. This exercise does not cover real student records, provider accounts or an institutional network.

| Area | Evidence in this repository | Still requires an operator |
| --- | --- | --- |
| Enrollment | Roster imports reject duplicate entries atomically. Tests require the verified sign-in claim, exact registrar ID and an active record. Subject binding persists after activation. | Verify the actual identity provider, registrar process, alumni access removal and identity changes. |
| Authorization | Student, faculty and admin workflows have server-side checks. Student access is scoped to the assigned record. | Confirm that every assigned staff member is permitted to access the entire cohort. Check proxy trust boundaries, MFA, logout, timeouts and rate limits. |
| Payments | Checkout uses the stored balance. Duplicate delivery, incorrect amounts, event expiry, signature validation and disabled live configuration are tested using fixtures. | Obtain merchant approval and exercise the real provider sandbox. Check settlement, cancellation, dispute, refund and reconciliation procedures. |
| Recovery | SQLite restore compares tables on a small fixture and counts on the larger workload. Encrypted recovery rejects damaged archives and wrong keys and preserves existing destinations. | Approve retention, maintain isolated key escrow, monitor scheduled jobs and demonstrate recovery from a real off-site copy. |
| Availability | A repeatable local workload reports latency percentiles, errors and durable writes. | Resolve high-concurrency timeouts on the target infrastructure. Define service objectives, capacity alarms, queues and staffing. |
| Browser | Chrome renders the initial registration screen and the assigned balance, with payments disabled. | Test end-to-end on supported mobile and desktop browsers with accessible navigation and real SSO. |

## Evidence and procedures

- [Registration, role checks, payment fixtures and restore tests](../test/institution.test.js)
- [Encrypted archive tests](../test/vault.test.js)
- [Chrome smoke test](../test/college-browser.test.js)
- [Measured workload and startup procedure](INSTITUTION.md)
- [GitHub Actions history](https://github.com/visualdevops7355/CampusHub/actions/workflows/tests.yml)

Keep live charges disabled and production records outside the pilot until the college completes its review. In particular, a passing automated run alone cannot establish whether the gateway or the deployment environment has been configured correctly.
