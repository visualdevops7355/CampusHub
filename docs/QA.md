# CampusHub acceptance checks

Use fictional records only. Start with a fresh database, or a new browser profile for the standalone preview. Use the same student record when switching between roles unless testing isolation.

| Area | Action | Expected outcome |
| --- | --- | --- |
| Calendar | Download the January calendar | An ICS file with four events opens in a calendar app |
| Search | Search BCA, choose a programme and apply | The corresponding admissions form opens |
| Admissions | Submit a sample email, switch to Admin and shortlist the entry | Application status changes to Shortlisted |
| Fees | Record ₹1,000 against the first student's initial balance | Balance becomes ₹16,000 |
| Notices | Publish a notice and use the logo to visit Home | The newest announcement appears first |
| Coursework | Publish a task, submit a student response, grade it 92 | Student Results shows 92/100 |
| Records | Switch to a second student | First student's marks and fees do not follow |
| Helpdesk | Open a ticket, reply as Admin | Student sees Resolved and the response |
| Resources | Add notes as Faculty, download as Student | Download contains the entered notes |
| Attendance | Correct an entry for the same subject and day | Percentage updates with no duplicate row |
| Mobile | Open each menu at widths of 360 and 768 pixels | Every workspace page opens without horizontal page overflow |
| Print | Open the results or fee print dialog | Navigation and controls are hidden |
| Theme | Toggle dark mode and reopen the app | Theme persists when browser storage is available |

The server integration suite uses a separate in-memory SQLite instance. Run it with `npm test`. The HTML simulator is separate from the server and uses the browser's own storage.
