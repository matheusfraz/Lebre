# src/lib

App clients and integrations:

- API HTTP client (sends the Supabase token on every call)
- Supabase SDK, used only for sign-in and signed photo uploads
- Socket.IO connection
- push notifications (Expo Push): registers this phone, removes it on sign-out, keeps quiet for the chat on screen and opens the right screen on a tap

`photo-picker.ts` has the gallery options for every uploaded photo: on iOS they ask for a JPEG (`Compatible`), since the picker otherwise returns an iPhone photo as HEIC, which Android cannot show.

`shrink-photo.ts` makes a JPEG of at most 1600 px on the longest side before every upload (`uploadPhoto`), because the Storage buckets refuse large files (2 MB for the profile photo, 5 MB for order photos). The shrunk JPEG is uploaded straight from its bytes (`saveAsync` with `base64`), never read back from the file: on Android that read could fail, and the upload then stored the error text as the photo. A local file that cannot be read stops the upload with an error. It needs the native code of `expo-image-manipulator`: a development build made before it was added sends the original photo, so make a new build.

`format.ts` has `personName`, `personFirstName` and `isDeleted`: every screen that shows another person goes through them, so someone who deleted the account reads "Conta excluída" everywhere (chat list and chat, services, orders, quotes, Trabalho, reviews).

