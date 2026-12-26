# modules/jobs

Scheduled cycles with @nestjs/schedule: waves, deadlines, no-quote stages, reminders, services that end by themselves (booked day without the code, 3 days without the client's answer, 30 days under way), metrics, trial warnings and the push queue. Each cycle holds a Postgres advisory lock so only one instance runs it.
