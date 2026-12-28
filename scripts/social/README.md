# Short videos for social media

`render.mjs` makes a vertical 1080 × 1920 video with sound from real pictures of the app.
It needs Playwright and ffmpeg.

```powershell
node scripts/social/render.mjs path/to/clip.json path/to/video.mp4
```

- `example.json` is the first clip. Paths in a clip are relative to its file; pictures and sounds stay out of git.
- Take the pictures at a device scale of 4, the way `apps/desktop/e2e/site-pictures.spec.ts` does, with its example
  project. `x`, `y`, and `w` choose the visible part of a picture in CSS pixels.
- Take them from the tag of the newest **published** release, never from unpublished work.
- Say that the project is an example, and promise nothing the app does not do.
- Show the video to the owner first. Publish only after the owner agrees to that video.
