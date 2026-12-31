# src/components

Reusable UI components shared by features (button, card, input, avatar, category chip, tab bar). They follow the Lebre look: white cards without an outline over a soft lavender graph paper, purple and yellow. The black outline with the solid shadow is the signature of the brand and stays on a few things only: the hare, the round categories, the cards of `TabCards`, the photo and the first card of a profile (`ProfilePhoto`, `ProfileCard`), my photo on the home screen and the yellow action of a screen (`Button` primary, or a `Sticker` with `outlined`).

`Avatar` takes `deleted` for a person who deleted the account: a gray square with a crossed-out person instead of initials. A photo that fails to load shows the initials instead, so the square is never empty.

**Main tabs.** `TabPage` is the frame of the five tabs: the top in the color of the page (`theme/pages.ts`), its hare peeking from behind the first card (`PageHare`), saying in a balloon what to do on an empty page (`HareSpeech`), with lines under the title that say what is there (`SummaryPill`), over the same graph paper as every screen. The first child is the card that goes over the edge of the top, such as `TabCards`, which switches between the lists of a page. Inner screens use `Screen` with `Header`.

**One order.** `StepsPage` is the frame of everything about one order, from the request to the finished service: a thin purple top with the category and the four steps, the current one in yellow (coral when the order stopped there). `PersonRow` is who is on the other side, with the price. `ServiceDay` is the day and hour of a service, as a leaf of a calendar. The action that moves the order on is purple (`secondary`: choose, accept, review), the ones beside it are white (`outline`: refuse, call, talk) and cancelling is red text (`danger`).

**One strong thing per page.** The soft shadow says "this is what matters here": give it to the first card and to what waits for an answer. Everything else is a `Sticker` with `shadow={false}`, and things of the same kind go together in a `ListCard`, one `ListRow` each, not in a card each. A category in a list is a `CategoryCircle`, the lilac circle of the home screen.

**Movement.** It answers a tap or shows what changed, never decorates. `Tappable` is a button or card that gives way under the finger and springs back: use it instead of `Pressable` around a card. The yellow bubble of `TabBar` slides to the tab chosen, the way of `StepsPage` draws itself up to the current step, and the hare of a tab jumps up from behind the first card when the tab opens. All of it uses React Native's own `Animated` (no new build) and stops when the phone asks for less movement (`useReducedMotion`).

**Size of the letters.** An iPhone scales the text by itself. On Android `AppText` does it, with `letterSize.ts`: many Android phones come set to bigger letters, which made the whole app look stretched, so the usual settings all give the size approved on the iPhone and only a bigger one makes the letters grow. A `TextInput` of its own needs `useAndroidLetterSize` too, as in `TextField`.

`CalendarGrid` lays days out in weeks, each drawn by whoever uses it, and `DayMark` is the small round mark on the corner of one (the hours of a quote, the schedule of the professional).

`PhotoField` picks photos from the gallery up to a limit, with previews that can be taken out (new order, report).

`ConfirmModal` asks before an action the user may have tapped by mistake, such as signing out.

A text in a box as wide as itself (a label in a button, a pill, a link in a row) uses `FittedText`, not `AppText`: some Android phones draw bold text wider than it was measured, and the last word would disappear.

**Keyboard.** Every screen with a field goes inside `Screen`, or `KeyboardFit` when it has its own layout (the chat). Some Android phones shrink the window for the keyboard and others draw the keyboard over it, so `KeyboardFit` measures what is really covered and pads only that; never add a fixed keyboard padding. On Android, `Screen` also scrolls the focused field into view and moves the footer to the end of the content while typing. `useKeepAtTop` keeps a search field at the top so its results fit above the keyboard. iPhone keeps React Native's own `KeyboardAvoidingView`.

**Pull to refresh.** `Screen`, `TabPage` and `StepsPage` take only `onRefresh`, which returns the promise of the load; the spinner is theirs (`usePulledRefresh`) and shows only after a pull. Lists that load by themselves never show it: on an iPhone it would push the page down and could leave an empty space at the top.
