# features/profile

Account data, profile photo (tap the avatar), saved addresses (a new one starts from the CEP, which fills street, neighborhood and city; the user types the number and the complement. "Usar minha localização" takes the CEP from the phone, but a CEP ending in 000 is usually the whole city's, so the street's own CEP is looked up by its name; a CEP ViaCEP does not know is not offered and the user types it; one is the main address, whose city shows on the profile, changed only by tapping another in Editar perfil), notification preferences, becoming a professional, data export and account deletion.

The address picked at the top of the home screen (`useSelectedAddress`, kept on the phone) is only "where I am looking now": its city chooses the professionals shown and new orders start on it. It never changes the main address or the profile.
