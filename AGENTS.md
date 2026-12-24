# Agent instructions

## Shipping changes

- **Always push all completed changes directly to the `main` branch.** Do not leave finished work on another branch, in a pull request or uncommitted.
- **Changes must build cleanly.** Run `npm test` and `npm run build` before every push, and do not push if either fails.
- **Every push to `main` deploys automatically to GitHub Pages** through `.github/workflows/deploy.yml`. After pushing, confirm the run succeeded (`gh run watch`) and that https://krugou.github.io/flow-state-canvas/ loads. If the deployment fails, fix it straight away.

## Project notes

- `lively/LivelyProperties.json` is the single source of setting names, defaults and ranges. `src/settings.ts` imports it. `colorScheme.items` must stay in the same order as `src/palettes.ts`.
- `lively/` is copied into `dist/`, and the build zips `dist/` into `flow-state-canvas.zip`, the importable Lively package.
- Lively gives URL wallpapers no Customise menu and no pause events. Those need the zip. Keep both routes working.
- Lively's real pause hook is `livelyWallpaperPlaybackChanged`, enabled by `--pause-event true`. The `lively-pause` and `lively-resume` DOM events are our own aliases.
- The build must also run from `file://` (Lively's CefSharp player), so the script is a plain deferred one, not a module.
- Tests run in Node with type stripping: relative imports need their `.ts` extension, and tested modules can't touch the DOM.
- Keep it calm: background `#0A0A0C`, no flashes, no hard cuts. Every change dissolves or eases in.
