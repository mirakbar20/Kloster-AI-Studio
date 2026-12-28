# The film engine

Short films drawn by Blender (Cycles) and spoken by a free voice, with no paid service. The first film is "The tower":
an AI repairs one block and the project falls; Kloster shows the change and waits for a yes.

- `scene.py`: the crew (`Helper`: `ask`, `edit`, `agent`, shaped after `brand/*.svg`), the hasty robot (`Bot`), the
  tower, light, and camera.
- `anim.py`: the story. `seek(t)` sets everything for one moment. `anim.py sim` computes the fall.
- `voice.py`: the lines. `audio.py`: voice, music, and effects; the knocks come from the simulated fall.
- `overlay.cjs`: subtitles, the button, and the end card.

Work in a folder outside the repository:

```bash
python3 -m venv env && env/bin/pip install bpy numpy
pip install sherpa-onnx soundfile scipy numpy
mkdir -p m && curl -L https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/sherpa-onnx-supertonic-3-tts-int8-2026-05-11.tar.bz2 | tar xj -C m
echo '{"k1":[12.95,13.6,"k"]}' > talk.json   # when a helper speaks: start, end, who
python3 voice.py                             # l_*.wav and dur.json; then set the times in audio.py and anim.py
env/bin/python anim.py sim
env/bin/python anim.py stills 270 0 4.7 13.4 # look at single moments first, about 2 seconds each
for i in 0 1 2 3; do env/bin/python anim.py frames $i 605 720 1 4 & done; wait   # about 75 minutes on 4 cores
AUDIO_DIR=<audio folder> python3 audio.py && node overlay.cjs
ffmpeg -framerate 24 -i fr/%04d.png -framerate 24 -i ov/%04d.png -i mix.wav -filter_complex \
  "[0:v]scale=1080:1920:flags=lanczos,unsharp=5:5:0.5,eq=contrast=1.06:saturation=1.08[a];[a][1:v]overlay=format=auto,fps=24" \
  -c:v libx264 -crf 17 -pix_fmt yuv420p -c:a aac -b:a 192k -shortest film.mp4
```

Music and effects are Mixkit files and stay out of git. Check the words with speech recognition: write "нейросеть" or
"искусственный интеллект", because the voice reads "ИИ" as one sound.
