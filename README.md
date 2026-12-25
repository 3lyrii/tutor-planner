# Tutor Planner (MVP)
Tutor Planner provides one central workspace for lesson scheduling, student management, and income tracking. By connecting these functions through a shared lesson record, the application reduces duplicate data entry and helps tutors understand their workload and financial performance.


## Choices made for the MVP
- Price is a fixed amount for the whole lesson, including group lessons.
- A series repeats until the end date, or for 26 weeks.
- Edits apply to one lesson, or to it and later scheduled ones (time, price, students; dates stay).
- Only completed lessons count as earned. Cancelled and skipped are reported separately.

## Not production ready
Data and accounts live in the browser's localStorage. Login only separates users on the screen and is NOT security
(FR-10, NFR-01 need a server). Don't enter real student data. No automated tests or backups.
