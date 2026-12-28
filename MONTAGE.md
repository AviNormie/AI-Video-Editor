# Combined reels ("montage")
A montage lives in `videos/<name>/` and is opened with `./reel open <name>`. It is a montage when `montage.json` exists.
```
montage.json  {bpm:150, seed:"x", music:{file:"music.wav",gain:1}, approved:false,
  clips:[{id, src, in, n, speed, zoom, x, y, fx:[...], freeze, note}],   played back to back
  texts:[{id, at, n, text, style, y}]}
```
- `src`: id of a video in the library, or a drawn scene starting with `@` (`@black`, more in `montage.js` SCENES). `in`: seconds in the source. `n`: length in reel frames (30 fps).
  `speed` 1 = normal. `zoom` >= 1, `x`,`y` = -1..1 pan inside the zoom. `fx`: names from `montage.js` FX.
- `texts`: `at`,`n` in reel frames, `style` from `montage.js` STYLES, `*word*` = accent, `|` = new line, `y` = height of the text centre (0..1920).
- `library.json`: `[{id,file:"library/<id>.mp4",dur,w,h,views,date,caption,thumbs:<count>,about,moments:[{in,out,what,energy:1-5}]}]`.
  Thumbnails: `work/lib/<id>/%04d.jpg`, 2 per second, 180 px wide. Preview copies for scrubbing: `work/lib/<id>.mp4` (540x960, 30 fps, short GOP).
- `montage-lib.mjs`: all edits as pure functions (trim, split, move, swap, slip, texts). The UI must use them, not its own copies.
- `montage.js` (browser module): `await load(library)` once (fonts, log numbers and dates, the wall); `draw(g,M,f,img)` draws reel frame f on a 1080x1920 canvas context,
  `img` = whatever drawable holds the current source picture (a video element, image, or null for `@` scenes); exports `FX`, `STYLES`, `SCENES` (arrays of names).
- Export: `render-montage.mjs` exports `render(name,{draft,log,port})`, same signature as `render.mjs`.
- Clips drawn in code (`src` starts with `@`) use `label` (`|` = new line). `@offline`: status|days|unit. `@boot`: typed lines, `%text` = progress bar, `!text` = red. `@wall`: all reels at once. `@end`: line 1|line 2|handle|small line.
- `./reel library <name>` prepares `library/*.mp4`: `library.json` (keeps `about` and `moments`), thumbnails, preview copies, full-size copies `work/hq/<id>.mp4` and the wall. Put better originals in `library/` under the same names and run it again.

## Edit commands
`node edit.mjs <name>` reads one command per line. Text after `# ` is the reason, shown to the user. Positions and lengths are in beats.
```
reset <bpm>                                        empties the timeline
add <src> <in seconds> <beats> [speed= zoom= x= y= fx=a,b label="..." freeze at=<index> id=]
text <at beat> <beats> <style> "<text>" [y= size= id=]
set <id> key=value ...     beats= changes the length, atbeat= moves a text
move <id> <index>    del <id>    music <file>
```

Effects (`fx`): punch, push, pull, shake, rgb, glitch, flash, whip, whipup, spin, frame, tri, mirror, echo, bw, dead, warm, night, log.
Text styles: slam, type, tag, glitch, rows, soft, count.
Drawn scenes: @black, @offline, @boot, @wall, @end.
