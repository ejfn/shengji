# Shengji (升级 / 八十分)

This is the superseding repository of [ejfn/tractor-game](https://github.com/ejfn/tractor-game).

Browser implementation of the Chinese card game **Tractor**, also called **Shengji**, **升级**, and **八十分**. This is a static web app hosted on GitHub Pages:

**https://ejfn.github.io/shengji/**

- [ejfn/shengji](https://github.com/ejfn/shengji)
- [ejfn/tractor-game](https://github.com/ejfn/tractor-game)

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
npm run build
```

## Play

Open the Pages URL, or serve `dist/` after `npm run build`. Use **New Game** or **Load Game** on the start page. During a game, open the **☰** menu for language, AI settings, and navigation. Games save automatically.

## Documentation

- [Game rules](docs/game_rules.md)
- [AI system](docs/ai_system.md)
- [Agent notes](AGENTS.md)

## License

All rights reserved. See [LICENSE](LICENSE). For commercial licensing, partnerships, or other inquiries, please contact the repository owner via GitHub.
