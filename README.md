# CampusHub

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

## Scope and privacy

This is a local portfolio demo with three sample BCA students, one faculty profile and one administrator. Anyone with local access can choose any role. Role selection is a simulator, not identity verification. Do not expose this server publicly or enter real records. Admissions and receipts are local simulations. No payment or email service is connected. The programme catalogue, timetable and calendar are sample content. The campus photograph is AI-generated.

Before institutional use, add verified accounts, per-student and course enrolment rules, protected audit logs, backups, privacy controls and deployment security review.

## Design references

The [SRCC](https://www.srcc.edu/) navigation informed the role and timetable structure. [IIT Bombay](https://www.iitb.ac.in/) inspired the public announcement and admission sections. CampusHub is independent of both institutions.
