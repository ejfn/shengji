# Table Layout Rules

*Related Documentation: [AGENTS.md](../AGENTS.md) | [Game Rules](game_rules.md)*

These rules describe the phone, landscape, and desktop table. The source of truth is `src/styles/table.css`, with play markup in `src/ui/table.ts` and card sizes in `src/styles/main.css`. Preserve these rules when changing the web UI.

## Shell

- The game fills the viewport (`100dvh`) and does not scroll as a page.
- Order from top to bottom: header, status bar, table, human hand, play action.
- Safe-area insets use `--safe-top` and `--safe-bottom`.
- On screens at least 800px wide, the shell is centered with `max-width: 980px`.

## Seats

Play is counter-clockwise. The seats are:

| Seat | Player | Position |
|------|--------|----------|
| Top | Bot 2 | Partner |
| Left | Bot 3 | Right-hand opponent |
| Right | Bot 1 | Left-hand opponent |
| Bottom | Human | You |

Each seat shows a name pill. Bot seats also show a face-down stack. The human seat shows the hand.

The trick area is `.middle-row`. It is a size container named `trick`, so played-card positions can use `cqh`.

## Human hand

- The hand and the play button must stay fully on screen.
- A selected card lifts above the hand. Leave enough top padding in `.human-hand` for that lift.
- Default hand height is 140px. Portrait screens up to 900px tall use 130px. Landscape phones use 82px.
- The hand scrolls sideways. It does not shrink the cards to fit.

## Played cards

- A play of 4 or more cards gets the `long` class.
- The fan step is 22px for fewer than 5 cards, 18px for 5 or 6 cards, and 16px for 7 or more cards.
- Played cards are 86% of the hand card size, unless a short portrait screen shrinks them.
- Short plays keep the default seats: top at the top, left and right in the vertical middle, bottom at the bottom.
- Played cards must stay clear of the left and right face-down stacks.
- The top player's cards and name pill must stay visible. The left play must not cover them.

### Portrait long plays

On portrait screens, long plays sit on four evenly spaced rows, in this order from top to bottom:

1. Top
2. Left
3. Right
4. Bottom

The top long play starts 8px below the top of the trick area. The other three rows use the same vertical step:

```text
step = (trick height + extra height - played card height - 8px) / 3
left   = 8px + 1 * step
right  = 8px + 2 * step
bottom = 8px + 3 * step
```

The gaps from top to left, left to right, and right to bottom must stay equal, within 1px.

The bottom long play stays horizontally centered with `translateX(-50%)`. Left and right long plays drop their vertical centering transform and use `top` instead.

On portrait screens up to 900px tall, played cards may shrink with the trick area, but not below 62px. Taller portrait screens keep the full 86% size.

### Short portrait screens

When the portrait viewport is 650px tall or shorter, the trick area does not have enough height for four readable rows. In that case:

- Add 40px of extra stack height (`--stack-extra`).
- Raise `.play-area` above the human seat so the human long play may cover the 主公 name pill.
- Keep the human hand and play button uncovered and on screen.

When the viewport is taller than 650px, keep the 主公 pill visible below the human play.

### Landscape phones

On landscape screens up to 540px tall, the four plays sit in one row:

- Left play on the left
- Top play near 39% of the width
- Bottom play near 58.5% of the width
- Right play on the right

All four plays are vertically centered. Cards are smaller, and the hand is shorter, so the row and the hand both fit.

## Narrow screens

- At 380px wide or less, the side seats narrow and the left and right plays move inward to 78px.
- At 364px wide or less, those plays move inward to 68px.

## Short portrait chrome

On portrait screens up to 780px tall, hide the points bar and team stats, and tighten the status bar and top seat. This keeps height for the trick area and the hand.

## Checking a layout change

Mock the plays and render them. Do not wait for a live game to deal a long lead.

Check at least these portrait sizes: 375×667, 390×664, 390×740, 390×844, and 430×932. Also check a short portrait screen such as 360×640, and landscape at 844×390.

Confirm:

- Four long plays stay on four even rows in portrait, and in one row in landscape
- The top play and top name pill stay visible
- Side plays stay clear of the face-down stacks
- The human hand and play button stay on screen
- The 主公 pill stays visible when the screen is taller than 650px
