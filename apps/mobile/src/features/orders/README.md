# features/orders

Creating and following orders: open order (up to 5 quotes) and direct order (4 h deadline, 1 h when urgent), photos, address, status and job timeline.

**Urgent.** An order has no "when": it is just an order. `UrgentSwitch` marks it as urgent (one at a time, `useUrgentOrder`): the professional must start within 24 h, and after that it becomes a normal order by itself (`isUrgent` in `lib/format`).
