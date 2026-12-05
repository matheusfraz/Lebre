# modules/auth

Global guard that verifies the Supabase JWT locally (JWKS), creates the user on first access and loads roles (client, professional, admin). `@Public()` opens a route; `@Roles()` restricts it.
