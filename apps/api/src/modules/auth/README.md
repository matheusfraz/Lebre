# modules/auth

Global guard that verifies the Supabase JWT locally (JWKS), creates the user on first access (with the sign-in e-mail) and loads roles (client, professional, admin). `@Public()` opens a route; `@Roles()` restricts it.
