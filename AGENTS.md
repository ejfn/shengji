# AGENTS.md

This file provides guidance to coding agents when working with this repository.

## Project Overview

**Shengji** is a static Vite + TypeScript web app for the Chinese card game Tractor (Shengji / 升级 / 八十分). It replaces the deprecated Expo app at [ejfn/tractor-game](https://github.com/ejfn/tractor-game).

- **Play**: https://shengji.absee.workers.dev/
- **Stack**: Vite, TypeScript, Vitest, vanilla DOM
- **Languages**: English and Simplified Chinese only
- **Hosting**: Cloudflare Workers Static Assets, with `base: "/"`

## Documentation

- [README.md](README.md) - Project overview, play URL, and replacement notice
- [docs/game_rules.md](docs/game_rules.md) - Complete game rules and strategy
- [docs/ai_system.md](docs/ai_system.md) - AI intelligence system documentation
- [docs/table_layout.md](docs/table_layout.md) - Table layout rules
- [LICENSE](LICENSE) - All rights reserved

The Expo/OTA versioning notes from the old mobile app were not carried over. This web app has no native runtime version or OTA channel.

## Setup Commands

```bash
npm install
npm run dev
npm run typecheck
npm test
npm run test:ui:install
npm run test:ui
npm run build
npm run preview
npm run test:simulation
```

The PR workflow (`.github/workflows/pr.yml`) runs `verify` (typecheck, unit tests, Playwright browser UI tests across Chromium, Firefox, and WebKit, and build) on every pull request. The Deploy workflow (`.github/workflows/deploy.yml`) builds `dist/` and uploads it to the Cloudflare Workers `preview` alias (`https://preview-shengji.absee.workers.dev`) on pushes to `main` (and manual dispatch) for promotion/rollback in the Cloudflare Dashboard.

## Code Style

### Type Safety (Strict)
- Zero tolerance for unsafe TypeScript patterns
- Mandatory parameters: never make optional when always provided
- Use defined interfaces, not inline object types
- Always use enums instead of magic strings
- Filter `Suit.None` and `Rank.None` in iterations
- No type assertions: fix root type mismatches with proper type guards

### Key Enums
```typescript
enum PlayerId { Human = 'human', Bot1 = 'bot1', Bot2 = 'bot2', Bot3 = 'bot3' }
enum GamePhase { Dealing = 'dealing', KittySwap = 'kittySwap', Playing = 'playing', Scoring = 'scoring', RoundEnd = 'roundEnd', GameOver = 'gameOver' }
enum TrickPosition { First = 'first', Second = 'second', Third = 'third', Fourth = 'fourth' }
enum PointPressure { LOW = 'low', MEDIUM = 'medium', HIGH = 'high' }
```

### File Organization
- `src/ai/` - AI strategic decision-making (`evScoring.ts`, `perception/`, `search/`, `following/`, `leading/`, `kittySwap/`, `trumpDeclaration/`, `llm/`)
- `src/game/` - Core game logic and rules
- `src/types/` - Type definitions with clean re-exports
- `src/utils/` - Shared utilities (card helpers, gameLogger, persistence)
- `src/app/` - Game controller and view state
- `src/ui/` - DOM rendering for the start screen, table, cards, and menu
- `src/styles/` - Table and app CSS
- `src/locales/` - i18n translation files (`en/`, `zh/`)
- `docs/` - Game rules, AI design, and table layout rules

#### Test directory structure (`__tests__/`)
Most test directories mirror `src/`, but the following are intentional exceptions:
- `__tests__/helpers/` - Shared test utilities (not production code)
- `__tests__/followingRulesValidation/` - Rule-validation suite for following logic
- `__tests__/integration/` - Cross-layer integration tests
- `__tests__/simulation/` - Full-game simulation tests (run separately via `npm run test:simulation`)
- `__tests__/uiBrowser/` - Browser UI layout and rendering tests (run via `npm run test:ui` across Chromium, Firefox, and WebKit)

### Logging
Use `gameLogger` instead of `console.log()`

## Git Workflow

Never commit to `main`. Never commit unless the user explicitly asks.

- `main` is protected and requires a pull request plus a passing `verify` check
- Use a feature branch, open a PR, and let the Deploy workflow deploy after merge
- Keep UI languages limited to English and Simplified Chinese
- Preserve the game algorithms, AI, scoring, and LLM prompt builders when changing the web UI
- Follow [docs/table_layout.md](docs/table_layout.md) when changing the table layout

## Testing

- Read existing tests first before writing new ones
- Always import enums at top of test files
- Use real initialization + targeted mocking
- No magic strings in test assertions
- Run typecheck before running tests

## Critical Domain Rules

### Multi-Combo Validation
Multi-combo validation involves **ALL OTHER THREE PLAYERS** (teammates + opponents combined):
- Multi-combo: Multiple combos from same suit played simultaneously
- Unbeatable: When ALL OTHER THREE PLAYERS cannot beat it with available cards
- Available cards = Total cards (108) - playedCards - currentPlayer'sHand
- Exhaustion Rule: Mixed-suit plays valid when player exhausts relevant suit

See [docs/game_rules.md#multi-combos](docs/game_rules.md#multi-combos) for complete documentation.

### Game Rules
- Unified Trick Structure: Access leading cards via `trick.plays[0].cards`
- Real-time Winner Tracking: Use `winningPlayerId` field (don't recalculate)
- Trump Group Unity: ALL trump cards treated as same suit for combinations
- Pure Computation: Separate calculations from state mutations

### Card Comparison
- `compareCards(cardA, cardB, trumpInfo)` - Direct card comparison (same suit/trump only)
- `evaluateTrickPlay(cards, trick, trumpInfo, hand)` - Trick context evaluation with cross-suit support

## Duplicate Function Prevention

Before writing ANY new function:
1. Search existing code for the function name
2. Try importing first: `import { getComboType } from "./comboDetection"`
3. Use specific names for local helpers: `analyzeLocalComboStructure`

Generic names (`getComboType`, `validatePlay`) must be imports.
Local helpers should use prefixes (`local`, `internal`, `analyze`).
