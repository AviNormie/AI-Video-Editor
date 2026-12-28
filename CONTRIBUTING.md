# Contributing

Bug reports, new effects, new scenes and notes on how well your assistant works with this are all welcome.
For anything large, open an issue first so we can agree on it before you spend the time.

## Start

```bash
git clone https://github.com/AviNormie/AI-Video-Editor.git
cd AI-Video-Editor
./reel setup
./reel demo
./reel open demo
```

## Where things are

| File | Does |
|---|---|
| `reel` | every command |
| `cut.py` | recording to words and rough cut |
| `library.py`, `music.py`, `mix.py` | clips, the generated track, speech levels |
| `lib.mjs`, `montage-lib.mjs` | edits as pure functions, shared by the page, the export and the tests |
| `stage.js`, `montage.js` | what each frame looks like (talking video, music reel) |
| `player.*`, `montage.html`, `montage-ui.js` | the two timeline pages |
| `render.mjs`, `render-montage.mjs` | export |
| `serve.mjs` | the local server |
| `mcp.mjs` | the MCP connection |
| `AGENTS.md`, `MONTAGE.md` | what assistants read |

## Add an effect or text style

Add its name to `FX` or `STYLES` in `montage.js`, draw it in the same file, and add it to the list at the end of `MONTAGE.md`.
A frame may only depend on its inputs, never on the clock or on `Math.random()`: the preview and the export have to match.

## Rules

- Keep it local. No accounts, no tracking, no uploads.
- The final export needs the user's approval in the page. An assistant must not be able to skip that through MCP.
- Never change original recordings.
- No new dependency for something a few lines can do.
- Only add footage, fonts and sounds you have the right to share, and say where they come from.
- Match the style around you and do not reformat whole files.

## Before you open a pull request

```bash
npm test
.venv/bin/python cut.py --test
./reel draft demo
```

By contributing you agree that your work is released under the [MIT licence](LICENSE).
