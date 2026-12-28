#version 300 es
precision highp float;

out vec4 color;
uniform vec2 size;       // of the canvas in cells
uniform float time;
uniform float day;       // 0 dawn, 1 noon, 2 sunset, 3 night
uniform float cover;     // the height where the sky breaks up into the black page
uniform float pointer;   // -1 at the left edge, 1 at the right one
uniform vec3 trail[14];  // cells where the pointer has been, and how fresh each one is

const int SKY[20] = int[20](
  0xffe0a8, 0xf8b98a, 0x9fc4c0, 0x4f93b0, 0x2a5f86,
  0xe2f5e2, 0xa4dfe0, 0x62b8d8, 0x3a8fc4, 0x2a6ca8,
  0xffd377, 0xff9f55, 0xe5654a, 0x94445a, 0x43304f,
  0x24483a, 0x173630, 0x102725, 0x0c1b1a, 0x0a1112);
const int CLOUD[12] = int[12](
  0xfff1d6, 0xf3c3a4, 0xb88f94,
  0xfffdf0, 0xd5ecec, 0x9ccbdc,
  0xffe7a6, 0xf58a5c, 0x9c4a5c,
  0x2c4a44, 0x1d3633, 0x142826);
const int GRASS[5] = int[5](0x1c4438, 0x2b6a40, 0x4b9145, 0x7dc258, 0xb7e37c);
const int FAR[5] = int[5](0x2b5f66, 0x35747a, 0x4a918c, 0x6fb09a, 0x9ccfae);
const vec3 LAND[4] = vec3[4](
  vec3(1.0, 0.9, 0.86), vec3(1.0), vec3(0.86, 0.56, 0.5), vec3(0.2, 0.36, 0.34));

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
}

float layers(vec2 p) {
  return noise(p) * 0.5 + noise(p * 2.1 + 7.0) * 0.27 + noise(p * 4.3 + 3.0) * 0.15
    + noise(p * 8.7) * 0.08;
}

