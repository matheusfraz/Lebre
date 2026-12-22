/**
 * "Quero trabalhar no Lebre" on the welcome screen: kept here, not only in the route params, while the person
 * signs in and goes through the sign-up. When the e-mail code is accepted, the welcome, sign-in and code screens
 * become protected and Expo Router sends the app to the index route on its own, without the params, so a
 * `?pro=1` was lost there and the person ended on the home screen instead of the professional profile.
 * Lives as long as the app is open; cleared once the professional profile screen opens or the person signs out.
 */
let wantsToWork = false;

export const proIntent = {
  set: () => {
    wantsToWork = true;
  },
  has: () => wantsToWork,
  clear: () => {
    wantsToWork = false;
  },
};
