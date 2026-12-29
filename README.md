# CampusHub

A college management portal that connects students, faculty and administrators. Follow an application from enquiry to shortlisting, or submit an assignment and see how a grade reaches the student dashboard.

[![CampusHub tests](https://github.com/visualdevops7355/CampusHub/actions/workflows/tests.yml/badge.svg)](https://github.com/visualdevops7355/CampusHub/actions/workflows/tests.yml) · **Node.js 24+** · JavaScript · SQLite · Cloudflare Workers · D1

**[Try CampusHub](https://campushub-visualdevops7355.insightfulcherry128.chatgpt.site/demo)**　|　[Architecture](docs/ARCHITECTURE.md)　|　[Test walkthrough](docs/QA.md)　|　[Download source](https://github.com/visualdevops7355/CampusHub/archive/refs/heads/main.zip)

<a href="https://campushub-visualdevops7355.insightfulcherry128.chatgpt.site/demo">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/dark.webp">
    <img src="docs/student.webp" alt="CampusHub student dashboard with attendance by subject, pending assignments and notices" width="100%">
  </picture>
</a>

### Try it in two minutes

The public demo works without an account. Choose **Campus portal**, select a sample student and keep that student selected as you switch roles. Changes stay in your browser.

1. **Faculty** · In Assignments, publish a question with a future deadline.
2. **Student** · Submit an answer to that question.
3. **Faculty** · Save a score, then switch to **Student → Results**. The grade appears and the answer becomes read-only.
4. **Admin** · Try a second workflow. Use **Apply now** on the homepage with a fictional email, then review the entry in **Applications**.

| Workspace | Features |
| --- | --- |
| Public | Programme eligibility and fees, admissions, calendar, notices and campus services |
| Student | Timetable, attendance history, assignment submission and results, downloadable text notes, printable fee statement, helpdesk |
| Faculty | Daily attendance, coursework, marks and resource publishing |
| Admin | Application review, fee receipts, public notices and ticket resolution |

<details>
<summary>View the college homepage</summary>

![Northfield College admissions, notices and campus calendar](docs/home.webp)

</details>

## Run locally

Use Node.js 24 or newer. The application uses built-in modules with no npm dependencies or external accounts. Extract the ZIP first if you downloaded an archive. Open a terminal in the folder containing package.json.

```sh
npm start
```

Open http://127.0.0.1:3000 and select **Campus portal**. Stop with Ctrl+C. On Windows you can also double-click Start-CampusHub.cmd after installing Node.js.

## Portal features

- Use the moon or sun control for light and dark mode. On a phone, open the navigation menu for theme and search. Reduced-motion preferences disable the entry and button animations.
- Use **Ctrl+K** to search pages, notices, programmes and available coursework. Download the January calendar as an ICS file.
- Use **Switch role** to choose a student record. Coursework and resources apply to the whole class. The grade report excludes ungraded submissions and counts a zero as a grade.
- Run `node scripts/build-preview.js` to generate a standalone HTML preview with fresh demo data. The preview uses local browser storage when available. It does not sync with the SQLite database. Calendar and assignment dates in the preview are based on its build date. Use the full server for ongoing work.

## How it works

[Trace an assignment through the code](docs/ARCHITECTURE.md) to see how the server validates roles, handles repeat submissions and locks graded answers.


- Vanilla JS renders hash-based views in public/app.js. CSS supports mobile layouts and printing. Assets work offline.
- Node HTTP serves a fixed set of files and a JSON API. GET /api/state returns the current workspace. POST /api/demo selects a sample role. Mutations have dedicated endpoints such as /api/submit and /api/grade.
- SQLite stores applications, notices, tasks, work, roll, resources, ledger and tickets. Student, subject and date identify an attendance record. Each student can have one submission per assignment. Grades, tickets and fee receipts are also scoped to the selected student.
- The first start seeds college.sqlite. Restarting preserves records and clears in-memory sessions. Use a different CAMPUS_DB path for a fresh dataset. PORT defaults to 3000. Dates use Indian Standard Time.
- Run `npm test` for integration tests with an isolated in-memory database. The included GitHub Actions workflow runs the same tests on pushes and pull requests.

## Institutional pilot

[Deployment and load results](docs/INSTITUTION.md) · [Internal review](docs/REVIEW.md) · [Integration tests](test/institution.test.js)

A separate Linux service supports registrar-approved activation behind college SSO, individual tuition balances and signed Stripe checkout events. It has its own SQLite database. Run `npm run load` for a synthetic workload. Real payments default to off. Institutional deployment and provider validation are pending.

## Access and deployment

| Mode | How to use | Data |
| --- | --- | --- |
| Public portfolio | Open the live demo above | Browser-local simulation with three fictional BCA students |
| Local practice | Run `npm start` | SQLite sample records and an open role selector |
| Password lab | Run `npm run protected` | Separate protected.sqlite database. Local terminal shows temporary credentials for five lab accounts on each launch. Keep this terminal private. |
| Hosted workspace | Use **Staff and owner sign-in** at the bottom of the demo | Site-managed ChatGPT identity and server-side roles. Assigned accounts use D1. Admin can download an activity and records backup. |

Run only one local server on a port at a time. The local modes bind to loopback. The campus image is AI-generated and the institution is fictional.

### Hosting notes

Run `node scripts/build-preview.js` then `node hosted/build.js` to generate the Worker entry in `worker/index.js`. Use the Sites managed identity gateway and D1 binding `DB`. Apply the schema in `hosted/schema.sql` followed by `hosted/payments.sql` once in order. Never deploy the Worker behind a gateway that trusts arbitrary client identity headers. The dev adapter is for anonymous preview only.

Configure secrets outside Git. Set `PORTAL_OWNER` to the owner account email. Optional `PORTAL_MEMBERS` maps lower-case verified email addresses to a student index (0–2) or the string `faculty`. No visitor can grant themselves a hosted role through the public sample selector.

The optional Stripe integration accepts only a test key in `STRIPE_TEST_KEY`. Test receipts are verified on return from checkout. It does not collect real fees. Optional `RESEND_KEY` and `MAIL_FROM` enable an owner-requested activity summary sent only to the signed-in owner. Provider calls are mocked in tests. Neither provider is required for the portfolio demo.

This educational project uses simulated enrolments. Do not use real student or payment records. Institutional use requires a verified roster, access review, retention controls, recovery testing and a separate operational review of billing, privacy and security.

## Design references

The [SRCC](https://www.srcc.edu/) navigation informed the role and timetable structure. [IIT Bombay](https://www.iitb.ac.in/) inspired the public announcement and admission sections. CampusHub is independent of both institutions.
