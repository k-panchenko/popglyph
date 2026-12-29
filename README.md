<h1 align="center">
  <img src="frontend/src/vinyl.png" width="88" height="88" alt=""><br>
  PopGlyph
</h1>

Turn a phrase into custom Telegram emoji. Each word gets its own transparent 100 × 100 tile. Type **go team go** and PopGlyph reuses the first emoji in the third position.

**[Open @PopGlyphBot](https://t.me/PopGlyphBot)** · [Preview the editor](https://app9027034853.tgcloud.ai/) · [Contribute](CONTRIBUTING.md) · [Roadmap](ROADMAP.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/overview-dark.png">
  <img src="docs/images/overview.png" alt="PopGlyph editor with a three-word preview, chat-size tiles, six presets and a color palette" width="100%">
</picture>

## Make your first pack

1. Open a private chat with [@PopGlyphBot](https://t.me/PopGlyphBot) and send `/start`. The bot replies with a welcome image and a keyboard in your Telegram language.
2. Tap **Create emoji** on the reply keyboard. Enter up to 12 words and pick a preset.
3. Adjust the font, colors, outline, shadow, gradient, glow or alignment. Check the chat-size preview for long words.
4. Tap **Create emoji** again. The editor closes and the bot reports progress, then sends a pack link and the emoji in phrase order.

Direct browser links open in preview mode. Publishing uses [Telegram's keyboard Mini App flow](https://core.telegram.org/bots/webapps#keyboard-button-mini-apps). When Telegram restricts custom emoji in bot messages, PopGlyph sends a PNG preview. [Telegram Premium may be required to use the pack](https://core.telegram.org/stickers#custom-emoji).

The editor and bot support **English, Russian and Ukrainian**, with English as the default. The editor remembers your language and style on this device. Changing languages keeps your current text.

## Choose a deployment

| | Telegram Serverless · default | Docker · self-hosted |
| --- | --- | --- |
| Output | Static PNG | Static PNG and animated VP9 WebM |
| Editor | [Telegram hosting](https://app9027034853.tgcloud.ai/) | [GitHub Pages](https://k-panchenko.github.io/popglyph/) |
| Bot | JavaScript in Telegram's V8 runtime | Python, aiogram and long polling |
| Rendering | Bundled glyph outlines, 3× supersampling | Pillow, 4× supersampling, FFmpeg |
| Storage | Telegram KV | SQLite and files on a persistent volume |
| Access | Private chats, open to all users | Optional Telegram ID allowlist |

**Use separate bots for the two deployments.** Telegram manages the Serverless webhook. The [Docker guide](docs/docker.md) covers polling, animations, local development and GitHub Pages setup.

## Deploy to Telegram Serverless

Use Node.js 22.15+ and a bot with [Telegram Serverless](https://core.telegram.org/bots/serverless/) access. Start with an empty bot project. In [BotFather](https://t.me/BotFather), open your bot's **Serverless → CLI Access**. Paste the CLI access token only at the interactive login prompt. Keep the local `.tgcloud/` directory private.

```sh
git clone https://github.com/k-panchenko/popglyph.git
cd popglyph
npx --yes --package=@tgcloud/cli@0.3.0 tgcloud login
npx --yes --package=@tgcloud/cli@0.3.0 tgcloud fetch
npm ci --prefix frontend
npm run verify --prefix frontend
node --test serverless/cloud.test.mjs
npx --yes --package=@tgcloud/cli@0.3.0 tgcloud status
```

Review the changes, especially any remote-only files. The next command publishes the modules and the current `frontend/dist` build together. Your running bot will start receiving updates.

```sh
npx --yes --package=@tgcloud/cli@0.3.0 tgcloud push
npx --yes --package=@tgcloud/cli@0.3.0 tgcloud status
```

Check that the webhook is in sync. Open the reported Mini App URL for a preview, then try **Make your first pack** with your own bot. Repeat the same phrase and style to check that the pack contains no duplicate tiles.

The editor header and browser icon share the [Vinyl logo](frontend/src/vinyl.png). The frontend build copies the [welcome banner](serverless/welcome.jpg) to the Mini App root. The Serverless handler sends it with a localized caption and the launch keyboard. If Telegram rejects the photo with a 400 error, the bot sends the same instructions and keyboard as text.

## How publishing works

The [React editor](frontend/src/) sends a [versioned JSON configuration](shared/schemas/request.json) through `sendData()`. The [handler](tgcloud/handlers/message.js) takes the sender ID from the private Telegram update. It validates the request and locks the user's active job. Requests are limited to 4,096 UTF-8 bytes, 240 characters, 12 words and 32 characters per word.

The [publication task](tgcloud/tasks/publish.js) renders each new word, uploads the PNG and checks the updated pack before advancing the counter. A delayed recovery task can resume an interrupted write. Telegram KV stores locks, content hashes, pack names and sticker identifiers. When a pack reaches [200 emoji](https://core.telegram.org/bots/api#addstickertoset), the bot starts another one.

If a request fails, submit the same phrase and settings again. Avoid editing the pack manually while a job is running. Telegram can convert uploads, so recovery may compare the pack's contents before and after a write.

## Development and licensing

See [CONTRIBUTING.md](CONTRIBUTING.md) for local tests, shared asset generation and pull requests. The [roadmap](ROADMAP.md) lists proposed work.

PopGlyph's source code is available under the [MIT License](LICENSE). The bundled fonts and derived glyph outlines retain their SIL Open Font Licenses. See [Russo One](shared/fonts/russoone-OFL.txt), [Rubik Mono One](shared/fonts/rubikmonoone-OFL.txt) and [Manrope](shared/fonts/manrope-OFL.txt).
