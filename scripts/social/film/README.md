# The film engine

Short films drawn by Blender (Cycles) and spoken by a free voice, with no paid service. The first film is "The tower":
an AI repairs one line and the project falls; Kloster shows the change and waits for a yes.

- `scene.py`: the crew (`Helper`: `ask`, `edit`, `agent`), the hasty robot (`Bot`), the tower, light, and camera.
- `anim.py`: the story. `base(t)` moves everything, `SHOT` has the cameras. `anim.py sim` computes the fall.
- `tm.json`: the cut: shots, and `knots` that map film time to the time of the story.
- `voice.py`: records whole takes. `takes.json`: where each line is in a take. `lines.py`: cuts and levels them.
- `fix_lines.py`: says single lines again in the voice of a take, when a word is unclear (model
  `Qwen/Qwen3-TTS-12Hz-1.7B-Base` in `b`). Do not run it beside the render: 16 GB is not enough for both.
- `audio.py`: voice, music, and effects; the knocks come from the simulated fall.
- `overlay.cjs`: captions, buttons, and the end card.

## What the owner wants

- One professional narrator, no voices of characters. The voice is Qwen3-TTS (Apache 2.0). The owner rejected the
  Supertonic voice and chose the male take `m`.
- Friendly helpers in a light studio: a cream face, big dark eyes, soft shapes. The owner found the helpers with the
  dark face of the logo frightening in 3D. The logo in the app is unchanged.
- Short shots of about two seconds, the caption visible in the first frame.

## Make a film

Work in a folder outside the repository. The model needs `huggingface.co` in the network settings and 4.3 GB of disk.

```bash
python3 -m venv env && env/bin/pip install bpy numpy
python3 -m venv qenv && qenv/bin/pip install torch torchaudio qwen-tts soundfile
qenv/bin/hf download Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign --local-dir m
echo '{}' > talk.json
qenv/bin/python voice.py                     # about 5 minutes for three voices; then fill in takes.json
python3 lines.py m 1.14 && cp voice_m.json voice.json   # name of the take, speed
env/bin/python anim.py sim
mkdir -p st && env/bin/python anim.py stills 216 0 4.7 13.4   # look at single moments first
for i in 0 1 2 3; do env/bin/python anim.py frames $i 519 720 1 4 & done; wait   # more than an hour on 4 cores
AUDIO_DIR=<audio folder> python3 audio.py m && node overlay.cjs
ffmpeg -framerate 24 -i fr/%04d.png -framerate 24 -i ov/%04d.png -i mix_m.wav -filter_complex \
  "[0:v]scale=1080:1920:flags=lanczos,unsharp=5:5:0.5,eq=contrast=1.08:saturation=1.15[a];[a][1:v]overlay=format=auto,fps=24" \
  -c:v libx264 -crf 17 -pix_fmt yuv420p -c:a aac -b:a 192k -shortest film.mp4
```

Music and effects are Mixkit files and stay out of git. Check the words of every take with speech recognition, and
write "Клостер Эй-Ай Студио" the way it sounds.

## More films

- `button/`: "The red button". The robot presses it without looking and the project is gone; Kloster covers the button
  and shows the command first. It uses `scene.py` and the narrator of the first film (`fix_lines.py` with new texts),
  and frames 370 to 518 of the first film as its end card (416 to 564 here).

## Pictures for the profiles

`brand.py avatar|yt|x` renders the avatar and the two headers with the same helpers; `brand_text.cjs` adds the name
and the line to the headers (the Inter font must be installed). The finished files are in `../brand/`.

## English versions

The owner's profiles are in English, so both films have an English version in `en/`. The frames stay the same.

1. `narrator.py` makes the voice from a description (Qwen3-TTS VoiceDesign, a native American narrator). Take 2 is used.
   It is not a clone of the Russian voice, because a clone keeps the accent.
2. `lines.py` says the other lines in that voice. Seed 6 with `...` between the sentences gave the clearest pauses.
3. `voice.py` reads `takes_en.json` (here `tower_takes.json` or `button_takes.json`) and puts every piece on its
   second. `at` holds the second at which each caption starts.
4. The two `*_overlay.cjs` files draw the captions, the buttons, and the end card; `audio.py en` mixes the sound.
