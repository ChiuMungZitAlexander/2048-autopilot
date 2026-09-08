# How `assets/demo.gif` was made

1. Open https://play2048.co in a desktop browser at 1024×768 and start a new game.
2. Run the bookmarklet. Let it play at **Normal** speed and capture ~12 consecutive screenshots of the
   board plus the panel (cropped to the right two thirds of the page).
3. Switch the panel to **Fast** and capture one screenshot per second until a little after 2048.
4. Stitch the frames (Normal frames at 0.22 s each, Fast frames at 0.45 s, last frame held 1.6 s):

```bash
ffmpeg -f concat -safe 0 -i list.txt \
  -vf "fps=12,scale=424:-1:flags=lanczos,split[x][y];[x]palettegen=max_colors=256:stats_mode=full[p];[y][p]paletteuse=dither=sierra2_4a:diff_mode=rectangle" \
  -loop 0 assets/demo.gif
```

`list.txt` is an ffmpeg concat list: one `file '<frame>.png'` line followed by a `duration <seconds>` line per frame.
