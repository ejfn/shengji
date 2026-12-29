# Shengji (升级)

Browser implementation of the Chinese card game **Tractor** (Shengji / 升级). This project replaces the Expo mobile app with a static web app hosted on GitHub Pages:

**https://ejfn.github.io/shengji/**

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
