# AI Video Editor

[![test](https://github.com/AviNormie/AI-Video-Editor/actions/workflows/test.yml/badge.svg)](https://github.com/AviNormie/AI-Video-Editor/actions/workflows/test.yml)
[![licence: MIT](https://img.shields.io/badge/licence-MIT-blue.svg)](LICENSE)
[![Node 20+](https://img.shields.io/badge/node-20%2B-43853d.svg)](https://nodejs.org)

**Tell the AI assistant you already use to edit your video, and watch it happen on a real timeline.**

Works with Claude Code, Codex, Gemini CLI, opencode, and any app that supports [MCP](https://modelcontextprotocol.io). It runs on your computer.
No account, no uploads by the editor, and no API key needed by this project.

![An assistant adds clips and text to the timeline, then the reel plays](docs/timeline.gif)

> Cut ~/Movies/intro.mov into a reel.

> Make a fast reel from the clips in ~/Movies/trip. Open the timeline first so I can watch.

## What it makes

Vertical 1080 x 1920 reels at 30 fps, for Instagram, YouTube Shorts and TikTok.

| | Talking video | Music reel |
|---|---|---|
| **You give it** | a recording of someone speaking | a folder of clips |
| **It does** | cuts repeats, fillers and pauses, adds captions, draws animated scenes above the speaker | cuts the clips to a beat with 19 effects and 7 text styles, and can generate the music |
| **You can change** | every word, cut and scene | every clip, text and effect |

You stay in charge: move, trim, split or undo anything by hand, leave timed notes for the assistant, and approve the reel before the final export.

## Quick start

You need [Node](https://nodejs.org) 20 or newer, Python 3.9 or newer and [FFmpeg](https://ffmpeg.org).

| System | Install first |
|---|---|
| macOS | `brew install node ffmpeg` and `xcode-select --install` |
| Ubuntu, Debian | `sudo apt install ffmpeg python3-venv`, and Node 20+ from [nodejs.org](https://nodejs.org) |
| Windows | Use WSL and follow the Ubuntu line. Not tested yet: please [tell us](https://github.com/AviNormie/AI-Video-Editor/issues) how it goes |

```bash
git clone https://github.com/AviNormie/AI-Video-Editor.git
cd AI-Video-Editor
./reel setup
./reel demo
./reel open demo
```

Setup downloads about 0.5 GB, including a small browser used for drawing. On Linux it may stop once and print a command that installs the libraries
that browser needs. Run it, then run setup again.

## Connect your assistant

### Coding assistants: open this folder

Start Claude Code, Codex, Gemini CLI or opencode in this folder and say what you want. They read the instructions here by themselves
(`AGENTS.md`, `CLAUDE.md`, `GEMINI.md`).

If yours runs commands in a sandbox and cannot open the timeline or export, use MCP instead, or run `./reel open <name>` yourself.

### Any app, from any folder: MCP

`mcp.mjs` is a local MCP server. Use the full path to it.

<details open>
<summary><b>Claude Code</b></summary>

```bash
claude mcp add --scope user ai-video-editor -- node /full/path/to/AI-Video-Editor/mcp.mjs
```
</details>

<details>
<summary><b>Codex</b></summary>

```bash
codex mcp add ai-video-editor -- node /full/path/to/AI-Video-Editor/mcp.mjs
```
</details>

<details>
<summary><b>Claude Desktop, Gemini CLI, Cursor, LM Studio and other apps with an <code>mcpServers</code> setting</b></summary>

```json
{
  "mcpServers": {
    "ai-video-editor": { "command": "node", "args": ["/full/path/to/AI-Video-Editor/mcp.mjs"] }
  }
}
```
</details>

<details>
<summary><b>opencode</b></summary>

```json
{
  "mcp": { "servers": { "ai-video-editor": { "type": "local", "command": ["node", "/full/path/to/AI-Video-Editor/mcp.mjs"] } } }
}
```
</details>

Models that can see pictures do better, because they can check their own work. Local models work too if they can call tools, but small ones struggle with long edits.

## How it works

```mermaid
flowchart LR
  A[Your assistant] -->|./reel or MCP| B[Editor on your computer]
  B --> C[Timeline in your browser]
  C -->|your edits, notes and approval| B
  B --> D[MP4]
```

The assistant never touches pixels. It writes small, readable edits such as `add beach 2.5 4 fx=punch # the wave hits`, and the editor draws every frame from them.
The page and the export use the same drawing code, so what you see is what you get.

## Without an assistant

| Command | Does |
|---|---|
| `./reel new <name> [recording ...]` | start a video; files are linked, never changed |
| `./reel cut <name>` | transcribe and rough-cut a recording |
| `./reel add <name> <clip ...>` | add clips for a music reel |
| `./reel library <name>` | prepare the clips |
| `./reel music <name>` | generate a 32 second track |
| `./reel open <name>` | open the timeline |
| `./reel stills <name>` | pictures to check |
| `./reel draft <name>` | quick export |
| `./reel final <name>` | full quality, after you press Approve |

[AGENTS.md](AGENTS.md) explains the whole workflow, [MONTAGE.md](MONTAGE.md) the effects and edit commands.

## Good to know

- **Privacy.** The editor uploads nothing and answers only on your own computer. Your assistant is separate: the transcripts and still pictures it looks at
  go to the company that runs it, unless the model is local.
- **Speech model.** The first talking video downloads it once: about 3 GB, or 0.5 GB with `./reel cut <name> --fast`.
- **Face finding needs a Mac.** Elsewhere the speaker is framed on the centre, and you can set the crop by hand.
- **Early version.** The automatic tests cover macOS and Linux. The MCP server is tested by a script; reports from real apps are very welcome.
- Use only footage and music you are allowed to use.

## Contributing

Ideas, bug reports and new effects are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md). Security problems: see [SECURITY.md](SECURITY.md).

## Licence

[MIT](LICENSE). Fonts (SIL Open Font License), Lucide icons (ISC) and Playwright (Apache 2.0) are installed by npm under their own licences. FFmpeg is not included.
