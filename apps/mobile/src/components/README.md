# src/components

Reusable UI components shared by features (button, card, input, avatar, category chip, tab bar). They follow the Lebre look: purple and yellow, thick black borders and solid offset shadows.

`Avatar` takes `deleted` for a person who deleted the account: a gray square with a crossed-out person instead of initials. A photo that fails to load shows the initials instead, so the square is never empty.

`ConfirmModal` asks before an action the user may have tapped by mistake, such as signing out.

A text in a box as wide as itself (a label in a button, a pill, a link in a row) uses `FittedText`, not `AppText`: some Android phones draw bold text wider than it was measured, and the last word would disappear.

**Keyboard.** Every screen with a field goes inside `Screen`, or `KeyboardFit` when it has its own layout (the chat). Some Android phones shrink the window for the keyboard and others draw the keyboard over it, so `KeyboardFit` measures what is really covered and pads only that; never add a fixed keyboard padding. On Android, `Screen` also scrolls the focused field into view and moves the footer to the end of the content while typing. `useKeepAtTop` keeps a search field at the top so its results fit above the keyboard. iPhone keeps React Native's own `KeyboardAvoidingView`.
