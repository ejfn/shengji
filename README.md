# Shengji (升级 / 八十分)

This is the superseding repository of [ejfn/tractor-game](https://github.com/ejfn/tractor-game).

Browser implementation of the Chinese card game **Tractor**, also called **Shengji**, **升级**, and **八十分**. This is a static web app hosted on Cloudflare Workers:

**https://shengji.absee.workers.dev/**

It runs on phones, tablets, and desktop browsers, including iPhone/iPad Safari via **Add to Home Screen**.

## Features

- Full Tractor rules: dealing, trump declaration, kitty swap, tricks, tractors, throws, and scoring
- Rule-based bots, with optional OpenRouter / Gemini LLM assistance
- English and Simplified Chinese UI
- Automatic local save, with Load Game on the start page
- Responsive table layout for portrait, landscape, and desktop

## Develop

```bash
npm install
npm run dev
```

```bash
npm run typecheck
npm test
npm run test:ui:install # one-time: install Playwright browsers
npm run test:ui
npm run build
```

## Play

Open https://shengji.absee.workers.dev/, or serve `dist/` after `npm run build`. Use **New Game** or **Load Game** on the start page. During a game, tap the algorithm pill in the top-right corner for AI settings. Refresh or reopen the app to return to the start page. Games save automatically.

## Documentation

- [Game rules](docs/game_rules.md)
- [AI system](docs/ai_system.md)
- [Table layout](docs/table_layout.md)
- [Agent notes](AGENTS.md)

## License

All rights reserved. See [LICENSE](LICENSE). For commercial licensing, partnerships, or other inquiries, please contact the repository owner via GitHub.
