# modules/feedback

What people think of the app, from Perfil > Ajuda > Dar feedback.

- `POST /feedback` with `stars` (1 to 5) and an optional `comment` (up to 1000 characters), one per person every 24 hours (409 `feedback_too_soon` before that). Each one is kept.
- `GET /feedback/me`: `nextAt`, when the person can send another one, or null when they can now. The app says so instead of showing the form.

It is not public and not about a professional (that is `modules/reviews`). Only the admin site reads it, `GET /admin/feedback`. Deleting an account deletes what it sent. Someone who needs an answer writes to the support e-mail instead ("Falar com o suporte").
