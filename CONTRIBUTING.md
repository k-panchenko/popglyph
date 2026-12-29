# Contributing to PopGlyph

Bug reports, translations, rendering improvements and new presets are welcome. Check the [roadmap](ROADMAP.md) and [open issues](https://github.com/k-panchenko/popglyph/issues) before starting a large change.

## Report a problem

Include where you saw the issue (Telegram or the browser demo), client and OS, a short reproducible phrase, the preset and the expected and actual results. For a stalled job, include the last progress count and whether a pack link arrived. Use test words and redact identifying information. Never post tokens, private messages, Telegram init data, or files from `.tgcloud/`.

## Run locally

Fork the repository and create a branch from `main`. Use Node.js 22.15+ and npm. From the repository root, run the checks and open the editor in preview mode.

```sh
npm ci --prefix frontend
npm run verify --prefix frontend
node --test serverless/cloud.test.mjs
npm run dev --prefix frontend
```

The checks run without Telegram credentials. Serverless tests use local SDK doubles. For live testing use a separate development bot. Publishing through the CLI immediately changes that bot's handlers and hosted files.

## Keep the implementations aligned

- **Editor** — change presets in `frontend/src/model.ts` and update English, Russian and Ukrainian labels in `frontend/src/i18n.ts`. Check both themes at 320 px and desktop widths.
- **Bot copy** — edit `serverless/messages.json`, then regenerate the Serverless modules.
- **Protocol** — edit `shared/schemas/request.json` and regenerate the Serverless modules. Update TypeScript types and the cloud validator together. Include rejection tests for invalid input.
- **Fonts** — include the license, update `shared/glyphs.json` and check Cyrillic, Latin, punctuation and long words. Inspect reference images before replacing them.
- **Generated modules** — run `uv run --script serverless/build.py` from the root after changing fonts, the schema or bot translations. Commit the regenerated files with their sources. CI checks for drift.

## Submit a pull request

Keep each change focused. Explain the behavior, include test results, and attach screenshots for UI changes. Identify any live Telegram steps you could not verify. Do not commit credentials, server state, build artifacts, or user-generated packs. Contributions to the code use the project's [MIT License](LICENSE). Third-party assets must include their own license and attribution.
