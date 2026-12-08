# features/auth

Sign-in and sign-up by phone with an SMS code (Supabase Auth). A number that already has an account goes straight in. A new account then goes through two more steps before the app opens: name and e-mail (`OnboardingScreen`), then the first address by CEP (`addresses/new?signup=1`), driven by `me.onboarded` in the root layout and the index route. The sign-up ends with an optional question, "Você também oferece serviços?" (`offer-services`): yes opens the professional profile form, "Agora não" opens the app (the profile keeps "Quero trabalhar no Lebre"). Who started from "Quero trabalhar no Lebre" on the welcome screen skips the question. Google and Apple sign-in are left for later (the App Store requires Apple whenever Google is offered).

In demo mode any number and the code 123456 work; the account is kept in AsyncStorage, so the same number goes straight in and another number is a new account (a client, until it becomes a professional).
