# CampusHub

[![CampusHub tests](https://github.com/visualdevops7355/CampusHub/actions/workflows/tests.yml/badge.svg)](https://github.com/visualdevops7355/CampusHub/actions/workflows/tests.yml)

**JavaScript · Node.js · SQLite · Cloudflare Workers · D1**

**[Open the live demo](https://campushub-visualdevops7355.insightfulcherry128.chatgpt.site/demo)** · [How it works](docs/ARCHITECTURE.md) · [Walkthrough](docs/QA.md)

Choose **Campus portal** to try all three roles with sample data. Changes in the public demo stay in your browser. Use fictional details only.

A full-stack college portal for Northfield College, a fictional campus in New Delhi. Follow an application from the public website to the admissions office, or complete an assignment from publication to grading.

![Northfield College homepage](docs/home.webp)

## Run locally

Use Node.js 24 or newer. The application uses built-in modules with no npm dependencies or external accounts. Extract the ZIP first if you downloaded an archive. Open a terminal in the folder containing package.json.

```sh
npm start
```

Open http://127.0.0.1:3000 and select **Campus portal**. Stop with Ctrl+C. On Windows you can also double-click Start-CampusHub.cmd after installing Node.js.

## Two-minute walkthrough

1. Click **Apply now** and register a fictional applicant using a sample email such as alex@example.test.
2. Enter **Admin → Applications** and shortlist the entry. Publish a notice and check the public homepage using the logo.
3. Choose **Faculty → Assignments**. Publish a question with a future due date.
4. Switch to **Student → Assignments**, submit an answer, then switch back to Faculty and grade it. The student sees the result and the answer becomes read-only.
5. Record or correct attendance for one subject and date. Review the updated percentage in the student workspace.

![Student workspace](docs/student.webp)

| Workspace | Features |
| --- | --- |
| Public | Programme eligibility and fees, admissions, calendar, notices and campus services |
| Student | Timetable, attendance history, assignment submission and results, downloadable text notes, printable fee statement, helpdesk |
| Faculty | Daily attendance, coursework, marks and resource publishing |
| Admin | Application review, fee receipts, public notices and ticket resolution |

## Portal features

![Dark mode](docs/dark.webp)

- Use the moon or sun control for light and dark mode. On a phone, open the navigation menu for theme and search. Reduced-motion preferences disable the entry and button animations.
- Use **Ctrl+K** to search pages, notices, programmes and available coursework. Download the January calendar as an ICS file.
- Use **Switch role** to choose a student record. Coursework and resources apply to the whole class. The grade report excludes ungraded submissions and counts a zero as a grade.
- Run `node scripts/build-preview.js` to generate a standalone HTML preview with fresh demo data. The preview uses local browser storage when available. It does not sync with the SQLite database. Calendar and assignment dates in the preview are based on its build date. Use the full server for ongoing work.
- For a guided walkthrough, try **Faculty → Assignments**, switch to **Student** for the same record, submit an answer, then save marks as Faculty and print the student's results.

## Implementation

- Vanilla JS renders hash-based views in public/app.js. CSS supports mobile layouts and printing. Assets work offline.
- Node HTTP serves a fixed set of files and a JSON API. GET /api/state returns the current workspace. POST /api/demo selects a sample role. Mutations have dedicated endpoints such as /api/submit and /api/grade.
- SQLite stores applications, notices, tasks, work, roll, resources, ledger and tickets. Student, subject and date identify an attendance record. Each student can have one submission per assignment. Grades, tickets and fee receipts are also scoped to the selected student.
- The first start seeds college.sqlite. Restarting preserves records and clears in-memory sessions. Use a different CAMPUS_DB path for a fresh dataset. PORT defaults to 3000. Dates use Indian Standard Time.
- Run `npm test` for integration tests with an isolated in-memory database. The included GitHub Actions workflow runs the same tests on pushes and pull requests.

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
