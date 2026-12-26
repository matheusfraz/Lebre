# notifications

The bell of the home screen (`NotificationBell`): how many notifications are new, and a panel that slides in from the right with the last 30 days (`GET /notifications`). A tap opens what the notification is about (`screenOf` in `src/lib/push.ts`, the same as tapping it on the phone). Closing the panel marks what was on it as seen. Chat messages stay out: the "Conversas" tab counts them.

A new notification type on the API needs its icon in `notification-style.ts` and, when it carries no order, service or chat, its screen in `screenOf`.
