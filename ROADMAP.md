# PopGlyph roadmap

These are proposed improvements. The [README](README.md) describes the features available today.

## Publication reliability

- [ ] Verify recovery on a real Telegram account after interruption between upload and confirmation. Check that progress resumes and no duplicate is added.
- [ ] Show an actionable error when Telegram rejects an upload or a retry expires.
- [ ] Add a Serverless allowlist for private deployments.

## Rendering and editing

- [ ] Compare Canvas, V8 and Pillow output against the same multilingual fixtures in CI.
- [ ] Improve readability for long words at chat size and warn about very small letters.
- [ ] Explore transparent VP9 animation on Serverless. Verify alpha, file size, runtime cost and playback on iOS and Android before enabling it.
- [ ] Add community presets and fonts with permissive redistribution terms and broad Cyrillic coverage.

## Contributions

Start with the [contribution guide](CONTRIBUTING.md). For new features, [open an issue](https://github.com/k-panchenko/popglyph/issues/new) describing the user need and a testable example.
