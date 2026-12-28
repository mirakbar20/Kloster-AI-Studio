# Cartoon episodes

A 3D cartoon drawn by code: no paid video generator. `film.js` holds the room, the cast (Timur, the orange robot,
Kloster, the blue cat) and episode 1, "The blue button". For a new episode keep the cast and the room and change
`LINES`, the shots in `window.seek`, and the cues in `sound.py`.

Work in a folder outside the repository, because the packages and the video must stay out of git:

```bash
cp scripts/social/cartoon/* <folder> && cd <folder>
npm init -y && npm i three esbuild && pip install numpy scipy
npx esbuild film.js --bundle --format=esm --outfile=bundle.js
node render.cjs stills 0.4 0.3 2.2 16.6     # look at single frames first
node render.cjs part 0 870 film.mp4         # frames from, to; split it over the processor cores
AUDIO_DIR=<audio folder> python3 sound.py   # makes mix.wav
ffmpeg -i film.mp4 -i mix.wav -c:v copy -c:a aac -shortest episode.mp4
```

`render.cjs` needs Playwright with Chromium and `ffmpeg`. The voices are made-up syllables from `sound.py`; the
meaning is in the subtitles. Music and effects are Mixkit files and stay out of git.

Story rules: the first frame is strange and funny without sound; one pain of a programmer; the program solves it;
the last joke comes after the solution. The cast is our own: no characters or looks of other studios.