// Ordered dithering: neighbouring cells switch between two colors at different moments.
float dither(vec2 cell) {
  ivec2 i = ivec2(cell) & 3;
  int order[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  return (float(order[i.y * 4 + i.x]) + 0.5) / 16.0;
}

vec3 rgb(int c) {
  return vec3((c >> 16) & 255, (c >> 8) & 255, c & 255) / 255.0;
}

vec3 sky(int part, int band) {
  return rgb(SKY[part * 5 + clamp(band, 0, 4)]);
}

float ridge(float x, int layer) {
  float s = float(layer);
  float base = layer == 0 ? 0.36 : layer == 1 ? 0.27 : 0.15;
  return base + (noise(vec2(x * (1.9 - s * 0.35) + s * 9.0 + 2.0, s)) - 0.5) * (0.2 - s * 0.02)
    + (noise(vec2(x * 7.0 + s * 3.0, s + 4.0)) - 0.5) * 0.035;
}

void main() {
  vec2 cell = floor(gl_FragCoord.xy);
  float aspect = size.x / size.y, d = dither(cell);
  float onScreen = cell.y / size.y;
  // On a phone the land lies lower, so that it is in the first screen below the text.
  float lower = 0.1 * smoothstep(0.85, 0.65, aspect);
  vec2 q = vec2((cell.x - size.x * 0.5) / size.y, onScreen + lower);

  int from = int(clamp(floor(day), 0.0, 3.0)), to = min(from + 1, 3);
  float part = clamp(day - float(from), 0.0, 1.0);
  float night = smoothstep(2.35, 2.95, day);

  vec2 s = q + vec2(pointer * 0.012, 0);
  int band = int(floor((q.y - 0.28) / 0.72 * 4.4 + (d - 0.5) * 0.85));
  vec3 col = mix(sky(from, band), sky(to, band), part);

  float sunHeight = day < 1.0 ? mix(0.44, 0.78, day) : mix(0.78, 0.4, min(day - 1.0, 1.0));
  vec2 sun = vec2(min(0.42, aspect * 0.28), sunHeight - max(day - 2.0, 0.0) * 0.6);
  float toSun = length(s - sun);
  if (toSun < 0.075 + 0.02 * (1.0 - min(abs(day - 2.0), 1.0))) {
    col = day > 1.4 ? rgb(0xfff0b0) : rgb(0xfffbe0);
  } else if (toSun < 0.13 + d * 0.05) {
    col = mix(col, rgb(0xfff3c4), 0.35);
  }

  if (night > 0.3) {
    float star = hash(cell + 3.0);
    if (star > 0.9935 && q.y > 0.4) {
      col = mix(col, vec3(0.93, 1.0, 0.9), night * step(0.35, fract(star * 917.0 + time * 0.12)));
    }

    // Northern lights
    for (int i = 0; i < 3; i++) {
      float k = float(i);
      float foot = 0.5 + k * 0.09 + 0.07 * sin(s.x * 2.3 + time * 0.16 + k * 2.0)
        + 0.035 * sin(s.x * 6.0 - time * 0.23 + k);
      float above = q.y - foot;
      if (above > 0.0) {
        float ray = exp(-above * (6.5 - k))
          * (0.35 + 0.75 * noise(vec2(s.x * 17.0 + k * 9.0 + time * 0.25, k)))
          * smoothstep(0.0, 0.02, above);
        float level = floor(ray * 5.0 + d * 0.9) / 5.0;
        vec3 light = mix(rgb(0x2e7d55), rgb(0xb2ff7d), clamp(level * 1.25, 0.0, 1.0));
        col = mix(col, light, clamp(level, 0.0, 0.85) * night);
      }
    }

    vec2 moon = vec2(-min(0.5, aspect * 0.3), 0.84);
    if (length(s - moon) < 0.045) {
      col = length(s - moon - vec2(0.018, 0.012)) < 0.04 ? rgb(0x1a3330) : rgb(0xf4f5dc);
    }
  }

  // Clouds
  vec2 wind = vec2(s.x * 1.5 + time * 0.018, q.y * 4.2);
  float thick = layers(wind);
  if (thick - mix(0.53, 0.6, night) - smoothstep(0.45, 0.3, q.y) * 0.2 > 0.0) {
    float above = layers(wind + vec2(-0.05, 0.24)), edge = (d - 0.5) * 0.05;
    int shade = above < thick - 0.045 + edge ? 0 : above < thick + 0.04 + edge ? 1 : 2;
    col = mix(rgb(CLOUD[from * 3 + shade]), rgb(CLOUD[to * 3 + shade]), part);
  }

  // Three rows of hills
  vec3 tint = mix(LAND[from], LAND[to], part);
  for (int layer = 0; layer < 3; layer++) {
    float l = float(layer);
    float x = s.x + pointer * 0.02 * (l + 1.0) + l * 3.7, height = ridge(x, layer);
    float depth = height - q.y;
    if (depth > 0.0) {
      float grain = layers(vec2(x * (9.0 - l * 2.0), depth * (26.0 - l * 6.0)) + l * 5.0);
      float slope = (ridge(x + 0.03, layer) - height) * 7.0;
      int shade = int(floor(clamp((grain - 0.28) * 7.0 + slope + (d - 0.5) * 0.9 - depth * 3.5
        + smoothstep(0.02, 0.0, depth) * 1.3, 0.0, 4.0)));
      col = rgb(layer == 0 ? FAR[shade] : GRASS[shade]) * tint;

      if (layer == 2) {
        float path = abs(s.x - 0.1 - sin(depth * 17.0 + 0.6) * 0.13 * (0.35 + depth * 3.0));
        float width = 0.007 + depth * 0.17;
        if (path < width && depth > 0.004) {
          col = rgb(path < width * 0.62 ? 0xf0e0b2 : 0xcdb887) * tint;
        }
      }
    }

    // The cloister stands on the middle row. Its windows light up in the evening.
    if (layer == 1) {
      float unit = max(1.0, floor(min(size.y, size.x * 1.3) / 105.0));
      // It is 34 units wide. On a phone it moves in from the edge, so that all of it is in the picture.
      float left = floor(min(size.x * 0.5 + min(0.5, aspect * 0.27) * size.y, size.x - 38.0 * unit));
      float ground = floor(ridge((left - size.x * 0.5) / size.y + pointer * 0.052 + 3.7, 1) * size.y - lower * size.y);
      vec2 p = floor((cell - vec2(left, ground - 3.0)) / unit);
      vec3 wall = rgb(0xf2e6c9) * tint, side = rgb(0xc9b490) * tint, roof = rgb(0xc2573a) * tint;
      vec3 window = day > 1.7 ? rgb(0xffa04f) : rgb(0x2c3a3c);

      if (p.x >= 0.0 && p.x < 8.0 && p.y >= 0.0 && p.y < 21.0) {
        bool opening = p.x >= 3.0 && p.x < 5.0 && p.y >= 13.0 && p.y < 17.0;
        col = opening ? window : p.x < 5.0 ? wall : side;
      }
      if (p.y >= 21.0 && p.y < 30.0 && abs(p.x - 3.5) < (30.0 - p.y) * 0.55) {
        col = p.x < 4.0 ? roof : roof * 0.75;
      }
      if (p.x >= 8.0 && p.x < 33.0 && p.y >= 0.0 && p.y < 10.0) {
        bool opening = mod(p.x - 10.0, 5.0) < 2.0 && p.y >= 3.0 && p.y < 7.0;
        col = opening ? window : wall;
      }
      if (p.y >= 10.0 && p.y < 16.0 && p.x >= 8.0 && p.x < 44.0 - p.y) {
        col = mod(p.y, 2.0) < 1.0 ? roof : roof * 0.82;
      }
    }
  }

  // Towards the top, the world breaks up into the blocks of the page.
  vec2 block = floor(cell / 3.0);
  float chance = hash(block + 1.7);
  float over = onScreen + (chance - 0.5) * 0.24 + abs(q.x) / aspect * 0.12 - cover;
  if (over > 0.0) {
    col = vec3(chance > 0.62 && over < 0.3 ? 0.125 - 0.04 * over : 0.079);
  }

  for (int i = 0; i < 14; i++) {
    float fresh = trail[i].z, n = float(i);
    if (fresh > 0.0 && length(block * 3.0 + 1.5 - trail[i].xy) < 4.0 + 6.0 * hash(block + n) * fresh
        && hash(block * 1.3 + n * 3.1) < fresh * 0.8) {
      col = mix(col, rgb(0xb2ff7d), 0.75 * fresh);
    }
  }

  color = vec4(col, 1.0);
}
