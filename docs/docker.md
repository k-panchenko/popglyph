# PopGlyph with Docker and GitHub Pages

[Back to PopGlyph](../README.md)

**Use a separate bot token for long polling.** Telegram Serverless manages its own webhook. Running both backends with the same bot interrupts update delivery.

1. A static React and TypeScript Mini App previews each word on Canvas, including a chat-size view. It saves style and animation preferences locally and leaves the phrase out of local storage.
2. [Telegram WebApp.sendData](https://core.telegram.org/bots/webapps#keyboard-button-mini-apps) sends a versioned JSON configuration and closes the editor. Telegram delivers it as a service message.
3. A Python bot uses aiogram long polling, checks the sender and request, and renders each word locally with Pillow. FFmpeg encodes animations as transparent VP9 WebM.
4. The bot publishes to a user-owned pack, returns links, and tries to send the emoji in phrase order. If Telegram rejects or strips custom emoji entities, the bot sends a PNG preview.

The bot needs outbound HTTPS access to Telegram. It exposes no ports and runs without a public backend, webhooks, tunnels, or external AI services.

## Run the bot

Install Docker with Compose v2 or later. Create a bot with `/newbot` in [@BotFather](https://t.me/BotFather). If reusing a token, stop any other polling instance and remove any active webhook first.

```sh
git clone https://github.com/k-panchenko/popglyph.git
cd popglyph
cp .env.example .env
```

Edit the local `.env` file before starting the container. Keep it out of Git, GitHub Actions, browser code, and URLs.

| Variable | Purpose |
| --- | --- |
| `BOT_TOKEN` | Required token from BotFather |
| `MINI_APP_URL` | HTTPS editor URL with a trailing slash. The example uses the hosted editor. |
| `ALLOWED_USER_IDS` | Comma-separated numeric Telegram IDs. Blank allows anyone who can message the bot. |
| `DATA_DIR` | Defaults to `/app/data` in Compose. Keep the volume mount in sync if you change it. |
| `MAX_CONCURRENT_JOBS` | Defaults to 2. Each user can have one active job. |
| `LOG_LEVEL` | Defaults to `INFO` |

```sh
docker compose up --build -d
docker compose ps
docker compose logs -f bot
```

On `/start` the bot sets the reply keyboard's `web_app.url` and adds `?launch=keyboard&lang=en` for English or the corresponding language code. This flow requires a [keyboard button](https://core.telegram.org/bots/webapps#keyboard-button-mini-apps). A menu button or an inline button cannot send data through this method. After changing the URL, run `docker compose up -d` and send `/start` again.

The container runs as an unprivileged user with a 1 GiB memory limit. Use `docker compose down` to stop it. **Adding `-v` deletes the volume** containing SQLite and rendered files. Published packs remain on Telegram.

## Deploy your own editor

1. Fork the repository or push a copy to the `main` branch of a repository with GitHub Pages and Actions enabled.
2. Open **Settings → Pages → Build and deployment** and select **GitHub Actions** as the source.
3. Go to **Actions → Publish Mini App → Run workflow**, select `main`, and wait for deployment. Subsequent changes to `frontend/`, `shared/`, or the deployment workflow on `main` trigger a new build.
4. Open the deployment URL, usually `https://USERNAME.github.io/REPOSITORY/`. Verify the preview and set `MINI_APP_URL` to this URL in your local bot configuration.

The [Pages workflow](../.github/workflows/deploy-pages.yml) runs `npm ci`, lint, type checks, Vitest, a Vite production build, and asset path checks. Vite uses a relative base so fonts and scripts resolve under the repository path. Only `frontend/dist` is published. See [GitHub's Pages workflow guide](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).

## Limits and storage

- **Requests** use the [v1 schema](../shared/schemas/request.json) and [example payload](../backend/tests/example.json). Both sides enforce 4096 UTF-8 bytes, 240 characters, 12 words, and 32 characters per word. Words use NFC normalization and retain punctuation. Unknown fields, commands, and font paths are rejected. The bot obtains the user ID from the private Telegram update. Launch parameters only control the interface.
- **Rendering** uses 4× supersampling for 100×100 transparent PNGs. Animated presets include Pulse, Shake, Bounce, Rainbow, Glow, and Fade. Videos have no audio and stay within 3 seconds, 30 FPS, 90 frames, and 256 KiB. Oversized files are retried with higher compression and then a lower frame rate. ffprobe checks the stream and FFmpeg decodes every frame to check alpha. See [Telegram's file requirements](https://core.telegram.org/stickers).
- **Resources** are bounded by timeouts of 15 seconds per FFmpeg process, 45 seconds per word, and 300 seconds per phrase. CPU-intensive work runs in separate processes. The bot rejects excess jobs while busy.
- **Packs** are separate per bot, user, and format. The bot starts another pack at [200 custom emoji](https://core.telegram.org/bots/api#addstickertoset). Repeated words reuse matching resources and retain all positions in the message. Pack order reflects insertion history. [Telegram restricts custom emoji entities](https://core.telegram.org/bots/api#formatting-options) based on additional usernames purchased on Fragment or the bot owner's Premium subscription for eligible chats. Users may need Premium to use custom packs.
- **Persistence** uses SQLite in WAL mode. The volume stores rendered files, user IDs, word configurations, hashes, Telegram IDs, pack membership, and attempt history. Restrict access and monitor disk usage. Files persist until removed. After a partial failure, resubmit the same settings. The bot checks pending entries against Telegram. Avoid editing packs manually during publication because converted uploads may be identified by changes in pack membership.
- **Fonts** include Russo One and Rubik Mono One for rendering and Manrope for the interface. [OFL licenses](../shared/fonts/) ship with the project. The editor warns about unsupported characters. Long words can be hard to read at chat size. Canvas and Pillow may differ slightly in antialiasing. When replacing fonts, update the visible glyph lists in `shared/glyphs.json` and the reference images.

## Run the Python bot without Docker

Install Python 3.12+, uv, ffmpeg, and ffprobe with libvpx-vp9 support. On Ubuntu, install FFmpeg with `sudo apt-get install ffmpeg`. Stop any container using the same token before starting a local bot. Run from the repository root.

```sh
cd backend
uv sync --locked --python 3.12
uv run ruff check
uv run ruff format --check
uv run pytest -q
DATA_DIR=./data uv run python -m app
```

Only the last command requires a token. It reads `.env` from the repository root. After changing Pydantic models, run `uv run python -m app.protocol` from `backend/`, update the types in `frontend/src/model.ts`, and run both test suites.

## Verify with a real Telegram account

1. Send `/start` in a private chat and tap **Create emoji**. Verify that publishing is enabled. Check both themes and safe areas on iOS and Android.
2. Enter **You got this!** with animation set to **None**. Publish and check that the app closes, progress appears, and the pack link opens three transparent emoji. Check the message order or fallback preview.
3. Run `docker compose restart bot` and submit the same phrase and style. Confirm the pack has no duplicates. Try **go team go** and verify three positions using two resources.
4. Choose **Pulse**, change duration and intensity, and verify looping transparency in a separate video pack. Try a second request during generation to confirm the busy response.
5. Check access from an account outside the allowlist. Open the Pages URL directly and confirm publishing is disabled.

Mock tests cover Bot API behavior locally. Use these steps to verify live delivery, publishing permissions, and client behavior.
