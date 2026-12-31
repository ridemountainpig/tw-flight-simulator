// The shaders: air, clouds, sea, ground and the light on aircraft. Clouds can be seen from below and from inside.
export const common = /* glsl */ `
precision highp float;
precision highp sampler2D;
const float PI = 3.14159265359;
// ACES filmic curve fit by Krzysztof Narkowicz (CC0 or MIT).
vec3 tonemap(vec3 x) {
  x *= 1.05;
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}
vec3 encode(vec3 c) { return pow(tonemap(c), vec3(1.0 / 2.2)); }
// "Hash without Sine", Copyright (c) 2014 David Hoskins, MIT License. Full text in THIRD_PARTY_NOTICES.md.
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}`;

/** Distances in kilometres. x east, y up, z south. */
export const air = /* glsl */ `
const float R = 6371.0;
const vec3 BR = vec3(5.8e-3, 13.5e-3, 33.1e-3);
const vec3 BO = vec3(0.65e-3, 1.88e-3, 0.085e-3);
const float BM = 3.6e-3;
const float SUN = 7.2;
uniform vec3 uEye;        // km
uniform vec3 uSun;
uniform vec2 uDrift;      // clouds carried by the wind, km
uniform float uCover;
uniform float uBase;
uniform float uTop;
uniform float uHaze;
uniform float uPixel;
uniform float uNight;
uniform sampler2D uNoise;
uniform float uFlashSky;
uniform vec3 uShower;     // rain: how much, how patchy, grey gloom under a closed sky

// Air between a point and the sun, in scale heights, when density falls off exponentially. r: distance to the planet's centre in
// scale heights, mu: cosine of the sun's zenith angle. For large r the integral is sqrt(PI * r / 2) * erfcx(mu * sqrt(r / 2)), and
// erfcx(x) is close to 2 / (sqrt(PI) * (x + sqrt(x * x + 2))) (Abramowitz and Stegun 7.1.13).
float slant(float r, float mu) { return 2.0 / (mu + sqrt(mu * mu + 4.0 / r)); }
float airPath(float ground, float alt, float mu) {
  float r = ground + alt, above = exp(-alt) * slant(r, abs(mu));
  if (mu >= 0.0) return above;
  float low = r * sqrt(max(1.0 - mu * mu, 0.0)); // lowest point of a ray that dips first: the whole line, less the part behind us
  return 2.0 * slant(low, 0.0) * exp(min(ground - low, 30.0)) - above;
}
vec3 sunAt(float alt, float mu) {
  alt = max(alt, 0.0);
  float r = 8.0 * airPath(R / 8.0, alt / 8.0, mu);
  float m = 1.2 * airPath(R / 1.2, alt / 1.2, mu);
  float o = 9.0 / (max(mu, 0.0) + 0.12);
  return exp(-(BR * r + BM * 1.1 * m + BO * o));
}
float altAt(vec3 d, float t) { return uEye.y + t * d.y + t * t * (1.0 - d.y * d.y) / (2.0 * (R + uEye.y)); }
vec3 upAt(vec3 d, float t) { return normalize(vec3(d.x * t, R + uEye.y + d.y * t, d.z * t)); }
float reach(vec3 d, float h) {
  float s = 1.0 - d.y * d.y, r = R + uEye.y, gap = uEye.y - h;
  float q = d.y * d.y - 2.0 * s * gap / r;
  if (q < 0.0 || d.y > 0.0 || gap < 0.0) return -1.0;
  return 2.0 * gap / (-d.y + sqrt(q));
}
/** Distance to where the ray climbs to a height above the eye. */
float climb(vec3 d, float h) {
  float s = 1.0 - d.y * d.y, r = R + uEye.y, gap = h - uEye.y;
  float q = sqrt(d.y * d.y + 2.0 * s * gap / r);
  return d.y > 0.0 ? 2.0 * gap / (d.y + q) : (q - d.y) * r / max(s, 1e-5);
}
vec3 skyFill(float mu) {
  vec3 sky = mix(vec3(0.0014, 0.0022, 0.0052), vec3(0.17, 0.30, 0.56), smoothstep(-0.17, 0.42, mu))
       + vec3(0.10, 0.05, 0.05) * exp(-pow((mu - 0.02) / 0.10, 2.0));
  return mix(sky, dot(sky, vec3(0.24, 0.50, 0.26)) * vec3(0.93, 1.0, 1.09) * (1.0 - 0.42 * uShower.z), min(uShower.z * 1.6, 0.92)) + vec3(0.5, 0.55, 0.7) * uFlashSky;
}
vec3 airlight(vec3 d, float far, float jitter, out vec3 T) {
  float cs = dot(d, uSun);
  float pr = 0.0597 * (1.0 + cs * cs);
  float g = 0.78;
  float pm = 0.1194 * (1.0 - g * g) / (2.0 + g * g) * (1.0 + cs * cs) / pow(1.0 + g * g - 2.0 * g * cs, 1.5);
  vec3 depth = vec3(0.0), sum = vec3(0.0);
  for (int i = 0; i < AIR_STEPS; i++) {
    float u = (float(i) + jitter) / float(AIR_STEPS);
    float t = far * u * u;
    float dt = far * 2.0 * u / float(AIR_STEPS);
    float alt = max(altAt(d, t), 0.0);
    float mu = dot(upAt(d, t), uSun);
    float dr = exp(-alt / 8.0), dm = exp(-alt / 1.2) * uHaze;
    vec3 ext = (BR * dr + BM * 1.1 * dm + BO * max(0.0, 1.0 - abs(alt - 25.0) / 15.0)) * dt;
    depth += ext * 0.5;
    vec3 through = exp(-depth);
    vec3 many = skyFill(mu) * 0.055;
    sum += through * dt * (sunAt(alt, mu) * SUN * (BR * dr * pr + BM * dm * pm) + (BR * dr + BM * dm) * many * SUN);
    depth += ext * 0.5;
  }
  T = exp(-depth);
  return sum;
}
vec2 ground(vec3 d, float t) { return uEye.xz + d.xz * t; }
uniform vec4 uOld;       // the sky that is leaving: threshold of the noise, base, top, 0 flat sheet to 1 heaps
uniform vec4 uNew;       // the sky that is arriving
uniform vec4 uFront;     // the front between them: way it travels, how far along it is, half its width; 0 wide = it has passed
uniform vec4 uTower;     // height of the storm towers, old and new; rain, old and new
/** 0 ahead of the front, 1 behind it. */
float behind(vec2 p) { return uFront.w <= 0.0 ? 1.0 : smoothstep(-uFront.w, uFront.w, uFront.z - dot(p, uFront.xy)); }
/** Cells some 10 km wide that rain and grow into towers. Drifts with the clouds. */
float cells(vec2 q, float lod) { return textureLod(uNoise, q.yx / 74.0 + 0.31, max(lod + 2.79, 2.5)).r * 0.68 + textureLod(uNoise, q / 23.0 + 0.17, max(lod + 4.47, 4.0)).r * 0.32; }
/** The cloud over a place: how solid it is, base, top, 0 sheet to 1 heap. lod is log2 of the footprint in km. */
vec4 column(vec2 p, float lod) {
  lod = max(lod, -2.1); // the field only says where clouds stand; anything smaller would show as upright columns
  float k = behind(p); vec4 s = mix(uOld, uNew, k); vec2 q = p - uDrift;
  float n = textureLod(uNoise, q / 160.0, max(lod + 1.68, 0.0)).r * mix(0.50, 0.30, s.w) + textureLod(uNoise, q.yx / 24.0, max(lod + 4.42, 0.0)).r * 0.36 + textureLod(uNoise, q / 5.5, max(lod + 6.54, 0.0)).r * mix(0.14, 0.34, s.w);
  float c = clamp((n - s.x) / 0.115, 0.0, 1.0), top = s.y + (s.z - s.y) * mix(0.72 + 0.28 * c, 0.12 + 0.88 * pow(c, 0.8), s.w), tall = mix(uTower.x, uTower.y, k);
  if (tall > s.z + 0.05) { float w = smoothstep(0.47, 0.72, cells(q, lod - 1.0)); c = max(c, smoothstep(0.0, 0.5, w)); top = mix(top, tall * (0.62 + 0.8 * textureLod(uNoise, q.yx / 48.0 + 0.6, 3.0).r), w * (2.0 - w)); }
  float sag = (textureLod(uNoise, q.yx / 11.0, max(lod + 5.54, 0.0)).r - 0.47) * 0.9 * (1.0 - s.w); // a sheet hangs lower in places
  return vec4(c, s.y - sag * s.y * 0.45, top, s.w);
}
/** Rain falling at a place, 0 to about 1.3. It starts behind the front and stops ahead of it, so the cloud is always there first. */
float rainField(vec2 p, float lod) {
  if (uShower.x < 0.004) return 0.0;
  float k = behind(p), a = mix(uTower.z, uTower.w, uTower.w > uTower.z ? smoothstep(0.45, 1.0, k) : smoothstep(0.0, 0.55, k)); if (a < 0.004) return 0.0;
  return a * mix(1.0, 1.7 * smoothstep(0.42, 0.62, cells(p - uDrift, lod)), uShower.y);
}
/** Sunlight left under the clouds, for something at alt km. */
float cloudShade(vec2 p, float alt, float mu) {
  if (mu < 0.02) return 1.0;
  float base = mix(uOld.y, uNew.y, behind(p)); vec4 c = column(p + uSun.xz / max(mu, 0.12) * max(base + 0.2 - alt, 0.0), -2.0);
  return 1.0 - (0.74 + 0.20 * smoothstep(0.7, 0.93, uCover)) * smoothstep(0.05, 0.45, c.x) * smoothstep(c.z + 0.05, c.y + 0.1, alt);
}
vec3 streets(float l, vec2 p, float foot) {
  l *= l;
  vec3 c = vec3(1.0, 0.50, 0.19) * l * 0.045;
  for (float s = 0.045; s < 1.0; s *= 2.7) {
    vec2 cell = p / s, id = mod(floor(cell), 381.0);
    vec2 rnd = vec2(hash(id), hash(id + 57.0));
    float r = length(fract(cell) - 0.2 - rnd * 0.6) * s;
    float size = max(min(0.05 * s + 0.002, 0.007), foot * 1.1);
    float on = step(rnd.x, clamp(l * 1.6, 0.0, 0.85)) * (0.25 + rnd.y);
    c += mix(vec3(1.0, 0.50, 0.17), vec3(1.0, 0.88, 0.70), rnd.y * rnd.y) * on
       * smoothstep(size, size * 0.25, r) * min(0.75, 0.0012 * s / (foot * foot + 1e-7) + 0.03);
  }
  return c;
}
/** Open water mirrors the sky and breaks the sun into a path of light. */
uniform float uWaves;
vec3 sea(vec3 body, vec3 d, vec2 p, float foot, float mu, vec3 sun, float shade) {
  vec3 ambient = skyFill(mu);
  float a = textureLod(uNoise, p / 0.9, log2(foot / 0.00176)).r - 0.5;
  float b = textureLod(uNoise, p.yx / 0.11, log2(foot / 0.000215)).r - 0.5;
  float cosv = max(-d.y, 0.0);
  float fres = 0.02 + 0.98 * pow(1.0 - cosv, 5.0);
  vec3 h = normalize(uSun - d);
  float glint = exp(-(1.0 / max(h.y * h.y, 0.05) - 1.0) / 0.022);
  vec3 c = body * (sun * max(mu, 0.0) * 2.3 * shade + ambient * 0.55) * 0.75 * (1.0 + a * 0.5 * uWaves + b * 0.3 * uWaves);
  return c + ambient * fres * 0.7 * (1.0 + b * 0.5) + sun * glint * (0.6 + fres * 6.0) * (1.0 + a * 1.4 + b) * shade * smoothstep(-0.02, 0.05, mu);
}`;

/** Sun shadows in two rings around the aircraft. */
export const shadows = /* glsl */ `
uniform highp sampler2DShadow uShade0; uniform highp sampler2DShadow uShade1;
uniform mat4 uShadeM0; uniform mat4 uShadeM1; uniform float uShadeOn;
float tap(highp sampler2DShadow s, vec3 p, float r) {
  float v = 0.0;
  for (int i = 0; i < 4; i++) v += texture(s, vec3(p.xy + vec2(i & 1, i >> 1) * r - r * 0.5, p.z));
  return v * 0.25;
}
float soft(highp sampler2DShadow s, vec3 p, float r) { float v = 0.0; for (int i = 0; i < 9; i++) v += texture(s, vec3(p.xy + (vec2(i % 3, i / 3) - 1.0) * r, p.z)) * float((i & 1) == 0 ? (i == 4 ? 4 : 1) : 2); return v / 16.0; }
float sunlit(vec3 rel, vec3 n) {
  if (uShadeOn < 0.5) return 1.0;
  vec3 a = (uShadeM0 * vec4(rel + n * 0.13, 1.0)).xyz * 0.5 + 0.5;
  if (all(greaterThan(a, vec3(0.01))) && all(lessThan(a, vec3(0.99)))) return soft(uShade0, a - vec3(0.0, 0.0, 0.0007), 1.25 / float(textureSize(uShade0, 0).x));
  vec3 b = (uShadeM1 * vec4(rel + n * 0.5, 1.0)).xyz * 0.5 + 0.5;
  if (all(greaterThan(b, vec3(0.0))) && all(lessThan(b, vec3(1.0)))) return mix(soft(uShade1, b - vec3(0.0, 0.0, 0.0010), 1.35 / float(textureSize(uShade1, 0).x)), 1.0, smoothstep(0.42, 0.5, max(abs(b.x - 0.5), abs(b.y - 0.5))));
  return 1.0;
}`;
const place = /* glsl */ `
uniform vec3 uOrigin;     // this object's origin, from the camera, metres
uniform mat4 uView;       // rotation and projection, camera at the origin
vec4 project(vec3 p, out vec3 rel) {
  rel = p + uOrigin;
  rel.y -= dot(rel.xz, rel.xz) / (2.0 * 6371000.0);
  return uView * vec4(rel, 1.0);
}`;
const out_ = /* glsl */ `
out vec4 color;
vec4 pack(vec3 c, float km) { return vec4(c, exp(-km / 30.0)); }`;
const lamp = /* glsl */ `
uniform vec3 uLampPos; uniform vec3 uLampDir; uniform float uLamp;
uniform vec4 uFire; // light of the afterburner: place from the camera, strength
vec3 fireOn(vec3 rel) { if (uFire.w < 0.001) return vec3(0.0); vec3 d = rel - uFire.xyz; return vec3(1.0, 0.50, 0.20) * uFire.w * 24.0 / (16.0 + dot(d, d)) * smoothstep(2.0, 7.0, length(d)); }
uniform vec4 uFlood[12]; // floodlight masts of the apron nearby: place from the camera, strength
uniform vec2 uFloodAim[12]; // the way their lamps point
/** Light of the masts on a face; without a normal, on level ground. */
vec3 floodOn(vec3 rel, vec3 n) { vec3 sum = vec3(0.0); for (int i = 0; i < 12; i++) { if (uFlood[i].w <= 0.0) break; vec3 d = uFlood[i].xyz - rel; float far = length(d.xz), r = 1.0 / (1.0 + dot(d, d) / 1500.0); sum += uFlood[i].w * r * r * mix(0.35, smoothstep(-0.25, 0.45, -dot(d.xz, uFloodAim[i]) / max(far, 0.1)), smoothstep(2.0, 9.0, far)) * (0.12 + 0.88 * max(dot(n, normalize(d)), 0.0)) * smoothstep(-1.0, 4.0, d.y); } return sum * vec3(1.0, 0.89, 0.72) * uNight; }
uniform vec4 uSpark[4]; uniform vec3 uSparkTone[4]; // fireworks: four lights up the tower, from the camera, on; their colour
vec3 sparkOn(vec3 rel, vec3 n) { if (uSpark[0].w < 0.5) return vec3(0.0); vec3 sum = vec3(0.0); for (int i = 0; i < 4; i++) { vec3 d = uSpark[i].xyz - rel; float q = dot(d, d); sum += uSparkTone[i] * (0.16 + 0.84 * max(dot(n, d) / sqrt(q), 0.0)) / (1.0 + q / 26000.0); } return sum; }
vec3 lampOn(vec3 rel) {
  if (uLamp <= 0.0) return vec3(0.0);
  vec3 to = rel - uLampPos; float r = length(to);
  return smoothstep(0.88, 0.985, dot(to / r, uLampDir)) * uLamp * vec3(1.0, 0.95, 0.85) * min(1.6, 9000.0 / (r * r + 900.0));
}`;
const lit = `${common}
#define AIR_STEPS 1
${air}${shadows}${lamp}`;

/** Lines and panes that fade evenly with distance. */
const smoothLines = /* glsl */ `
/** Share of a pixel covered by a joint of width w every P metres; a is the size of the pixel. Never breaks up into dashes far away. */
float joint(float x, float P, float w, float a) { a = max(a, 1e-4); float d = abs(fract(x / P + 0.5) - 0.5) * P; return mix(clamp(0.5 * (w + a) - d, 0.0, min(w, a)) / a, min(w / P, 1.0), smoothstep(0.35, 0.8, a / P)); }
/** Share of a pixel between lo and hi. */
float band(float f, float lo, float hi, float a) { a = max(a, 1e-4); return clamp((min(hi, f + a * 0.5) - max(lo, f - a * 0.5)) / a, 0.0, 1.0); }
`;
export const terrainVertex = /* glsl */ `
precision highp float; precision highp sampler2D;
in vec3 position;         // x, z from 0 to 1 and 1 in y for the skirt
uniform sampler2D uHeight;
uniform vec4 uTile;       // west and north edge in km, size in km, cells
${place}
out vec3 vRel; out vec2 vUv; out vec2 vP; out float vSkirt;
void main() {
  vSkirt = position.y;
  ivec2 c = ivec2(position.xz * 256.0 + 0.5);
  float size = uTile.z * 1000.0;
  vec2 wide = (position.xz - 0.5) * size * 1.002 + size * 0.5;
  vec3 w = vec3(wide.x, texelFetch(uHeight, c, 0).r - position.y * size * 0.012, wide.y);
  vUv = position.xz; vP = uTile.xy + position.xz * uTile.z;
  gl_Position = project(w, vRel);
}`;
export const terrainFragment = /* glsl */ `
${lit}
in vec3 vRel; in vec2 vUv; in vec2 vP; in float vSkirt; uniform vec4 uOpen; // edges with open sea beyond: west, north, east, south
uniform sampler2D uMap; uniform sampler2D uMask; uniform sampler2D uSlope;
uniform sampler2D uPaint0; uniform sampler2D uPaint1; uniform sampler2D uPaint2; uniform sampler2D uPaint3; uniform vec3 uFine; // the eye, wrapped every 310 m
uniform vec2 uSnow; uniform vec3 uPaintAt0; uniform vec3 uPaintAt1; uniform vec3 uPaintAt2; uniform vec3 uPaintAt3;  // centre from the camera, size
uniform float uWet; uniform float uTime;
${out_}${smoothLines}
vec4 paint(sampler2D s, vec3 at, out float edge) {
  vec2 q = (vRel.xz - at.xy) / at.z;
  edge = 1.0 - smoothstep(0.42, 0.495, max(abs(q.x), abs(q.y)));
  return edge > 0.0 ? texture(s, q + 0.5) : vec4(0.0);
}
void main() {
  float km = length(vRel) / 1000.0;
  vec3 d = vRel / (km * 1000.0);
  vec3 tex = texture(uMap, vUv).rgb;
  vec3 mask = texture(uMask, vUv).rgb;
  float water = smoothstep(0.35, 0.65, mask.r);
  if (vSkirt > 0.001 && water > 0.5) discard; // the sea is level, so it has no gap to hide, and the hanging edge would show as a striped wall
  float e, hard = 0.0, slab = 0.0, left = 1.0; // the finest level that covers the point, and coarser ones only where it runs out
  vec4 pt = vec4(0.0), a = paint(uPaint0, uPaintAt0, e); pt += a * e; left -= e;
  if (left > 0.002) { a = paint(uPaint1, uPaintAt1, e); pt += a * e * left; left *= 1.0 - e; }
  if (left > 0.002) { a = paint(uPaint2, uPaintAt2, e); pt += a * e * left; left *= 1.0 - e; }
  if (left > 0.002) { a = paint(uPaint3, uPaintAt3, e); pt += a * e * left; }
  float field = smoothstep(0.002, 0.006, pt.a); if (pt.a < 0.03) pt = vec4(0.0); water *= 1.0 - field; // the airport's own ground is never water, whatever a shiny roof looked like from space
  // Where no tile follows, the sea is drawn with the sky: fade to the colour it has there.
  vec4 rim = mix(vec4(1.0), vec4(vUv, 1.0 - vUv), uOpen); float brink = max(smoothstep(0.12, 0.01, min(min(rim.x, rim.y), min(rim.z, rim.w))), smoothstep(5.0, 15.0, km));
  vec3 day = pow(tex, vec3(2.2));
  vec2 p = vP;
  vec2 g = (texture(uSlope, vUv).rg - 0.5) * 6.0; vec3 n = normalize(vec3(-g.x, 1.0, -g.y)); float face_ = max(sqrt(abs(dot(d, n))), 0.12); // slopes that face the eye are seen square on
  float foot = max(km * uPixel, 1e-5) / face_;
  float f0 = textureLod(uNoise, p / 9.0, log2(foot / 0.0176)).r - 0.47;
  float f1 = textureLod(uNoise, p / 1.3, log2(foot / 0.00254)).r - 0.47;
  float f2 = textureLod(uNoise, p.yx / 0.17, log2(foot / 0.00033)).r - 0.47;
  float f3 = foot < 0.006 ? textureLod(uNoise, p / 0.021, log2(foot / 0.000041)).r - 0.47 : 0.0;
  vec2 grain = vRel.xz + uFine.xz; float near_ = km * uPixel * 1000.0 / face_, f4 = near_ < 0.045 ? textureLod(uNoise, grain / 3.1, log2(near_ / 0.00605)).r - 0.47 : 0.0, f5 = near_ < 0.22 ? textureLod(uNoise, grain.yx / 15.5, log2(foot * 1000.0 / 0.0303)).r - 0.47 : 0.0; float f7 = foot < 0.02 ? (textureLod(uNoise, p.yx / 0.061, log2(foot / 0.000119)).r - 0.47) * smoothstep(0.02, 0.006, foot) : 0.0; /* patches of a few metres, seen from the tower and on the approach */ f4 *= smoothstep(0.045, 0.012, near_); f5 *= smoothstep(0.22, 0.07, near_); // before their repeats show
  if (field > 0.0) { float g_ = dot(day, vec3(0.3, 0.6, 0.1)); day = mix(day, vec3(0.092, 0.108, 0.040) * (0.6 + 0.8 * smoothstep(0.03, 0.30, g_)), field * 0.62 * smoothstep(0.55, 0.30, g_)); } // kept grass between the runways
  float green = smoothstep(0.0, 0.03, day.g - max(day.r, day.b) + 0.006);
  day *= 1.0 + (f0 * 0.15 + f1 * 0.35 + f2 * mix(0.45, 0.8, green) + f3 * 0.5) * (1.0 - water);
  float town = mask.g * (1.0 - water) * (1.0 - field) * smoothstep(3.5, 8.0, km); if (town > 0.0) { float g_ = dot(day, vec3(0.3, 0.6, 0.1)); day = mix(day, mix(vec3(g_), day, 0.6) * vec3(0.66, 0.67, 0.69) * max(1.0 + f2 * 1.6 + f1 * 0.7, 0.35), smoothstep(0.10, 0.45, town)); } // roofs and the shade of streets, where houses are too far to be drawn
  float farm = 0.0; { float open_ = (1.0 - water) * (1.0 - field) * smoothstep(12.0, 5.0, km) * (1.0 - smoothstep(0.1, 0.4, mask.g)), land = open_ * smoothstep(0.25, 0.7, km); // scrub, furrows and lanes in open country, finer than the picture from space
    if (open_ > 0.0) {
      float f6 = foot < 0.15 ? textureLod(uNoise, p.yx / 0.47, log2(foot / 0.00092)).r - 0.47 : 0.0;
      float flat_ = smoothstep(0.985, 0.998, n.y), scrub = smoothstep(0.03, 0.20, f6 * 0.8 + f2 * 0.55 + f1 * 0.25), wood; vec3 calm = pow(textureLod(uMap, vUv, 2.5).rgb, vec3(2.2)); float tone_ = dot(calm, vec3(0.3, 0.6, 0.1)); wood = smoothstep(0.0, 0.03, calm.g - max(calm.r, calm.b) + 0.006) * smoothstep(0.075, 0.045, tone_);
      day = mix(day, day * vec3(0.46, 0.66, 0.44), land * scrub * mix(0.62, 0.16, flat_)); day *= 1.0 + land * (f2 * 0.5 + f6 * 0.35) * mix(1.0, 0.45, flat_);
      float field_ = flat_ * open_ * (1.0 - wood) * smoothstep(0.015, 0.03, tone_);
      farm = field_; if (field_ > 0.0) { // paddies and vegetable plots in long strips between lanes and ditches
        vec2 big = floor(p / 1.1 + vec2(f0, f1) * 0.10); float h0 = hash(mod(big, 397.0)), an = 0.12 + (h0 - 0.5) * 0.7; vec2 q = mat2(cos(an), -sin(an), sin(an), cos(an)) * p; float wide = 0.026 + 0.020 * hash(mod(big, 397.0) + 9.0), row = floor(q.y / 0.105); q.x += 0.019 * hash(vec2(mod(row, 397.0), 3.0)); vec2 id = mod(vec2(floor(q.x / wide), row), 397.0); float h = hash(id + 5.0), h2 = hash(id + 23.0), fw = foot * 1.2;
        vec3 crop = h < 0.36 ? vec3(0.068, 0.108, 0.034) : h < 0.62 ? vec3(0.098, 0.122, 0.046) : h < 0.78 ? vec3(0.138, 0.130, 0.072) : h < 0.92 ? vec3(0.112, 0.096, 0.066) : vec3(0.078, 0.095, 0.086); crop *= 0.8 + 0.4 * h2; crop *= 1.0 + 0.28 * f2 + 0.18 * sin(q.x * 6.2832 / 0.0021) * smoothstep(0.0011, 0.0004, fw);
        float l = tone_; crop = mix(crop, crop * l / 0.115, 0.6) * (1.0 + 0.14 * f6 + 0.12 * f1); day = mix(day, crop, field_ * 0.90);
        float lane = max(joint(q.x, wide, 0.0014, fw) * 0.8, joint(q.y, 0.105, 0.0034, fw)); day = mix(day, vec3(0.19, 0.19, 0.175), field_ * lane * 0.75); } } }
  float paved_ = smoothstep(0.08, 0.40, mask.g) * (1.0 - water) * (1.0 - field) * smoothstep(9.0, 4.0, km); if (paved_ > 0.0) { float g_ = dot(day, vec3(0.3, 0.6, 0.1)); vec3 lane = vec3(0.105, 0.106, 0.110) * (0.75 + 0.5 * smoothstep(0.0, 0.4, g_)) * (1.0 + f2 * 0.5 + f3 * 0.4), yard = vec3(0.19, 0.185, 0.17) * (1.0 + f2 * 0.6); vec3 floor_ = mix(lane, yard, smoothstep(0.05, 0.12, f2 + f1 * 0.4)); floor_ = mix(floor_, vec3(0.055, 0.085, 0.028), smoothstep(0.13, 0.19, f1 * 0.5 + f2 * 0.9 + 0.05 * green)); day = mix(day, floor_, paved_ * 0.72 * (1.0 - green * 0.6)); }
  // Mown grass and bare soil close to the camera.
  float close = smoothstep(0.9, 0.05, km * min(1.0, uPixel / 0.0013)) * (1.0 - water); // a long lens brings the ground closer
  float lum = dot(day, vec3(0.3, 0.6, 0.1)); day /= 1.0 + max(lum - 0.15, 0.0) * 3.2 * mix(0.35, 1.0, close); // sunburnt satellite pixels
  float patch_ = smoothstep(-0.16, 0.20, f0 * 1.3 + f1 * 0.9), blades = max(1.0 + f2 * 1.0 + f7 * 1.1 + f3 * 1.5 + f5 * 2.0 + f4 * 2.0, 0.2), wild = (1.0 - farm) * clamp(green * 0.8 + 0.35 + field * 0.4, 0.0, 1.0) * smoothstep(0.40, 0.24, lum - field * 0.16 + (f2 + f3 * 0.8 + f5 * 0.6) * 0.30);
  vec3 lawn = mix(vec3(0.100, 0.100, 0.040), mix(vec3(0.042, 0.074, 0.017), vec3(0.070, 0.100, 0.026), f1 + 0.5), clamp(patch_ * 0.8 + 0.12 + green * 0.35 + f7 * 1.5 + f2 * 0.6, 0.0, 1.0)) * blades;
  float mown = 1.0 + 0.05 * sign(sin(dot(p, vec2(0.62, 0.78)) * 6.2832 / 0.012)); lawn *= mix(1.0, mown, smoothstep(0.02, 0.10, km) * smoothstep(0.7, 0.25, km));
  day = mix(day, lawn, close * wild * 0.86);
  day *= 1.0 + farm * close * (f3 * 0.6 + f5 * 1.1 + f4 * 1.3); float bare = close * (1.0 - wild) * (1.0 - farm); // bare earth, gravel and old concrete: stones, tufts along the cracks, damp patches
  if (bare > 0.0) { float stones = smoothstep(0.10, 0.26, f4 + f5 * 0.25), tuft = smoothstep(0.12, 0.24, f5 + f2 * 0.7 + f4 * 0.25) * smoothstep(0.30, 0.10, km); vec3 soil = day * vec3(0.97, 0.94, 0.86) * (1.0 - 0.35 * field) * max(1.0 + f3 * 0.7 + f5 * 0.9 + f4 * 1.1, 0.3); soil = mix(soil, vec3(0.30, 0.29, 0.26) * (0.8 + f5), stones * 0.45); soil = mix(soil, vec3(0.055, 0.080, 0.022) * max(1.0 + f4 * 2.0, 0.3), tuft * 0.8); day = mix(day, soil, bare); }

  { float wood = green * (1.0 - farm) * (1.0 - water) * (1.0 - field) * smoothstep(0.30, 0.12, lum) * smoothstep(0.25, 0.9, km) * smoothstep(45.0, 25.0, km); // crowns and gullies of a forest catch the light
    if (wood > 0.01) { day *= mix(vec3(1.0), vec3(1.42, 0.94, 0.56), wood * 0.85); float st = max(foot * 1.3, 0.008), la = log2(foot / 0.0043), lb = log2(foot / 0.0011); vec2 a = p / 2.2, b = p.yx / 0.56, ea = vec2(st / 2.2, 0.0), eb = vec2(st / 0.56, 0.0); float na = textureLod(uNoise, a, la).r, nb = 0.47; bool fine_ = foot < 0.10;
      vec2 rel = vec2(textureLod(uNoise, a + ea.xy, la).r - na, textureLod(uNoise, a + ea.yx, la).r - na) * 0.11 / st; if (fine_) { nb = textureLod(uNoise, b, lb).r; rel += vec2(textureLod(uNoise, b + eb.yx, lb).r - nb, textureLod(uNoise, b + eb.xy, lb).r - nb) * 0.075 / st; } rel = clamp(rel, -1.4, 1.4); n = normalize(n - vec3(rel.x, 0.0, rel.y) * wood * n.y); day *= 1.0 + wood * ((na - 0.47) * 0.55 + (nb - 0.47) * 0.9 + (foot < 0.04 ? textureLod(uNoise, p / 0.13, log2(foot / 0.00025)).r - 0.47 : 0.0) * 1.6); } }
  float high = uEye.y * 1000.0 + vRel.y + dot(vRel.xz, vRel.xz) / 12742000.0; // season: turning leaves on the slopes, snow on the summits
  float leaves = uSnow.y * smoothstep(900.0, 1900.0, high) * smoothstep(3300.0, 2700.0, high) * smoothstep(0.42, 0.7, f0 + f1 * 0.6 + 0.5) * (1.0 - water); day = mix(day, vec3(day.g * 1.9, day.g * 1.05, day.g * 0.35), leaves * 0.6);
  float snow = smoothstep(uSnow.x - 160.0, uSnow.x + 260.0, high + (f0 * 700.0 + f1 * 260.0)) * smoothstep(0.42, 0.74, n.y + f1 * 0.25) * (1.0 - water); day = mix(day, vec3(0.62, 0.66, 0.72) * (0.92 + 0.3 * f1), snow * 0.94);
  if (pt.a > 0.003) {
    vec3 c = pow(pt.rgb / pt.a, vec3(2.2)); float pale = smoothstep(0.10, 0.22, c.g); slab = pale * pt.a; float white = 1.0 - 0.65 * smoothstep(0.38, 0.55, c.g); c *= max(1.0 + white * (f2 * mix(0.08, 0.20, pale) + f3 * mix(0.09, 0.20, pale) + f5 * mix(0.13, 0.20, pale) + f4 * mix(0.75, 0.80, pale)), 0.3); c *= 1.0 - 0.30 * white * pale * smoothstep(0.17, 0.30, f3 + f5 * 0.5) * smoothstep(0.05, 0.12, f2 + 0.1); /* oil and tyre marks */
    day = mix(day, c, pt.a); hard = pt.a; n = normalize(mix(n, vec3(0.0, 1.0, 0.0), pt.a * 0.5));
  }
  float mu = uSun.y;
  vec3 sun = sunAt(uEye.y + vRel.y / 1000.0, mu);
  float shade = cloudShade(p, uEye.y + vRel.y / 1000.0 + dot(vRel.xz, vRel.xz) / 1.2742e10, mu) * mix(1.0, sunlit(vRel, n), step(0.02, mu));
  float ndl = max(mix(mu, dot(n, uSun), 0.72), 0.0) * smoothstep(-0.02, 0.05, mu);
  vec3 ambient = skyFill(mu);
  day *= 1.0 - uWet * 0.35 * (1.0 - water);
  vec3 c = day * (sun * ndl * 2.3 * shade + (ambient * (0.45 + 0.2 * n.y) + vec3(dot(ambient, vec3(0.45, 0.45, 0.10))) * vec3(1.06, 1.0, 0.92) * 0.75 * smoothstep(0.34, 0.08, mu) * smoothstep(-0.12, 0.0, mu)) /* a low sun leaves the open sky as the main light on level ground */ + lampOn(vRel) + sparkOn(vRel, n) * 0.30 + fireOn(vRel) + vec3(1.0, 0.80, 0.56) * hard * uNight * 0.045 * slab);
  if (hard * uNight > 0.0 && km < 2.5) c += day * hard * floodOn(vRel, vec3(0.0, 1.0, 0.0)) * 0.55;
  if (hard * uNight > 0.0) { // street lamps over the roads and car parks on the town side
    float street = hard * (1.0 - slab) * smoothstep(0.93, 0.80, day.b / max(day.r, 1e-4)) * step(day.r, 0.22) * smoothstep(0.52, 0.66, day.b / max(day.r, 1e-4)); vec2 q = p / 0.036 + vec2(f0, f1) * 0.5; q = fract(vec2(q.x, q.y + 0.5 * mod(floor(q.x), 2.0))) - 0.5;
    c += day * vec3(1.0, 0.76, 0.46) * street * uNight * (0.11 + 0.42 * exp(-dot(q, q) * 11.0));
  }
  if (hard * uWet > 0.0) { // a film of water, puddles in the hollows, rings where drops land
    float pool = smoothstep(-0.05, 0.24, f1 * 0.8 + f2 * 0.5 + f3 * 0.15) * uWet, ring = 0.0; vec2 tilt = vec2(f2, f3) * 0.02;
    if (uShower.x > 0.01 && km < 0.09) { float fall = min(rainField(p, -9.0), 1.0); for (int k = 0; k < 3; k++) { vec2 g = p * 1000.0 * (1.9 + float(k) * 1.3) + float(k) * 3.7, id = mod(floor(g), 401.0); float b = uTime * (1.3 + 0.4 * float(k)) + hash(id + float(k) * 19.0), beat = fract(b), on = step(hash(id + mod(floor(b), 97.0) * 3.0), fall * 0.85); vec2 q = fract(g) - 0.5; float r = length(q), wave = sin((r - beat * 0.42) * 60.0) * smoothstep(0.07, 0.0, abs(r - beat * 0.42)) * (1.0 - beat) * on; ring += wave; tilt += q / max(r, 0.02) * wave * 0.10; ring += smoothstep(0.07, 0.0, r) * smoothstep(0.14, 0.0, beat) * on * 1.5; } ring *= smoothstep(0.09, 0.03, km); }
    vec3 up = normalize(vec3(tilt.x, 1.0, tilt.y)); float cosv = clamp(dot(-d, up), 0.0, 1.0), fres = 0.025 + 0.975 * pow(1.0 - cosv, 5.0); vec3 mirror = mix(ambient, vec3(dot(ambient, vec3(0.3, 0.5, 0.2))), 0.4) * (0.98 + tilt.x * 3.0);
    float gloss = hard * uWet * mix(0.42, 0.92, pool); c = mix(c * (1.0 - 0.30 * pool * hard), mirror, clamp(fres * gloss * 1.15, 0.0, 0.9)); c += (ambient * 0.5 + lampOn(vRel) * 0.35) * max(ring, 0.0) * hard * (0.10 + 0.16 * pool);
  }
  if (water > 0.0) {
    vec3 body = mix(day * vec3(0.7, 0.9, 1.0), vec3(0.006, 0.022, 0.045), mix(0.35 * mask.r, 1.0, brink));
    c = mix(c, sea(body, d, p, foot, mu, sun, shade), water);
  }
  if (uNight > 0.001) c += streets(mask.g, p, foot) * uNight * (1.0 - hard) * smoothstep(0.35, 1.1, km);
  if (water > 0.98 && km > 32.0) discard; // open sea far away belongs to the sky pass
  color = pack(c, km);
}`;

export const treeVertex = /* glsl */ `
precision highp float; precision highp sampler2D;
in vec3 position; in vec3 normal; in vec2 uv; in vec4 iPlace; in vec4 iTone;
uniform float uFade; uniform vec2 uSnow; uniform float uTime; uniform vec3 uNear; // centre of the detailed trees and how far they reach
uniform vec4 uSight; uniform float uSightWide; // from the control tower to the aircraft: trees on that line are left out
${place}
out vec3 vRel; out vec3 vN; out vec3 vC; out float vH; out vec2 vUv; out float vR;
void main() {
  float turn = iTone.a * 6.283, c = cos(turn), s = sin(turn);
  float far = length(iPlace.xz + uOrigin.xz), k = iPlace.w * smoothstep(uFade, uFade * 0.8, far), away = distance(iPlace.xz, uNear.xy);
#ifdef CLOSE
  if (away >= uNear.z) k = 0.0;
#else
  if (away < uNear.z) k = 0.0;
#endif
  if (uSight.w > 0.0) { vec3 r = iPlace.xyz + uOrigin + vec3(0.0, iPlace.w * 0.5, 0.0); float t = dot(r, uSight.xyz); if (t > 0.0 && t < uSight.w && length(r - uSight.xyz * t) < iPlace.w * 0.75 + 2.0 + uSightWide * t / uSight.w) k = 0.0; }
  vec3 v = vec3(c * position.x + s * position.z, position.y, c * position.z - s * position.x);
  v.xz *= 0.8 + 0.4 * fract(iTone.a * 7.0); v.y *= 0.88 + 0.24 * fract(iTone.a * 13.0);
  v.xz += vec2(sin(uTime * 1.3 + iPlace.x), cos(uTime * 1.1 + iPlace.z)) * 0.012 * v.y;
#ifdef CLOSE
  v += sin(uTime * 4.1 + position * 19.0 + iPlace.x) * 0.0035 * step(0.5, uv.x + uv.y);
#endif
  vN = vec3(c * normal.x + s * normal.z, normal.y, c * normal.z - s * normal.x);
  vC = iTone.rgb; float dry = uSnow.y * smoothstep(500.0, 1500.0, iPlace.y) * step(0.78, fract(iTone.a * 23.0)); vC = mix(vC, vec3(vC.g * 1.9, vC.g * (0.75 + 0.5 * fract(iTone.a * 31.0)), vC.g * 0.3), dry * 0.85); vC = mix(vC, vec3(0.5, 0.53, 0.57), smoothstep(uSnow.x - 100.0, uSnow.x + 300.0, iPlace.y) * 0.3); vH = position.y; vUv = uv; vR = length(position - vec3(0.0, 0.62, 0.0));
  gl_Position = project(iPlace.xyz + v * k, vRel);
  if (k <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
export const treeFragment = /* glsl */ `
${lit}
in vec3 vRel; in vec3 vN; in vec3 vC; in float vH; in vec2 vUv; in float vR;
${out_}
void main() {
  float mu = uSun.y, km = length(vRel) / 1000.0; vec3 n = normalize(vN), view = -vRel / (km * 1000.0); vec2 p = uEye.xz + vRel.xz / 1000.0; vec3 bark = vec3(0.0);
#ifdef CLOSE
  float leaf = 0.5; bool wood = vUv.x < -0.5; if (!wood) {
    vec2 g = vUv * 5.0, id = floor(g), q = fract(g) - 0.5; float a = hash(id + floor(vC.rg * 900.0)) * 6.283; q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q; q.x += 0.12 * sin(q.y * 6.0);
    float cut = length(q * vec2(2.9, 1.35)), round_ = length(vUv - 0.5) * 2.0; if (cut > 0.60 + 0.25 * (1.0 - round_) || round_ > 0.86 + 0.14 * hash(id)) discard; leaf = 0.30 + 0.55 * hash(id + 5.0) + 0.12 * smoothstep(0.05, 0.0, abs(q.x)); if (!gl_FrontFacing) n = normalize(n + view * 0.4); } else { bark = vec3(0.085, 0.068, 0.052) * (0.7 + 0.6 * texture(uNoise, vec2(vUv.y * 0.6, vH * 0.8)).r); }
#else
  float leaf = textureLod(uNoise, (p + vRel.y * 0.0007) / 0.012, log2(max(km * uPixel, 1e-6) / 0.0000234)).r, clump = textureLod(uNoise, (p.yx + vec2(vRel.y, -vRel.y) * 0.0009) / 0.034, log2(max(km * uPixel, 1e-6) / 0.0000664)).r, edge = dot(n, view); float size_ = km * uPixel, close_ = smoothstep(0.0016, 0.0004, size_), twig = close_ > 0.0 ? (textureLod(uNoise, (abs(n.y) > 0.62 ? p : vec2(abs(n.x) > abs(n.z) ? p.y : p.x, vRel.y * 0.001)) / 0.0052, log2(max(size_, 1e-7) / 0.0000102)).r - 0.47) * close_ : 0.0; /* leaves of trees that a long lens brings close */ if (edge < 1.15 * clump + 0.7 * leaf - 0.52 + twig * 1.3) discard; n = normalize(n + vec3(leaf - 0.47, clump - 0.40, 0.47 - leaf) * vec3(2.6, 2.2, 2.6) + vec3(clump - 0.47, 0.0, clump - 0.47) * 1.5); leaf = clamp((leaf - 0.47) * 1.7 + (clump - 0.47) * 1.9 + twig * 2.2 + 0.47, 0.0, 1.0); n = normalize(n + vec3(twig, -twig * 0.6, -twig) * 2.6);
#endif
  float ndl = clamp(dot(n, uSun) * 0.6 + 0.4, 0.0, 1.0) * smoothstep(-0.02, 0.08, mu), through = pow(max(dot(-view, uSun), 0.0), 3.0) * 0.5;
  float shade = cloudShade(p, uEye.y + vRel.y / 1000.0 + dot(vRel.xz, vRel.xz) / 1.2742e10, mu) * (0.35 + 0.65 * sunlit(vRel, n)), deep = mix(0.38, 1.12, smoothstep(0.05, 0.36, vR)) * mix(0.55, 1.1, smoothstep(0.25, 0.85, vH));
  vec3 tone = mix(vC, vC * vec3(1.35, 1.12, 0.55), smoothstep(0.55, 0.9, leaf) * 0.5), c = tone * mix(0.55, 1.5, leaf) * (sunAt(uEye.y, mu) * (ndl + through) * 2.0 * mix(1.0, 0.62, smoothstep(0.34, 0.08, mu)) * shade + skyFill(mu) * (0.35 + 0.3 * n.y) + lampOn(vRel) + sparkOn(vRel, n) * 0.30 + vec3(1.0, 0.68, 0.38) * uNight * 0.012) * deep;
  if (bark.r > 0.0) c = bark * (sunAt(uEye.y, mu) * max(dot(n, uSun), 0.0) * 2.0 * shade + skyFill(mu) * 0.4 + lampOn(vRel));
  color = pack(c, km);
}`;

/** Grass blades around the aircraft, left out wherever something is painted on the ground. */
export const bladeVertex = /* glsl */ `
precision highp float; precision highp sampler2D;
in vec3 position; in vec4 iPlace; // x, height, z, seed
uniform sampler2D uPaint0; uniform sampler2D uPaint1; uniform vec3 uPaintAt0; uniform vec3 uPaintAt1; uniform float uTime; uniform vec2 uGust;
${place}
out vec3 vRel; out float vUp; out float vSeed;
float hard(sampler2D s, vec3 at, vec2 p) { vec2 q = (p - at.xy) / at.z; return max(abs(q.x), abs(q.y)) < 0.48 ? textureLod(s, q + 0.5, 0.0).a : -1.0; }
void main() {
  vec2 rel = iPlace.xz + uOrigin.xz; float a = hard(uPaint0, uPaintAt0, rel); if (a < 0.0) a = hard(uPaint1, uPaintAt1, rel);
  float far = length(rel), k = (a > 0.05 ? 0.0 : 1.0) * smoothstep(31.0, 20.0, far) * (0.55 + 0.75 * fract(iPlace.w * 7.0)), t = iPlace.w * 6.283, c = cos(t), s = sin(t);
  vec3 v = vec3(c * position.x + s * position.z, position.y, c * position.z - s * position.x) * k; float w = sin(uTime * 2.3 + iPlace.x * 0.35 + iPlace.z * 0.21) * 0.5 + 0.7; v.xz += uGust * w * position.y * position.y * 5.0 * k;
  vUp = position.y; vSeed = iPlace.w; gl_Position = project(iPlace.xyz + v, vRel); if (k <= 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
export const bladeFragment = /* glsl */ `
${lit}
in vec3 vRel; in float vUp; in float vSeed;
${out_}
void main() {
  float mu = uSun.y, km = length(vRel) / 1000.0; vec2 p = uEye.xz + vRel.xz / 1000.0; vec3 view = -vRel / (km * 1000.0);
  vec3 tone = mix(vec3(0.048, 0.086, 0.017), vec3(0.135, 0.128, 0.050), smoothstep(0.45, 0.95, fract(vSeed * 5.0))) * mix(0.55, 1.45, clamp(vUp / 0.22, 0.0, 1.0));
  float shade = cloudShade(p, uEye.y + vRel.y / 1000.0 + dot(vRel.xz, vRel.xz) / 1.2742e10, mu) * sunlit(vRel, vec3(0.0, 1.0, 0.0)), glow = pow(max(dot(-view, uSun), 0.0), 4.0);
  color = pack(tone * (sunAt(uEye.y, mu) * (max(mu, 0.0) * 1.9 + glow * 0.6) * smoothstep(-0.02, 0.05, mu) * shade + skyFill(mu) * 0.62 + lampOn(vRel)), km);
}`;

/** Walls: along the wall, height, building height and a seed. Shared by boxes and footprints. */
const facade = /* glsl */ `
vec3 facade(vec2 w, float tall, float seed, bool roof, vec3 photo, float km, out float glow, out float shine) {
  glow = 0.0; shine = 0.0;
  float kind = fract(seed * 13.7), tint = fract(seed * 5.3), near = smoothstep(1.4, 0.3, km); vec2 A = fwidth(w);
  if (roof) {
    vec3 r = mix(photo, vec3(0.38, 0.38, 0.36), 0.35); r *= min(1.0, 0.52 / max(max(r.r, max(r.g, r.b)), 0.01)); float stain = textureLod(uNoise, w / 19.0, 1.0).r; vec2 g = w / 5.5, id = floor(g), f = fract(g) - 0.5; float h = hash(id + seed * 91.0);
    if (kind > 0.5 && kind < 0.6) r = mix(vec3(0.24, 0.42, 0.34), vec3(0.45, 0.20, 0.16), step(0.55, tint)) * (0.86 + 0.14 * step(0.12, fract(w.x / 0.8))); // sheet metal rooms
    r *= 0.82 + 0.3 * stain; if (h > 0.80) { float d = length(f - vec2(0.1, -0.1)); r = mix(r, vec3(0.62, 0.64, 0.66) * (0.7 + 0.5 * smoothstep(0.2, -0.2, f.x)), smoothstep(0.24, 0.22, d) * near); r *= 1.0 - 0.45 * smoothstep(0.30, 0.24, length(f - vec2(0.2, 0.0))) * step(0.23, d) * near; }
    else if (h < 0.16) r = mix(r, vec3(0.70, 0.70, 0.68) * (0.8 + 0.2 * step(0.5, fract(f.y * 9.0))), step(abs(f.x), 0.2) * step(abs(f.y), 0.14) * near);
    return r;
  }
  vec3 wall = mix(vec3(0.44, 0.42, 0.38), vec3(0.62, 0.60, 0.56), tint);
  if (kind > 0.9) wall = vec3(0.56, 0.46, 0.38); else if (kind > 0.72) wall = vec3(0.42, 0.33, 0.27); else if (kind > 0.6) wall = vec3(0.50, 0.52, 0.53); else if (kind < 0.12) wall = vec3(0.60, 0.55, 0.46); else if (kind < 0.2) wall = vec3(0.40, 0.45, 0.44);
  wall *= 0.90 + 0.14 * textureLod(uNoise, w / vec2(23.0, 41.0), 3.0).r; wall *= 1.0 - 0.22 * near * smoothstep(0.55, 0.9, textureLod(uNoise, vec2(w.x / 5.0, w.y / 60.0), 0.0).r); // rain streaks
  wall *= 0.96 + 0.04 * step(0.06, fract(w.x / 0.6)) * step(0.06, fract(w.y / 0.3)) * smoothstep(0.25, 0.05, km) ;
  bool glass = tall > 45.0 && kind > 0.45; float wide = 2.7 + 1.5 * fract(seed * 3.1), high = 3.05 + 0.4 * fract(seed * 7.7);
  vec2 g = glass ? vec2(w.x / 1.6, w.y / 3.8) : vec2(w.x / wide, w.y / high), id = floor(g), f = fract(g);
  float seen = smoothstep(2.2, 0.5, km), win, lit_ = step(0.60 + 0.34 * fract(seed * 41.7), hash(id + floor(seed * 977.0))), h = hash(id + 3.0 + seed);
  if (glass) { win = (1.0 - joint(w.x, 1.6, 0.09, A.x)) * band(f.y, 0.24, 1.0, A.y / 3.8); wall = mix(wall, vec3(0.10, 0.17, 0.22) * (0.8 + 0.4 * hash(id)), win * 0.85); shine = win; wall *= 1.0 - 0.35 * smoothstep(0.30, 0.24, f.y) * step(0.20, f.y) * near; }
  else {
    float x0 = mix(0.14, 0.24, h), x1 = 1.0 - x0; vec2 ag = A / vec2(wide, high); win = band(f.x, x0, x1, ag.x) * band(f.y, 0.30, 0.80, ag.y); float pane = win * (1.0 - band(f.x, 0.485, 0.515, ag.x)) * band(f.x, x0 + 0.022, x1 - 0.022, ag.x) * band(f.y, 0.325, 0.775, ag.y);
    vec3 dark = vec3(0.08, 0.10, 0.12) * (0.7 + 0.8 * h), curtain = mix(vec3(0.42, 0.40, 0.36), vec3(0.30, 0.34, 0.38), hash(id + 8.0)); dark = mix(dark, curtain, step(0.62, hash(id + 1.0)) * step(0.5 + 0.25 * h, f.x) * near);
    wall = mix(wall, mix(vec3(0.55), dark, mix(1.0, pane, near)), win * mix(0.35, 0.95, seen)); shine = pane * seen;
    wall *= 1.0 - near * 0.55 * win * smoothstep(0.70, 0.80, f.y); wall *= 1.0 - near * 0.30 * smoothstep(x0 + 0.07, x0, f.x) * win; // depth of the reveal
    wall *= 1.0 - near * 0.40 * (1.0 - win) * smoothstep(0.30, 0.27, f.y) * step(0.20, f.y) * step(x0, f.x) * step(f.x, x1); wall *= 1.0 + near * 0.16 * step(f.y, 0.045);
    if (tint > 0.5) { float b = step(0.06, f.x) * step(f.x, 0.94), rail = b * step(0.06, f.y) * step(f.y, 0.36); vec3 bars = mix(wall * 1.15, wall * 0.55, step(0.45, fract(w.x * 7.0)) * step(0.5, kind)); wall = mix(wall, bars, rail * seen); wall *= 1.0 - 0.45 * b * smoothstep(0.52, 0.36, f.y) * step(0.36, f.y) * seen; }
    else if (hash(id + 21.0) > 0.55) { vec2 q = (f - vec2(0.90, 0.24)) * vec2(wide, high); float ac = step(abs(q.x), 0.38) * step(abs(q.y), 0.28); wall = mix(wall, vec3(0.62) * (0.55 + 0.45 * step(0.05, abs(length(q) - 0.17))), ac * near); wall *= 1.0 - 0.4 * near * step(abs(q.x), 0.38) * step(-0.5, q.y) * step(q.y, -0.28); }
    if (w.y < 3.6 && tall < 40.0) { // ground floor: shop fronts, roller doors, a home's gate, with a board above and a low plinth
      float bay = 4.4 + 1.2 * tint, bx = w.x / bay, no = floor(bx), fx = fract(bx), ax = A.x / bay, hb = hash(vec2(no, floor(seed * 731.0))), y = w.y, in_ = band(fx, 0.05, 0.95, ax);
      vec3 sign_ = 0.18 + 0.62 * vec3(hash(vec2(no, 1.0 + seed)), hash(vec2(no, 2.0 + seed)), hash(vec2(no, 5.0 + seed))), pier = wall * 0.92, front;
      if (hb < 0.45) { front = mix(vec3(0.15, 0.17, 0.18), vec3(0.42, 0.38, 0.31), smoothstep(0.4, 2.4, y) * (0.35 + 0.65 * hash(floor(vec2(w.x / 0.55, y / 0.42)) + seed))); front = mix(front, vec3(0.50, 0.51, 0.52), max(joint(w.x, bay / 3.0, 0.06, A.x), 1.0 - band(y, 0.12, 2.5, A.y))); shine = max(shine, 0.6 * in_ * band(y, 0.12, 2.5, A.y) * seen); glow = 0.55 * in_ * step(y, 2.55); }
      else if (hb < 0.80) front = mix(vec3(0.42, 0.44, 0.45), vec3(0.34, 0.40, 0.44), step(0.6, hb)) * (1.0 - 0.30 * joint(y, 0.11, 0.04, A.y)) * (0.9 + 0.15 * textureLod(uNoise, w / vec2(3.0, 9.0), 1.0).r);
      else { front = mix(vec3(0.30, 0.22, 0.17), vec3(0.27, 0.31, 0.29), step(0.9, hb)) * (1.0 - 0.35 * joint(w.x, 0.62, 0.05, A.x)); front = mix(front, wall, 1.0 - band(fx, 0.22, 0.78, ax)); }
      float board = band(y, 2.62, 3.32, A.y) * step(hb, 0.72); vec3 face = mix(pier, front, in_ * band(y, 0.0, 2.55, A.y)); face = mix(face, mix(sign_, vec3(0.93), step(0.45, hash(floor(vec2(w.x / 0.42, no)) + seed)) * band(fx, 0.2, 0.8, ax) * band(y, 2.80, 3.14, A.y) * 0.85), board * band(fx, 0.02, 0.98, ax));
      face *= 1.0 - 0.45 * in_ * smoothstep(1.9, 2.55, y) * step(y, 2.6); face *= 1.0 - 0.28 * band(y, 0.0, 0.16, A.y); wall = mix(wall, face, seen); win *= 1.0 - seen; if (board > 0.5) glow = 0.9 * step(hb, 0.6); }
    if (w.y > tall - 2.9) wall = mix(wall, wall * 1.12, near); if (abs(w.y - tall + 3.0) < 0.12) wall *= 0.6;
  }
  wall *= 0.80 + 0.20 * smoothstep(-0.2, 2.2, w.y); wall *= 1.0 - 0.35 * near * smoothstep(0.35, 0.0, w.y);
  glow = max(glow, win * lit_ * (glass ? 0.7 : 1.0));
  return wall;
}
vec3 softSky(float mu) { vec3 s = skyFill(mu), b = sunAt(uEye.y, mu) * max(mu, 0.0) * vec3(0.17, 0.155, 0.13); return mix(vec3(dot(s, vec3(0.3, 0.5, 0.2))), s, 0.45) + b; }
vec3 shadeWall(vec3 base, vec3 n, vec3 rel, float glow, float shine) {
  float mu = uSun.y; vec2 p = uEye.xz + rel.xz / 1000.0;
  float ndl = max(dot(n, uSun), 0.0) * smoothstep(-0.02, 0.05, mu);
  vec3 c = base * base * 1.35 * (sunAt(uEye.y, mu) * ndl * 2.2 * cloudShade(p, uEye.y + rel.y / 1000.0, mu) * sunlit(rel, n) + softSky(mu) * (0.62 + 0.18 * n.y) * (0.75 + 0.25 * smoothstep(0.0, 12.0, vW.y)) + lampOn(rel) * max(dot(n, -normalize(rel)), 0.0) + sparkOn(rel, n) * 0.34);
  if (shine > 0.0) { vec3 view = -normalize(rel), r = reflect(-view, n), h = normalize(view + uSun); float fr = 0.05 + 0.95 * pow(1.0 - max(dot(n, view), 0.0), 5.0); c += shine * fr * mix(vec3(0.10, 0.11, 0.10) * max(mu, 0.02), skyFill(mu) * 1.5, smoothstep(-0.05, 0.25, r.y)); c += shine * sunAt(uEye.y, mu) * pow(max(dot(n, h), 0.0), 900.0) * 2.2 * step(0.0, mu); }
  float street = exp(-max(rel.y + uEye.y * 1000.0, 0.0) * 0.0);
  return c + vec3(1.0, 0.72, 0.38) * glow * uNight * 0.26 + base * vec3(1.0, 0.62, 0.3) * uNight * 0.012 * street;
}`;
/** A box, and on its roof the stair room or tin shed that most Taiwanese houses have: heights above 1 are metres over the roof. */
const houseShape = /* glsl */ `
vec3 house(vec3 q, vec4 size, out float shed) {
  vec3 v = q * size.xyz; shed = step(1.0005, q.y) + step(9.0, abs(q.x)); if (shed < 0.5) return v;
  float r = fract(size.w * 37.0), big = step(0.72, r); vec2 mid = vec2(r > 0.5 ? 0.24 : -0.24, 0.22) * size.xz, half_ = min(mix(vec2(0.18), vec2(0.23, 0.26), big) * size.xz, mix(vec2(2.1, 2.4), vec2(5.0, 6.0), big));
  v.xz = mid + (vec2(step(10.0, abs(q.x)), step(0.0, q.z)) * 2.0 - 1.0) * half_; v.y = size.y + (q.y > 1.5 ? step(6.0, size.y) * step(0.30, r) * 2.8 : 0.0) - 0.2; return v;
}`;
export const houseVertex = /* glsl */ `
precision highp float; precision highp sampler2D;
in vec3 position; in vec3 normal; in vec4 iPlace; in vec4 iSize;
uniform float uFade; uniform sampler2D uMap; uniform vec4 uTile;
${place}${houseShape}
out vec3 vRel; out vec3 vN; out vec2 vW; out vec3 vPhoto; flat out vec2 vB;
void main() {
  float c = cos(iPlace.w), s = sin(iPlace.w);
  float far = length(iPlace.xz + uOrigin.xz), k = smoothstep(uFade, uFade * 0.88, far);
  float shed; vec3 v = house(position, iSize, shed); float up = v.y - 2.0; v.y *= k;
  vW = vec2(abs(normal.x) > 0.5 ? v.z + iSize.z * 0.5 : v.x + iSize.x * 0.5, up);
  vB = vec2(iSize.y, shed > 0.5 ? -1.0 - iSize.w : iSize.w);
  vN = vec3(c * normal.x - s * normal.z, normal.y, s * normal.x + c * normal.z);
  vPhoto = textureLod(uMap, iPlace.xz / (uTile.z * 1000.0), 0.0).rgb; if (normal.y > 0.5) vW = v.xz;
  gl_Position = project(iPlace.xyz + vec3(c * v.x - s * v.z, v.y - 2.0, s * v.x + c * v.z), vRel);
  if (k <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
export const blockVertex = /* glsl */ `
precision highp float; precision highp sampler2D;
in vec3 position; in vec3 normal; in vec4 aWall; // along, up, height, seed
uniform sampler2D uMap; uniform vec4 uTile;
${place}
out vec3 vRel; out vec3 vN; out vec2 vW; out vec3 vPhoto; flat out vec2 vB;
void main() {
  vW = aWall.xy; vB = aWall.zw; vN = normal;
  vPhoto = textureLod(uMap, position.xz / (uTile.z * 1000.0), 0.0).rgb; if (normal.y > 0.5) vW = position.xz;
  gl_Position = project(position, vRel);
}`;
export const houseFragment = /* glsl */ `
${lit}
in vec3 vRel; in vec3 vN; in vec2 vW; in vec3 vPhoto; flat in vec2 vB;
${out_}${smoothLines}${facade}
void main() {
  float glow, shine, km = length(vRel) / 1000.0; vec3 n = normalize(vN);
  vec3 base; if (vB.y < 0.0) { float r = fract(-vB.y * 53.0); vec3 tin = r < 0.35 ? vec3(0.24, 0.42, 0.34) : r < 0.6 ? vec3(0.50, 0.24, 0.19) : vec3(0.50, 0.53, 0.55); glow = shine = 0.0; base = n.y > 0.5 ? tin * (1.0 - 0.18 * joint(vW.x, 0.8, 0.12, fwidth(vW.x))) : mix(vec3(0.56, 0.55, 0.51), tin, step(0.5, fract(r * 7.0)) * 0.8) * (0.85 + 0.2 * texture(uNoise, vW / vec2(3.0, 9.0)).r); }
  else base = facade(vW, vB.x, vB.y, n.y > 0.5, vPhoto, km, glow, shine);
  color = pack(shadeWall(base, n, vRel, glow, shine), km);
}`;

/** Airport buildings, vehicles, aircraft and anything else made of plain meshes. */
export const objectVertex = /* glsl */ `
precision highp float;
in vec3 position; in vec3 normal; in vec2 uv; in vec4 aLook; // colour, kind
#ifdef INSTANCED
in vec4 iPlace; in vec4 iTint;
#endif
uniform mat4 uModel; uniform vec2 uFlex; // wing bend, metres at the tip, and half span
${place}
out vec3 vRel; out vec3 vN; out vec2 vUv; out vec4 vLook; out vec3 vTone;
#ifdef TOWER
out float vHigh;
#endif
void main() {
  vec3 p = position, n = normal; vTone = vec3(1.0);
#ifdef INSTANCED
  float c = cos(iPlace.w), s = sin(iPlace.w);
  p = vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z) + iPlace.xyz; n = vec3(c * n.x - s * n.z, n.y, s * n.x + c * n.z); vTone = iTint.rgb;
#endif
#ifdef FLEX
  float out_ = max(abs(p.x) - 2.0, 0.0) / uFlex.y; p.y += uFlex.x * out_ * out_ * step(-uFlex.y * 0.62, p.z);
#endif
#ifdef TOWER
  vHigh = position.y;
#endif
  vN = mat3(uModel) * n; vUv = uv; vLook = aLook;
  gl_Position = project((uModel * vec4(p, 1.0)).xyz, vRel);
}`;
// Kinds: 0 painted metal, 1 glass curtain wall, 2 concrete, 3 rubber, 4 emissive, 5 textured, 6 terminal wall, 7 sign face
export const objectFragment = /* glsl */ `
${lit}
in vec3 vRel; in vec3 vN; in vec2 vUv; in vec4 vLook; in vec3 vTone;
uniform sampler2D uSkin; uniform float uGloss; uniform vec3 uSkyTone; uniform vec3 uBelow; uniform float uCabin; uniform vec4 uLivery; uniform float uFan;
${out_}${smoothLines}
#ifdef TOWER
#define SPARKS 0.05
in float vHigh; uniform float uGlyphOn; uniform float uGlyph[11]; const int TWO[7] = int[7](14, 17, 1, 6, 8, 16, 31); const int NIL[7] = int[7](14, 17, 17, 17, 17, 17, 14); const int SEVEN[7] = int[7](31, 1, 2, 4, 8, 8, 8); uniform vec3 uTier[11]; uniform vec3 uPop[11]; // Taipei 101: colour of the lamps and of the fireworks at every tier
#else
#define SPARKS 0.45
#endif
#ifdef HULL
uniform vec4 uRow[2]; uniform vec4 uDoor[8]; uniform vec4 uCargo[2]; uniform vec3 uMain; uniform vec3 uSecond; uniform vec4 uFrame; uniform vec3 uNace; uniform sampler2D uDecal; uniform float uSpots; uniform float uWear; // frame: nose, tail, style, radius
float rbox(vec2 p, vec2 h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float over(float d, float a) { return smoothstep(a, -a, d); }
/** Colours of the paint at a distance forward and a height. */
vec3 scheme(vec2 p, float part, float a) {
  vec3 white = vec3(0.90, 0.905, 0.91), m = uMain, s = uSecond; float st = uFrame.z, R = uFrame.w, z = p.x / R, y = p.y / R;
  if (st > 8.5) { // business jets: white with thin sweeping lines low on the body that climb into the fin
    if (part > 0.4 && part < 0.6) { float k = y - (st < 9.5 ? 1.95 : 1.75) - 0.32 * (z + 7.0) * (st < 9.5 ? 1.0 : 1.25); vec3 f = mix(white, m, over(abs(k) - 0.17, a)); f = mix(f, s, over(abs(k - 0.30) - 0.045, a)); return mix(f, m, over(abs(k + 0.30) - 0.05, a)); }
    if (st > 10.5) { // low wing twin: a bright band between two dark ones, thin at the nose and widening aft, with a line above that arches down from the cabin door
      if (part > 0.4 && part < 0.6) { float q = y - 1.35 - 0.36 * (z + 7.4), r = y - 1.05 - 0.22 * (z + 7.4); vec3 f = mix(white, s, over(abs(q) - 0.055 * smoothstep(-9.6, -6.6, z) - 0.015, a)); return mix(f, m, over(abs(r) - 0.035 * smoothstep(-9.6, -6.6, z) - 0.012, a)); }
      float w = 0.05 + 0.20 * smoothstep(5.8, -5.0, z), l = -0.42 + 0.10 * smoothstep(5.0, 6.2, z) + 0.62 * smoothstep(-2.2, -8.6, z), d = y - l; vec3 c = mix(white, s, over(abs(d) - w * 0.36, a)); c = mix(c, m, over(abs(d - w * 0.62) - w * 0.17, a)); c = mix(c, m, over(abs(d + w * 0.62) - w * 0.20, a)); float u = l + 0.18 + 0.34 * smoothstep(0.2, -4.2, z) * smoothstep(-9.4, -4.6, z); return mix(c, m, over(abs(y - u) - 0.028 * smoothstep(1.2, -1.5, z), a) * smoothstep(1.2, 0.6, z)); }
    if (st > 9.5) { // a fine double line that bows over the wing and sweeps into the fin
      float l = -0.30 - 0.36 * smoothstep(1.0, 8.4, z) + 0.92 * smoothstep(-1.6, -6.4, z), h = 0.02 + 0.075 * smoothstep(8.6, -5.0, z), f = 1.0 - smoothstep(7.6, 8.8, z), l2 = l - 0.13 - 0.10 * smoothstep(3.0, -1.0, z); vec3 c = mix(white, m, f * over(abs(y - l) - h, a)); c = mix(c, s, f * over(abs(y - l2) - h * 0.55, a)); return mix(c, m, over(y - l2 + 0.16, a) * over(z + 3.9 - (y - l2) * 1.6, a)); }
    float l = -0.34 - 0.26 * smoothstep(2.0, 7.5, z) + 0.10 * smoothstep(9.5, 11.0, z) + 0.95 * smoothstep(-2.6, -8.2, z), h = 0.055 + 0.075 * smoothstep(1.0, -6.0, z); vec3 c = mix(white, m, over(abs(y - l) - h, a)); c = mix(c, s, over(abs(y - l - h - 0.065) - 0.022, a)); c = mix(c, m, over(abs(y - l + h + 0.075) - 0.026, a)); return mix(c, m, over(y - l + h + 0.19 + 0.0, a) * over(z + 3.7 - (y - l) * 1.6, a)); }
  if (st > 7.5) { // long twin aisle: dark fin and tail, the colour runs forward along the belly in a long blade with a gold edge
    if (part > 0.4 && part < 0.6) { float k = z + 9.9 + (y - 1.0) * 0.86; return mix(mix(m, m * 1.5 + 0.03, over(abs(k) - 0.30, a)), s, over(abs(k + 0.42) - 0.055, a)); }
    float l = mix(-0.92, 1.35, smoothstep(-5.2, -9.4, z)) + 0.42 * smoothstep(3.0, 11.0, z) * 0.0, d = y - l + 0.30 * smoothstep(0.0, 9.0, z); vec3 c = mix(white, m, over(d, a)); return mix(c, s, over(abs(d - 0.07) - 0.032, a)); }
  if (st > 6.5) { // long narrow body: three slanting bands at the rear that carry on into the fin, coral line between them
    float k = part > 0.4 && part < 0.6 ? z + 9.55 + (y - 1.0) * 0.92 : z + 7.1 + (y - 0.6) * 0.92; if (part > 0.4 && part < 0.6) { vec3 f = mix(m, m * 1.7 + 0.05, over(abs(k) - 0.26, a)); return mix(f, s, over(abs(k - 0.42) - 0.07, a)); }
    vec3 c = mix(white, m, over(k, a)); c = mix(c, s, over(abs(k - 0.26) - 0.10, a)); c = mix(c, m, over(abs(k - 0.66) - 0.13, a)); return mix(c, mix(white, m, 0.35), over(abs(k - 1.06) - 0.09, a)); }
  if (st > 5.5) { // regional turboprop: a broad wave that climbs into the fin, gold line along its edge
    if (part > 0.4 && part < 0.6) { float k = p.y - 3.1 + (p.x + 12.0) * 0.75; return mix(mix(m, m * 1.35 + 0.05, over(abs(k) - 0.42, a)), s, over(abs(k - 0.62) - 0.085, a)); }
    float l = mix(-0.98, 1.55, smoothstep(-0.5, -10.5, p.x)) + 0.16 * sin(p.x * 0.42 + 0.9) * smoothstep(-9.0, -2.0, p.x), d = p.y - l; vec3 c = mix(white, m, over(d, a)); return mix(c, s, over(abs(d - 0.10) - 0.042, a)); }
  if (st > 4.5) { // light aircraft: two sweeping stripes that run up the fin
    if (part > 0.4) { float d = p.y - 0.62 - (p.x + 4.4) * 0.35; return mix(mix(white, m, over(abs(d - 0.34) - 0.16, a)), s, over(abs(d - 0.60) - 0.035, a)); }
    float l = -0.16 + 0.10 * smoothstep(0.6, -4.6, p.x) + 0.05 * smoothstep(1.2, 2.0, p.x), h = mix(0.075, 0.045, smoothstep(0.0, -4.8, p.x)); vec3 c = mix(white, m, over(abs(p.y - l) - h, a)); return mix(c, s, over(abs(p.y - l + h + 0.045) - 0.016, a)); }
  if (part > 0.4 && part < 0.6) { // fin
    if (st < 0.5) return mix(mix(s, m, over(abs(z + 9.6 + (y - 1.0) * 0.92) - 0.22, a)), vec3(0.9), over(abs(z + 9.2 + (y - 1.0) * 0.92) - 0.05, a));
    if (st < 1.5) return mix(mix(white, m, over(z + 7.0 + (y - 1.0) * 0.62, a)), s, over(abs(z + 6.92 + (y - 1.0) * 0.62) - 0.08, a));
    if (st < 2.5) { float k = z + 9.3 + abs(y - 2.3) * 0.75; return mix(mix(m, s, over(abs(k) - 0.18, a)), s * 1.5, over(abs(k + 0.62) - 0.10, a)); }
    if (st < 3.5) { float k = length(vec2(z + 5.2, y - 5.3)); return mix(mix(m, s, over(abs(k - 3.25) - 0.09, a)), white, over(abs(k - 3.52) - 0.035, a)); }
    float k = length(vec2(z + 9.9, y - 1.2)); return mix(mix(mix(m, s, over(abs(k - 1.55) - 0.17, a)), white, over(abs(k - 2.02) - 0.08, a)), s, over(abs(k - 2.5) - 0.2, a)); }
  if (st < 0.5) { float l = mix(mix(0.10, -0.34, smoothstep(3.0, 8.4, z)), 0.42, smoothstep(-4.0, -9.0, z)), d = y - l; vec3 c = mix(white, m, over(-d, a)); c = mix(c, s, over(abs(d + 0.075) - 0.028, a)); return mix(c, s, over(z + 7.6 + (y - 0.6) * 0.92, a) * step(0.0, 1.0)); }
  if (st < 1.5) { float d = z - 2.4 + abs(y + 0.05) * 1.25; vec3 c = mix(white, m, over(-d, a)); return mix(c, s, over(abs(d + 0.16) - 0.06, a)); }
  if (st < 2.5) { float d = z + 5.0 + abs(y - 0.1) * 0.8; vec3 c = mix(white, m, over(d, a)); c = mix(c, s, over(abs(d - 0.32) - 0.09, a)); return mix(c, m, over(abs(d - 0.62) - 0.045, a)); }
  if (st < 3.5) { float l = mix(mix(0.36, -0.34, smoothstep(4.0, 9.0, z)), -0.72, smoothstep(-2.5, -7.5, z)), d = y - l; vec3 c = mix(white, m, over(-d, a)); return mix(c, s, over(abs(d + 0.06) - 0.026, a)); }
  float k = length(vec2(z + 9.9, y - 1.2)); vec3 c = mix(white, m, over(k - 4.1 + y * 0.35, a)); return mix(c, s, over(abs(k - 4.32 + y * 0.35) - 0.12, a));
}
/** Sika Air's fin: the pale spots of a sika deer, on the coloured part only. Rows are staggered and every spot differs a little. */
vec3 dapple(vec3 c, vec2 q, float a) {
  float cell = 0.62, best = 1.0; vec2 g = vec2(q.x + q.y * 0.55, q.y) / cell, i = floor(g);
  for (int v = -1; v < 2; v++) for (int u = -1; u < 2; u++) { vec2 k = i + vec2(u, v); float h = hash(k + 7.0), n = fract(h * 37.0); vec2 o = g - k - vec2(0.5 + 0.5 * mod(k.y, 2.0) - 0.25, 0.5) - (vec2(h, n) - 0.5) * 0.42; best = min(best, (length(o * vec2(0.84, 1.14)) - 0.165 - 0.09 * fract(h * 91.0)) * cell); }
  return mix(c, vec3(0.95, 0.925, 0.86), over(best, a) * smoothstep(0.12, 0.30, distance(c, vec3(0.90, 0.905, 0.91))));
}
/** What use leaves on an airliner: grime drawn aft along the belly, streaks behind doors and drains, chips where trucks and stairs touch. */
vec3 wear(vec3 c, vec2 p, vec2 side, float a) {
  float R = uFrame.w, v = p.y / R, s1 = texture(uNoise, vec2(p.x / 13.0 + side.x * 0.37, p.y / 0.42)).r, s2 = texture(uNoise, vec2(p.x / 4.6, p.y / 0.13 + side.x * 0.5)).r, fine = texture(uNoise, p / 0.21).r, n = texture(uNoise, p / 2.7 + side.x * 0.21).r;
  float belly = smoothstep(-0.15, -0.95, v), aft = smoothstep(uFrame.x * 0.6, uFrame.y * 0.3, p.x), d = 0.26 * belly * (0.45 + 0.55 * aft) * smoothstep(0.40, 0.68, s1 * 0.65 + s2 * 0.35); vec3 oil = vec3(0.26, 0.21, 0.16);
  for (int i = 0; i < 10; i++) { vec4 q = i < 8 ? uDoor[i] : uCargo[i - 8]; if (i > 7 && side.x > 0.5 || q.x < -900.0) continue; float t = q.x - q.z - p.x, low = p.y - q.y + q.w; if (t > -2.0 * q.z - 0.3 && t < 5.0) { d += 0.16 * step(0.0, t) * exp(-t * 0.7) * exp(-low * low * 26.0) * s2; float sill = smoothstep(0.34, 0.0, abs(low + 0.16)) * step(t, 0.25) * smoothstep(0.02, 0.006, a); c = mix(c, vec3(0.50, 0.51, 0.50), uWear * 0.5 * sill * smoothstep(0.60, 0.74, texture(uNoise, p * vec2(1.7, 2.9)).r * 0.75 + n * 0.25)); } }
  for (int i = 0; i < 4; i++) { float x0 = uFrame.x * 0.52 - float(i) * (uFrame.x - uFrame.y) * 0.17, y0 = -R * (0.80 + 0.09 * hash(vec2(float(i), side.x))), t = x0 - p.x; if (t < 0.0 || t > 6.5) continue; float w = 0.022 + 0.022 * t; d += 0.34 * smoothstep(w, w * 0.2, abs(p.y - y0 + 0.02 * sin(p.x * 1.7))) * exp(-t * 0.42) * (0.55 + 0.6 * s2); }
  float nose = uFrame.x - R * 0.62 - p.x; c = mix(c, vec3(0.42, 0.43, 0.44), uWear * smoothstep(0.02, 0.006, a) * smoothstep(0.30, 0.0, abs(nose)) * smoothstep(0.70, 0.76, fine) * 0.8);
  return mix(c, c * 0.45 + oil * 0.10, clamp(d * uWear * 1.5, 0.0, 0.8));
}
vec3 fuselage(vec2 p, vec2 side, inout float gloss, inout float glow) {
  vec2 w = fwidth(p); float a = max(max(w.x, w.y) * 0.75, 0.0025), R = uFrame.w, part = side.y, near = smoothstep(0.03, 0.006, a);
  if (part > 0.7) { if (side.x > 0.9) return scheme(vec2(p.x, R), 0.0, a / R); float st = uFrame.z; vec3 c = st < 0.5 ? uSecond : st < 2.5 ? uMain : vec3(0.88, 0.885, 0.89); if (st > 8.5 && side.x > 0.15) { bool left = side.x > 0.25; float r = uNace.z, arc = left ? mod(p.y + 3.1416 * r, 6.2832 * r) - 3.1416 * r : 3.1416 * r - p.y; vec2 e = vec2((uNace.x - p.x) / uNace.y, arc / (uNace.y * 0.16) + 0.5); if (!left) e.x = 1.0 - e.x; if (e.x > 0.0 && e.x < 1.0 && e.y > 0.0 && e.y < 1.0) c = mix(c, vec3(0.10, 0.12, 0.17), smoothstep(0.35, 0.65, texture(uDecal, vec2(e.x, e.y * 0.5)).g)); } if (st > 8.5) { // cowl: inlet ring, hinged doors with their latches, reverser buckets with stepped corners
      vec2 N = st < 9.5 ? vec2(-3.40, 4.46) : vec2(-1.60, 2.66); float r = uNace.z, t = (N.x - p.x) / N.y, th = abs(mod(p.y / r + 1.5708, 3.1416) - 1.5708) * r, hw = 0.0022, l = 0.0; vec2 q = vec2(p.x, th);
      l = max(over(abs(t - 0.155) * N.y - hw, a), over(abs(t - 0.655) * N.y - hw, a)); float belt = step(0.155, t) * step(t, 0.655), lower = mod(p.y / r + 6.2832, 6.2832); l = max(l, belt * max(over(abs(lower - 4.712) * r - hw, a), over(abs(th - r * 0.12) - hw, a) * 0.8));
      float step_ = r * (0.62 + 0.16 * smoothstep(0.795, 0.80, t)); l = max(l, step(0.655, t) * over(abs(th - step_) - hw * 1.3, a)); l = max(l, step(r * 0.62, th) * step(th, r * 0.78) * over(abs(t - 0.7975) * N.y - hw * 1.3, a)); l = max(l, step(th, r * 0.62) * over(abs(t - 0.72) * N.y - hw, a));
      float latch = belt * over(max(abs(mod(p.x, N.y * 0.115) - N.y * 0.0575) - 0.022, abs(th - r * 0.12) - 0.007), a); float pin = smoothstep(0.004, 0.001, a) * smoothstep(0.0042, 0.0022, length(vec2(mod(p.x, 0.05) - 0.025, min(abs(th - r * 0.12 - 0.014), 1.0)))) * belt;
      gloss = 1.5; return c * (1.0 - 0.42 * mix(0.25, 1.0, near) * l) * (1.0 - 0.30 * latch * near) * (1.0 - 0.25 * pin) * (1.0 - 0.30 * smoothstep(0.965, 1.0, t)); }
    { float s = texture(uNoise, vec2(p.x / 2.6, p.y / 0.24)).r, s1 = texture(uNoise, vec2(p.x / 7.0, p.y / 0.9)).r; c = mix(c, c * 0.55 + vec3(0.02, 0.017, 0.014), uWear * 0.55 * smoothstep(0.45, 0.78, s * 0.5 + s1 * 0.5)); }
    return c * (1.0 - 0.25 * near * over(abs(fract(p.y * 0.0 + p.x / (R * 0.62)) - 0.5) * R * 0.62 - 0.004, a)); }
  bool small = uFrame.z > 8.5; if (small) gloss = 1.6; vec3 c = scheme(p, part, a / R); if (uSpots > 0.5 && part > 0.4 && part < 0.6 && uFrame.z < 8.5 && abs(uFrame.z - 5.0) > 0.5) c = dapple(c, p / R, a / R); float lum = dot(c, vec3(0.3, 0.55, 0.15)), dark = 0.0;
  if (part > 0.4) { dark = 0.35 * near * over(abs(mod(p.y, 1.5) - 0.75) - (small ? 0.0022 : 0.004), a); if (small) { float v = p.y + p.x * 0.18; dark = max(dark, 0.22 * near * over(abs(mod(v, 0.52) - 0.26) - 0.0015, a)); dark += 0.16 * smoothstep(0.003, 0.0008, a) * smoothstep(0.0045, 0.0022, length(vec2(abs(mod(v, 0.52) - 0.26) - 0.013, mod(p.x, 0.028) - 0.014))); } return c * (1.0 - dark); }
  float seam_ = small ? 0.0018 : 0.004; dark = (small ? 0.24 : 0.30) * near * max(over(abs(mod(p.x + 0.8, R * 1.9) - R * 0.95) - seam_, a), max(over(abs(p.y + R * 0.52) - seam_, a), over(abs(p.y - R * 0.86) - seam_, a)));
  if (!small && abs(uFrame.z - 5.0) > 0.5) dark += 0.10 * smoothstep(0.004, 0.0015, a) * smoothstep(0.35, 0.2, length(fract(vec2(p.x, p.y) / (abs(uFrame.z - 5.0) < 0.5 ? 0.026 : 0.045)) - 0.5)) * step(abs(mod(p.x + 0.8, R * 1.9) - R * 0.95), abs(uFrame.z - 5.0) < 0.5 ? 0.024 : 0.05);
  dark = max(dark, 0.4 * near * over(abs(p.x - uFrame.x + R * (small ? 0.95 : 0.62)) - (small ? 0.0028 : 0.006), a)); // radome
  if (part < 0.1) { // skins between the joints: each sheet a little different, fasteners along every joint, covers low on the body, and what the airflow leaves behind
    float ax = min(a, 0.05), G = R * 0.95, u = p.x + 0.8 + R * 0.475, row = p.y > R * 0.86 ? 3.0 : p.y > R * 0.20 ? 2.0 : p.y > -R * 0.52 ? 1.0 : 0.0; vec2 id = vec2(floor(u / G), row + side.x * 7.0); float h = hash(id + 41.0), from = (fract(u / G) - 0.5) * G, lap = min(abs(p.y - R * 0.20), min(abs(p.y - R * 0.86), abs(p.y + R * 0.52))), ring = G * 0.5 - abs(from), body = step(p.x, uFrame.x - R * 1.4);
    c *= 1.0 + 0.030 * (h - 0.5) * body * smoothstep(0.06, 0.01, a);
    dark = max(dark, body * near * max(0.17 * over(ring - 0.003, ax), 0.15 * over(abs(p.y - R * 0.20) - 0.003, ax) * step(row, 9.0)));
    if (small || abs(uFrame.z - 5.0) < 0.5) { // one tidy row of flush rivets each side of a joint
      float k = uFrame.z > 10.5 || !small ? 0.24 : 0.12, m = min(lap, ring), run = ring < lap ? p.y : p.x; dark += body * k * smoothstep(0.0032, 0.0009, a) * smoothstep(0.0046, 0.0022, length(vec2(m - 0.014, mod(run, 0.028) - 0.014))); }
    else dark += body * 0.13 * smoothstep(0.005, 0.0018, a) * smoothstep(0.34, 0.18, length(fract(p / 0.036) - 0.5)) * step(min(lap, ring), 0.055) * step(0.016, min(lap, ring));
    float h2 = fract(h * 17.0), h3 = fract(h * 53.0); vec2 at = vec2(from - (h2 - 0.5) * G * 0.45, p.y - mix(-0.82, -0.62, h3) * R), half_ = vec2(0.10 + 0.17 * h3, 0.08 + 0.07 * h2); float d = rbox(at, half_, 0.03);
    float cover = step(small ? 0.72 : 0.42, h) * body * step(row, 0.5); dark = max(dark, cover * near * 0.42 * over(abs(d) - 0.0035, ax)); dark = max(dark, cover * 0.45 * smoothstep(0.008, 0.002, a) * over(length(vec2(abs(at.x) - half_.x * 0.6, at.y + half_.y - 0.025)) - 0.009, ax));
    c = mix(c, vec3(0.62, 0.10, 0.08), cover * step(0.86, h) * (small || abs(uFrame.z - 5.0) < 0.5 ? 0.0 : 0.75) * over(abs(d - 0.03) - 0.008, ax));
    if (abs(uFrame.z - 5.0) < 0.5 && p.x > 0.98) { float e = min(abs(p.x - 1.0), min(abs(p.y + 0.02), abs(p.x - 1.86))); dark = max(dark, 0.45 * near * over(e - 0.0018, ax)); float run = abs(p.x - 1.0) < abs(p.y + 0.02) ? p.y : p.x; dark = max(dark, 0.5 * smoothstep(0.005, 0.001, a) * smoothstep(0.0055, 0.0035, length(vec2(min(abs(p.x - 1.0), abs(p.y + 0.02)) - 0.018, mod(run, 0.12) - 0.06)))); }
    float leak = texture(uNoise, vec2(p.x / 9.0 + h * 0.0, p.y / 0.55)).r, down = smoothstep(0.1, -0.9, p.y / R); dark += 0.075 * down * smoothstep(0.52, 0.85, leak); dark += 0.05 * cover * smoothstep(half_.y, 0.0, abs(at.y)) * smoothstep(0.0, -0.1, at.x + half_.x) * smoothstep(-1.5, -0.1, at.x + half_.x);
    if (uFrame.z < 4.5) { vec2 o = p - vec2(uFrame.x - R * 1.75, -R * 0.30); float plate = rbox(o, vec2(0.24, 0.13), 0.02); c = mix(c, vec3(0.70, 0.71, 0.72), 0.55 * over(plate, ax)); c = mix(c, vec3(0.62, 0.10, 0.08), 0.8 * over(abs(plate) - 0.007, ax)); dark = max(dark, 0.7 * over(length(vec2(abs(o.x) - 0.09, o.y)) - 0.014, ax)); }
    dark += 0.22 * smoothstep(uFrame.y + R * 0.9, uFrame.y, p.x) * leak;
  }
  dark += 0.13 * smoothstep(-0.35, -1.0, p.y / R) * texture(uNoise, vec2(p.x / 34.0, p.y / 5.0)).r;
  if (part < 0.1 && !small && uWear > 0.0) c = wear(c, p, side, a);
  if (part < 0.1) {
    float open = 1.0; vec3 mark = lum > 0.45 ? vec3(0.28, 0.30, 0.33) : vec3(0.86);
    bool biz = uFrame.z > 8.5; for (int i = 0; i < 8; i++) { vec4 q = uDoor[i]; if (biz && i == 0 && side.x < 0.5 || uFrame.z > 9.5 && i == 1 && side.x > 0.5) continue; vec2 o = p - q.xy; if (abs(o.x) > 1.2 || abs(o.y) > 1.6) continue; float d = rbox(o, q.zw, 0.17); if (!biz || i == 0) open *= smoothstep(0.10, 0.22, d); if (abs(uFrame.z - 5.0) > 0.5 && !biz) c = mix(c, mark, 0.8 * over(abs(d - 0.045) - 0.018, a)); if (biz && i == 0) { float n_ = fract(p.y * 9.0); dark = max(dark, 0.30 * near * over(abs(d - 0.045) - 0.0015, a)); vec2 g = o - vec2(-q.z * 0.55, 0.02); float box_ = rbox(g, vec2(0.085, 0.035), 0.012); c = mix(c, vec3(0.60, 0.62, 0.64), over(box_, a)); dark = max(dark, 0.6 * over(abs(box_) - 0.0025, a)); dark = max(dark, 0.5 * over(rbox(g, vec2(0.06, 0.009), 0.006), a)); for (int e = -1; e < 2; e += 2) dark = max(dark, 0.45 * near * over(abs(rbox(o - vec2(q.z + 0.012, float(e) * q.w * 0.55), vec2(0.02, 0.05), 0.006)) - 0.002, a)); }
      dark = max(dark, 0.75 * over(abs(d) - (abs(uFrame.z - 5.0) < 0.5 ? 0.002 : biz ? 0.0034 : 0.007), a)); if (q.w > 0.7 && !biz) { float g = over(rbox(o - vec2(0.0, 0.33), vec2(0.085, 0.13), 0.08), a); c = mix(c, vec3(0.05, 0.06, 0.07), g); gloss += g; c = mix(c, vec3(0.45), over(rbox(o - vec2(q.z * 0.45, -0.06), vec2(0.12, 0.04), 0.02), a) * 0.8); c = mix(c, vec3(0.55, 0.57, 0.58), over(rbox(o + vec2(0.0, q.w + 0.05), vec2(q.z, 0.03), 0.01), a)); } }
    for (int i = 0; i < 2; i++) { vec4 q = uRow[i]; if (i == 1 && uFrame.z > 10.5 && side.x > 0.5) continue; if (p.x > q.x || p.x < q.y || abs(p.y - q.z) > 0.6) continue; float k = q.w / 0.533, n = floor((p.x - q.y) / q.w); vec2 o = vec2((fract((p.x - q.y) / q.w) - 0.5) * q.w, p.y - q.z); float mid = q.y + (n + 0.5) * q.w; if (mid + 0.2 * k > q.x) continue; bool gone = false; if (!biz) for (int j = 0; j < 8; j++) { vec4 D = uDoor[j]; if (abs(mid - D.x) < D.z + 0.20 * k + 0.05 && abs(q.z - D.y) < D.w + 0.17 * k) gone = true; } if (gone) continue; bool big = abs(uFrame.z - 3.0) < 0.5; float d = rbox(o, vec2(big ? 0.128 : 0.118, big ? 0.212 : 0.172) * k, 0.112 * k), far = clamp(a / 0.3, 0.0, 1.0); if (biz) { vec2 H = uFrame.z < 9.5 ? vec2(0.345, 0.255) : uFrame.z < 10.5 ? vec2(0.125, 0.165) : vec2(0.19); d = uFrame.z > 9.5 && uFrame.z < 10.5 ? rbox(o, H, 0.075) : (length(o / H) - 1.0) * min(H.x, H.y); k = H.y / 0.172; }
      if (biz) { // glass set into the skin: thin joint, polished ring, dark seal, and a dim cabin behind with the light falling through
        float H = k * 0.172, y = o.y / H, far1 = smoothstep(0.012, 0.05, a), g = over(d, a), h = hash(vec2(n, q.z + side.x)), shade = step(0.84, h) * step(0.35 - fract(h * 7.0) * 0.9, y); dark *= 1.0 - over(d - 0.05, a);
        dark = max(dark, 0.5 * near * open * over(abs(d - 0.050) - 0.0018, a)); c = mix(c, vec3(0.60, 0.62, 0.64) * (0.86 + 0.22 * smoothstep(-0.8, 0.8, y)), over(abs(d - 0.017) - 0.011, a) * open * (1.0 - far1 * 0.6)); c = mix(c, vec3(0.05, 0.052, 0.055), over(abs(d - 0.002) - 0.005, a) * open);
        vec3 in_ = mix(vec3(0.20, 0.215, 0.22), vec3(0.075, 0.085, 0.095), smoothstep(-0.9, 0.75, y + 0.35 * o.x / H)); in_ *= 0.80 + 0.40 * fract(h * 23.0); in_ *= 1.0 - 0.55 * smoothstep(-0.055, 0.0, d) * smoothstep(-0.4, 0.8, y); in_ = mix(in_, vec3(0.74, 0.72, 0.67) * (1.0 - 0.08 * near * step(0.5, fract(o.y / 0.022))), shade);
        c = mix(c, in_, g * open); gloss = mix(gloss, 2.3 - 1.1 * shade, g * open); glow += uCabin * g * open * mix(0.75, 0.25, shade) * (0.55 + 0.45 * fract(h * 13.0)); continue; }
      float ring = over(abs(d - 0.022) - 0.014, a), pane = mix(over(d, a), 0.2 * step(abs(o.y), 0.17 * k + a), smoothstep(0.5, 1.0, far)), h = hash(vec2(n, q.z)), shade = step(0.62, h) * step(0.17 * k - (0.10 + 0.24 * fract(h * 7.0)) * k, o.y);
      c = mix(c, mix(c, vec3(0.62, 0.64, 0.66), 0.7), ring * open); vec3 in_ = mix(vec3(0.045, 0.055, 0.07) + 0.05 * smoothstep(0.1, -0.17, o.y), vec3(0.66, 0.65, 0.62), shade); c = mix(c, in_, pane * open); dark *= 1.0 - pane; gloss += pane * open * (1.0 - shade * 0.6); glow += uCabin * pane * open * mix(0.75, 0.25, shade) * (0.55 + 0.45 * fract(h * 13.0)); }
    if (side.x < 0.5) for (int i = 0; i < 2; i++) { vec4 q = uCargo[i]; float d = rbox(p - q.xy, q.zw, 0.1); dark = max(dark, 0.6 * over(abs(d) - 0.007, a)); }
    vec4 t = vec4(uFrame.x * 0.60, uFrame.x * 0.60 - R * 3.6, R * 0.47, R * 0.47 + R * 0.36); if (uFrame.z > 3.5 && uFrame.z < 4.5) t = vec4(uFrame.x * 0.56, uFrame.x * 0.56 - R * 3.4, 1.05, 2.05); if (uFrame.z > 0.5 && uFrame.z < 1.5) t.xy -= vec2(10.2); 
    if (uFrame.z > 5.5 && uFrame.z < 6.5) t = vec4(5.6, 1.4, 0.60, 1.18); else if (biz || uFrame.z > 4.5 && uFrame.z < 5.5) t = vec4(-900.0, -901.0, 0.0, 1.0); vec2 e = vec2((t.x - p.x) / (t.x - t.y), (p.y - t.z) / (t.w - t.z)); if (side.x < 0.5) e.x = 1.0 - e.x; if (e.x > 0.0 && e.x < 1.0 && e.y > 0.0 && e.y < 1.0) c = mix(c, distance(c, uMain) > 0.45 ? uMain : vec3(0.95), smoothstep(0.35, 0.65, texture(uDecal, vec2(e.x, 0.5 + e.y * 0.5)).r));
    t = vec4(uFrame.y * 0.50, uFrame.y * 0.50 - R * 1.0, R * 0.44, R * 0.44 + R * 0.17); if (biz) t = vec4(-900.0, -901.0, 0.0, 1.0); else if (uFrame.z > 5.5 && uFrame.z < 6.5) t = vec4(-4.6, -6.3, 0.62, 0.86); else if (uFrame.z > 4.5 && uFrame.z < 5.5) t = vec4(-2.0, -3.7, -0.055, 0.235); e = vec2((t.x - p.x) / (t.x - t.y), (p.y - t.z) / (t.w - t.z)); if (side.x < 0.5) e.x = 1.0 - e.x; if (e.x > 0.0 && e.x < 1.0 && e.y > 0.0 && e.y < 1.0) c = mix(c, lum > 0.45 ? vec3(0.12, 0.14, 0.18) : vec3(0.92), smoothstep(0.35, 0.65, texture(uDecal, vec2(e.x, e.y * 0.5)).g)); }
  return c * (1.0 - dark);
}
/** Fighter: paint, joints, fasteners and markings come from a drawn sheet with four views. k: side, tone, laid out from above. */
vec3 viper(vec2 p, vec3 k, inout float gloss) {
  bool up = k.z > 0.5; float z = up ? p.y : p.x, q = up ? abs(p.x) : p.y - uFrame.y, row = up ? (k.y > 0.6 ? 3.0 : 2.0) : (k.x > 0.5 ? 0.0 : 1.0); vec2 at = vec2((uFrame.x - z) / 15.5, clamp(1.0 - q / 4.95, 0.002, 0.998)), gx = dFdx(vec2(z, q)) * vec2(-1.0 / 15.5, -0.25 / 4.95), gy = dFdy(vec2(z, q)) * vec2(-1.0 / 15.5, -0.25 / 4.95);
  vec3 c = textureGrad(uSkin, vec2(at.x, (row + at.y) * 0.25), gx, gy).rgb; float n = texture(uNoise, vec2(z, q) / 5.3).r, f = texture(uNoise, vec2(z, q) / 0.9).r;
  gloss = 0.16 + 0.16 * n; return c * (0.955 + 0.06 * n + 0.035 * f);
}
/** Helicopter: bands of colour or plain olive, panel lines, rows of fasteners, soot behind the exhausts and lettering. k: side, tone (0 body, 0.5 tail), from above. */
vec3 hawk(vec2 p, vec3 k, inout float gloss) {
  vec2 w = fwidth(p); float a = max(max(w.x, w.y) * 0.75, 0.0015), near = smoothstep(0.03, 0.005, a), mil = step(0.02, uMain.g - uMain.b), n1 = texture(uNoise, p / 6.0).r - 0.5, n2 = texture(uNoise, p / vec2(1.6, 0.6)).r; vec3 pale = vec3(0.90, 0.91, 0.91), c = pale;
  if (k.z > 0.5) c = mix(pale, uMain, over(1.55 - abs(p.x), a));
  else { float s = p.x, sweep = mix(-0.36, 0.40, smoothstep(-0.6, -5.2, s)) + 0.10 * smoothstep(1.5, 4.2, s), lo = p.y - sweep; if (k.y > 0.3) { float t = p.y + p.x * 0.9 + 7.4; c = mix(c, uMain, over(-t, a) * step(0.0, p.y)); c = mix(c, vec3(0.20, 0.22, 0.25), over(abs(t + 0.10) - 0.045, a)); } else { c = mix(c, uMain, over(lo, a)); c = mix(c, vec3(0.20, 0.22, 0.25), over(abs(lo - 0.085) - 0.035, a)); } }
  if (mil > 0.5) { c = uMain * (1.0 + 0.18 * n1); gloss = 0.22; } else gloss = 0.9;
  if (k.z < 0.5 && k.y < 0.3) c = mix(c, vec3(0.085), over(abs(p.y - 0.55) - 0.6, 0.4) * smoothstep(3.4, 3.6, p.x) * 0.0);
  float line = 0.0, r; vec2 g = vec2(1.06, 0.52), o = vec2(mod(p.x + 0.12, g.x) - g.x * 0.5, mod(p.y + 0.05, g.y) - g.y * 0.5); float cell = hash(floor((p + vec2(0.12, 0.05)) / g) + k.x * 3.0);
  line = max(line, over(abs(abs(o.x) - g.x * 0.5) - 0.0025, a)); line = max(line, over(abs(abs(o.y) - g.y * 0.5) - 0.002, a) * 0.8); r = rbox(o, vec2(0.16 + 0.18 * cell, 0.10 + 0.07 * fract(cell * 7.0)), 0.03); line = max(line, step(0.45, cell) * 0.8 * over(abs(r) - 0.002, a));
  if (k.z < 0.5 && k.y < 0.3) { float d = rbox(p - vec2(-0.46, -0.24), vec2(0.90, 0.94), 0.10); line = max(line, over(abs(d) - 0.006, a)); d = rbox(p - vec2(2.42, -0.38), vec2(0.62, 1.02), 0.16); line = max(line, over(abs(d) - 0.005, a)); line = max(line, over(abs(p.x + 3.42) - 0.005, a)); line = max(line, over(abs(p.x - 3.62) - 0.004, a) * step(p.y, 0.1)); }
  float rows = min(abs(abs(o.x) - g.x * 0.5 + 0.018), abs(abs(o.y) - g.y * 0.5 + 0.018)); float rivet = smoothstep(0.0045, 0.0015, a) * smoothstep(0.30, 0.16, length(fract(p / 0.032) - 0.5)) * step(rows, 0.016);
  c *= (1.0 + 0.035 * (cell - 0.5)) * (1.0 - 0.34 * near * line - 0.16 * rivet) * (0.95 + 0.08 * n2); c *= 1.0 - 0.16 * smoothstep(-0.7, -1.35, p.y) * n2 * (1.0 - k.z); if (k.z < 0.5) c *= 1.0 - 0.38 * smoothstep(-2.2, -3.4, p.x) * smoothstep(-7.5, -4.0, p.x) * smoothstep(0.30, 0.68, p.y) * (0.5 + n2) * (1.0 - step(0.3, k.y));
  if (k.z < 0.5) for (int i = 0; i < 2; i++) { vec4 t = i == 0 ? (k.y > 0.3 ? vec4(0.0, -1.0, 9.0, 10.0) : vec4(-4.35, -6.55, 0.02, 0.36)) : k.y > 0.3 ? vec4(-8.62, -9.32, 1.0, 1.2) : vec4(3.72, 3.12, -0.36, -0.20); if (i == 1 && k.y < 0.3) continue; vec2 e = vec2((t.x - p.x) / (t.x - t.y), (p.y - t.z) / (t.w - t.z)); if (k.x < 0.5) e.x = 1.0 - e.x; if (e.x > 0.0 && e.x < 1.0 && e.y > 0.0 && e.y < 1.0) { float ink = smoothstep(0.35, 0.65, texture(uDecal, vec2(e.x, (e.y + 1.0 - float(i)) * 0.5)).r); c = mix(c, mil > 0.5 ? vec3(0.05) : dot(c, vec3(0.33)) > 0.55 ? vec3(0.12, 0.13, 0.16) : vec3(0.95), ink * (mil > 0.5 && i == 0 ? 0.0 : 1.0)); } }
  return c;
}
/** Light helicopter: one colour with a pale sweep from the belly up onto the boom, flush rivets, door seams and lettering. k: side, tone (0 body, 0.3 boom, 0.5 fin, 0.7 mast, 0.9 leg), from above. */
vec3 robin(vec2 p, vec3 k, inout float gloss) {
  vec2 w = fwidth(p); float a = max(max(w.x, w.y) * 0.75, 0.001), near = smoothstep(0.02, 0.004, a), n2 = texture(uNoise, p / vec2(1.6, 0.6)).r; vec3 c = uMain, pale = uSecond; gloss = 1.0;
  if (k.z < 0.5 && k.y < 0.4) { float y = mix(-0.36, 0.30, smoothstep(0.15, -1.75, p.x)) + 0.055 * smoothstep(1.2, 2.5, p.x) + max(0.0, -1.75 - p.x) * 0.052, d = p.y - y, t = smoothstep(-5.7, -1.2, p.x);
    c = mix(c, pale, over(abs(d + 0.035) - mix(0.030, 0.060, t), a)); c = mix(c, pale, over(abs(d + 0.135 * mix(0.75, 1.0, t)) - 0.012, a) * step(-1.7, p.x)); }
  if (k.y > 0.4 && k.y < 0.65 && k.z < 0.5) { float t = p.y + p.x * 0.45 + 1.62; c = mix(c, pale, over(abs(t) - 0.07, a)); }
  if (k.y > 0.65 && k.y < 0.8) c = mix(c, pale, over(abs(p.y - 1.42) - 0.045, a));
  float line = 0.0; if (k.y < 0.2 && k.z < 0.5) { float d = rbox(p - vec2(1.125 - 0.14 * p.y, 0.05), vec2(0.43, 0.63), 0.10); line = max(line, over(abs(d) - 0.004, a)); d = rbox(p - vec2(0.38, 0.05), vec2(0.285, 0.63), 0.10); line = max(line, over(abs(d) - 0.004, a)); d = rbox(p - vec2(-0.86, 0.02), vec2(0.40, 0.40), 0.05); line = max(line, over(abs(d) - 0.003, a)); line = max(line, over(abs(p.x + 0.10) - 0.0025, a)); }
  float at = k.y > 0.2 && k.y < 0.4 ? abs(mod(p.x + 0.2, 0.62) - 0.31) : k.y > 0.4 ? abs(mod(p.y, 0.21) - 0.105) : min(abs(p.x + 0.10), abs(p.x + 0.46)); if (k.y > 0.2 && k.y < 0.4) line = max(line, over(abs(at - 0.0) - 0.002, a));
  float rivet = smoothstep(0.004, 0.0012, a) * smoothstep(0.32, 0.16, length(fract(p / 0.026) - 0.5)) * step(abs(at - 0.013), 0.013); if (k.y > 0.85) rivet = 0.0;
  c *= (1.0 - 0.5 * near * line - 0.22 * rivet) * (0.97 + 0.05 * n2);
  if (k.z < 0.5 && k.y > 0.2 && k.y < 0.4) { float y0 = 0.40 + (-1.9 - p.x) * 0.060; vec2 e = vec2((-2.55 - p.x) / 1.05, (p.y - y0 + 0.02) / 0.20); if (k.x < 0.5) e.x = 1.0 - e.x; if (e.x > 0.0 && e.x < 1.0 && e.y > 0.0 && e.y < 1.0) c = mix(c, pale, smoothstep(0.35, 0.65, texture(uDecal, vec2(e.x, (e.y + 1.0) * 0.5)).r)); }
  if (k.z < 0.5 && k.y < 0.2) { vec2 e = vec2((-0.62 - p.x) / 0.44, (p.y - 0.42) / 0.11); if (k.x < 0.5) e.x = 1.0 - e.x; if (e.x > 0.0 && e.x < 1.0 && e.y > 0.0 && e.y < 1.0) c = mix(c, pale, smoothstep(0.35, 0.65, texture(uDecal, vec2(e.x, e.y * 0.5)).r)); }
  return c;
}
/** Army helicopters: one flat colour, bays of riveted sheet with hatches, wear, oil streaks and soot. k: side, tone (0 body, 0.3 engine, 0.5 tail, 0.6 to 0.8 seen from above or below), from above. */
vec3 army(vec2 p, vec3 k, inout float gloss) {
  vec2 w = fwidth(p); float a = max(max(w.x, w.y) * 0.75, 0.0012), near = smoothstep(0.03, 0.005, a), big = step(13.5, uFrame.z), n1 = texture(uNoise, p / 5.0 + k.xy).r, n2 = texture(uNoise, p / vec2(1.5, 0.55) + k.y).r, n3 = texture(uNoise, p / 0.35).r; vec3 c = mix(uMain, uSecond, 0.55 * smoothstep(0.45, 0.75, n1)); gloss = 0.16;
  vec2 g = mix(vec2(0.88, 0.46), vec2(1.27, 0.56), big), q = p + vec2(0.21, 0.09), cell = floor(q / g), o = (fract(q / g) - 0.5) * g; float h = hash(cell + k.x * 3.0 + k.y * 7.0), line = 0.0;
  line = max(line, over(abs(abs(o.x) - g.x * 0.5) - 0.0022, a)); line = max(line, 0.8 * over(abs(abs(o.y) - g.y * 0.5) - 0.0018, a)); float d = rbox(o + vec2(0.06 - 0.12 * h, 0.0), vec2(0.13 + 0.16 * h, 0.09 + 0.06 * fract(h * 7.0)), 0.025); line = max(line, step(0.35, h) * over(abs(d) - 0.0024, a));
  float rows = min(min(abs(abs(o.x) - g.x * 0.5 + 0.017), abs(abs(o.y) - g.y * 0.5 + 0.017)), step(h, 0.35) + abs(d + 0.014)); float rivet = smoothstep(0.0045, 0.0014, a) * smoothstep(0.32, 0.17, length(fract(p / 0.03) - 0.5)) * step(rows, 0.015);
  c *= (0.97 + 0.07 * (h - 0.5)) * (mix(0.90, 0.95, big) + mix(0.20, 0.10, big) * n2) * (1.0 - 0.42 * near * line) * (1.0 - 0.20 * rivet); c = mix(c, c * 1.35 + 0.02, 0.5 * smoothstep(0.62, 0.80, n3) * smoothstep(0.012, 0.0, abs(abs(o.x) - g.x * 0.5)) * near); c *= 1.0 - mix(0.18, 0.05, big) * smoothstep(0.55, 0.85, texture(uNoise, vec2(p.x * 2.6, p.y * 0.25)).r) * (1.0 - k.z);
  vec4 t = vec4(0.0), u = vec4(0.0);
  if (big < 0.5) { if (k.z < 0.5) { if (k.y < 0.2) { t = vec4(-4.75, -5.95, -0.42, -0.14); c *= 1.0 - 0.45 * smoothstep(-2.6, -3.3, p.x) * smoothstep(-6.8, -3.6, p.x) * smoothstep(-0.1, 0.35, p.y) * (0.4 + n2); c *= 1.0 - 0.25 * smoothstep(-0.5, -0.8, p.y) * n1; } else if (k.y < 0.4) { u = vec4(-1.45, -2.25, 0.72, 1.00); c *= 1.0 - 0.6 * smoothstep(-2.55, -3.15, p.x); } } }
  else if (k.z < 0.5) { if (k.y > 0.25 && k.y < 0.35) u = vec4(1.75, -1.15, -1.28, -0.72); if (k.y > 0.35 && k.y < 0.45) c *= 1.0 - 0.4 * smoothstep(-4.8, -5.2, p.x); if (k.y > 0.45 && k.y < 0.6) c *= 1.0 - 0.25 * smoothstep(-5.6, -6.6, p.x) * smoothstep(2.0, 1.2, p.y) * (0.4 + n2); if (k.y < 0.2) { c *= 1.0 - 0.3 * smoothstep(-5.2, -6.6, p.x) * smoothstep(0.2, 1.0, p.y) * (0.4 + n2); } }
  for (int i = 0; i < 2; i++) { vec4 z = i == 0 ? t : u; if (z.x == z.y) continue; vec2 e = vec2((z.x - p.x) / (z.x - z.y), (p.y - z.z) / (z.w - z.z)); if (k.x < 0.5) e.x = 1.0 - e.x; if (e.x > 0.0 && e.x < 1.0 && e.y > 0.0 && e.y < 1.0) c = mix(c, i == 0 ? c * 0.35 : vec3(0.70, 0.72, 0.70), 0.9 * smoothstep(0.35, 0.65, texture(uDecal, vec2(e.x, (e.y + 1.0 - float(i)) * 0.5)).r)); }
  return c;
}
/** Wing skin: x along the span, y the share of the chord. */
vec3 wingSkin(vec2 p, vec3 k, inout float gloss, inout float shine) {
  vec2 w = fwidth(p); float ax = max(w.x * 0.75, 0.003), ay = max(w.y * 0.75, 0.0008), near = smoothstep(0.05, 0.01, ax), up = step(0.6, k.y); if (k.y > 0.7 && k.y < 0.8) { float st = uFrame.z; return mix(vec3(0.86, 0.87, 0.88), st < 0.5 ? uSecond : uMain, st > 3.5 ? 0.0 : smoothstep(0.55, 0.75, (p.x - floor(p.x * 0.5) * 2.0) * 0.5)); }
  vec3 c = k.y > 0.4 && k.y < 0.6 ? uMain : mix(vec3(0.66, 0.68, 0.70), vec3(0.69, 0.71, 0.725), up); float line = 0.0;
  if (k.z < 0.1) { c *= 1.0 - 0.10 * up * over(abs(p.y - 0.39) - 0.24, ay) * step(uFrame.z, 4.5); line = max(line, over(abs(p.y - 0.15) - 0.0012, ay)); line = max(line, over(abs(p.y - 0.62) - 0.0012, ay)); line = max(line, over(abs(mod(p.x, 2.1) - 1.05) - 0.005, ax) * step(0.15, p.y) * step(p.y, 0.62)); if (up < 0.5) line = max(line, 0.8 * over(abs(length(vec2((mod(p.x, 1.05) - 0.525) / 0.26, (p.y - 0.38) / 0.05)) - 1.0) - 0.05, 0.08)); }
  else line = max(line, 0.7 * over(abs(mod(p.x, 1.9) - 0.95) - 0.004, ax));
  float st = uFrame.z; bool light_ = abs(st - 5.0) < 0.5, twin_ = st > 10.5, tail_ = k.z > 0.9;
  if ((k.z < 0.1 || tail_) && p.y < 0.09) { if (twin_ || st > 9.5 && tail_) { float e = over(p.y - 0.062, ay); c = mix(c, vec3(0.045, 0.047, 0.05) * (1.0 + 0.9 * near * step(0.82, fract(p.x / 0.11))), e); gloss = mix(gloss, 0.35, e); } else if (!light_) shine = over(p.y - 0.045, ay); }
  if (st > 8.5) c *= 1.18; if (light_) { c = vec3(0.90, 0.90, 0.885); if (k.z > 0.2 && p.y > 0.76 && k.z < 0.9 || tail_ && p.y > 0.71) { float f = abs(fract(p.x / 0.082) - 0.5) * 2.0; c *= 1.0 - 0.13 * near * smoothstep(0.55, 0.95, f) + 0.05 * near * smoothstep(0.4, 0.0, f); } }
  if (k.z < 0.1) { // sheets, fasteners, spoiler panels and streaks along the chord
    if (st > 8.5 || light_) { float m = light_ ? 0.60 : 1.05, r = min(min(abs(p.y - 0.15), abs(p.y - 0.38)), abs(p.y - 0.62)), e = abs(mod(p.x, m) - m * 0.5); line = max(line, 0.55 * over(e - 0.002, ax) * step(0.05, p.y)); line += 0.5 * smoothstep(0.005, 0.0015, ax) * step(e, 0.018) * step(0.008, e) * smoothstep(0.36, 0.2, abs(fract(p.y * (light_ ? 50.0 : 90.0)) - 0.5)); vec2 g = vec2(mod(p.x, m * 2.0) - m, (p.y - 0.30) * (light_ ? 1.6 : 2.2)); if (up > 0.5) line = max(line, 0.8 * over(abs(length(g) - 0.055) - 0.003, ax) * step(p.x, st > 9.5 || light_ ? 3.2 : 8.0)); c *= 0.95 + 0.09 * texture(uNoise, p * vec2(0.13, 0.9)).r; return c * (1.0 - 0.34 * near * min(line, 1.2)); }
    float bay = floor((p.x + 1.05) / 2.1), h = hash(vec2(bay, floor(p.y * 3.0) + up * 9.0)); c *= 1.0 + 0.035 * (h - 0.5); vec2 e = vec2(abs(mod(p.x, 2.1) - 1.05), min(abs(p.y - 0.15), abs(p.y - 0.62)));
    line += 0.45 * smoothstep(0.006, 0.002, ax) * step(e.x, 0.045) * step(0.014, e.x) * smoothstep(0.36, 0.2, abs(fract(p.y * 90.0) - 0.5)) * step(0.15, p.y) * step(p.y, 0.62); line = max(line, 0.5 * over(abs(p.y - 0.38) - 0.0010, ay) * step(up, 0.5)); line = max(line, up * 0.8 * over(abs(abs(p.y - 0.665) - 0.045) - 0.0014, ay)); line = max(line, up * 0.8 * over(abs(mod(p.x + 0.4, 2.0) - 1.0) - 0.006, ax) * step(abs(p.y - 0.665), 0.045));
    c *= 1.0 - 0.10 * smoothstep(0.45, 0.85, texture(uNoise, vec2(p.x * 0.8, p.y * 0.35 + up * 0.5)).r) * smoothstep(0.1, 0.7, p.y);
    // fluid that weeps out of the hinges, and paint worn through behind the slats
    float cell_ = floor(p.x / 1.4), h4 = hash(vec2(cell_, 5.0 + up)), o4 = abs(p.x - (cell_ + 0.25 + 0.5 * h4) * 1.4), t4 = p.y - (up > 0.5 ? 0.71 : 0.60); c *= 1.0 - uWear * 0.42 * step(0.45, h4) * step(0.0, t4) * smoothstep(0.05 + 0.25 * t4, 0.0, o4) * exp(-t4 * 5.0);
    c = mix(c, vec3(0.50, 0.51, 0.52), uWear * 0.5 * near * smoothstep(0.17, 0.10, p.y) * smoothstep(0.68, 0.76, texture(uNoise, p * vec2(3.5, 9.0)).r)); }
  c *= 0.95 + 0.09 * texture(uNoise, p * vec2(0.13, 0.9)).r; return c * (1.0 - 0.34 * near * min(line, 1.2));
}
#endif
void main() {
  float km = length(vRel) / 1000.0, mu = uSun.y, kind = floor(vLook.a + 0.5), gloss = uGloss, glow = 0.0;
  vec3 view = -vRel / (km * 1000.0), n = normalize(vN); if (dot(n, view) < 0.0) n = -n; vec2 A = fwidth(vUv);
  vec3 base = pow(vLook.rgb, vec3(2.2));
  if (kind == 0.0) base *= pow(vTone, vec3(2.2));
  if (kind == 5.0) { vec3 t = texture(uSkin, vUv).rgb; float hi = max(t.r, max(t.g, t.b)), sat = hi - min(t.r, min(t.g, t.b)); t = mix(t, uLivery.rgb * (0.35 + hi * 0.95), min(uLivery.a, 1.0) * max(smoothstep(0.10, 0.24, sat), step(1.5, uLivery.a) * smoothstep(0.55, 0.35, hi) * smoothstep(0.02, 0.10, hi))); base = pow(t, vec3(2.2)) * 0.86;
    if (uCabin > 0.0) glow = uCabin * smoothstep(0.30, 0.12, dot(t, vec3(0.333))) * smoothstep(0.02, 0.10, t.b - t.r) * 0.6; }
  if (kind == 1.0) { // curtain wall: mullions, spandrels, blinds, and lit halls with columns and people behind the glass
    vec2 g = vUv / vec2(1.5, 3.6), f = fract(g), id = floor(g); vec2 ag = A / vec2(1.5, 3.6); float fine = smoothstep(0.9, 0.15, km), post_ = joint(vUv.x, 1.5, 0.082, A.x), beam = joint(vUv.y, 3.6, 0.16, A.y), slab = mix(band(f.y, 0.0, 0.17, ag.y), 0.17, smoothstep(0.35, 0.8, ag.y)), bar = max(post_, beam); vec3 tx = normalize(cross(vec3(0.0, 1.0, 0.0), n)); vec3 iv = -view; vec2 e = vUv + vec2(dot(iv, tx), iv.y) / max(-dot(iv, n), 0.25) * 4.0; vec2 back = fract(e / vec2(7.5, 3.6));
    vec3 in_ = mix(vec3(0.050, 0.052, 0.050), vec3(0.018, 0.022, 0.026), back.y); in_ = mix(in_, vec3(0.16, 0.155, 0.14), step(back.x, 0.09)); in_ = mix(in_, vec3(0.20, 0.19, 0.16), step(0.93, back.y) * step(0.5, fract(e.x / 2.5))); in_ = mix(in_, vec3(0.02, 0.025, 0.035) + 0.05 * hash(floor(e / vec2(0.7, 3.6))), fine * step(back.y, 0.40 + 0.08 * hash(floor(e / vec2(0.7, 3.6)) + 7.0)) * step(0.88, hash(floor(e / vec2(0.7, 3.6)) + 4.0)) * step(abs(fract(e.x / 0.7) - 0.5), 0.24));
    float blind = step(0.86, hash(vec2(floor(id.x / 4.0), id.y) + 2.0)) * step(0.55, f.y); in_ = mix(in_, vec3(0.20, 0.20, 0.19), blind * 0.7 * fine); float deep = smoothstep(0.10, 0.34, max(vLook.r, max(vLook.g, vLook.b)) - min(vLook.r, min(vLook.g, vLook.b))); vec3 stain = vLook.rgb * vLook.rgb * 0.62; in_ = mix(in_, in_ * 0.4 + stain * 0.8, deep * 0.85); vec3 panel = mix(vec3(0.13, 0.17, 0.19), stain * 0.9, deep); base = mix(mix(in_, panel, slab * 0.8), vec3(0.42, 0.43, 0.44), bar); base *= 1.0 - 0.35 * fine * smoothstep(0.12, 0.055, f.x) * (1.0 - bar); gloss = mix(1.5, 0.25, bar); n = normalize(n + (vec3(hash(id), hash(id + 1.0), hash(id + 2.0)) - 0.5) * 0.012 * (1.0 - bar));
    glow = (1.0 - bar) * (1.0 - slab * 0.8) * uNight * (0.16 + 0.55 * pow(hash(floor(g / vec2(5.0, 1.0))), 2.0)) * 0.42 * (0.5 + 6.0 * dot(in_, vec3(0.33))); }
  if (kind == 6.0) { vec2 g = vUv / vec2(4.0, 4.2), f = fract(g); float fine = smoothstep(0.8, 0.1, km), w = band(f.x, 0.17, 0.83, A.x / 4.0) * band(f.y, 0.30, 0.76, A.y / 4.2), pane = w * (1.0 - band(f.x, 0.488, 0.512, A.x / 4.0)) * band(f.x, 0.185, 0.815, A.x / 4.0) * band(f.y, 0.32, 0.745, A.y / 4.2) * (1.0 - band(f.y, 0.60, 0.612, A.y / 4.2)); base *= 0.93 + 0.14 * texture(uNoise, vUv / vec2(9.0, 27.0)).r; base *= 1.0 - 0.35 * max(joint(vUv.x, 4.0, 0.03, A.x), joint(vUv.y, 4.2, 0.03, A.y)); base *= 1.0 - 0.10 * band(f.y, 0.0, 0.055, A.y / 4.2); float dim = hash(floor(g)); vec3 in_ = mix(vec3(0.025, 0.040, 0.050) * (0.7 + 0.8 * dim), vec3(0.24, 0.235, 0.215), step(0.55, dim) * step(0.76 - 0.36 * fract(dim * 9.0), f.y) * (0.75 + 0.25 * joint(vUv.y, 0.09, 0.045, A.y))); in_ += 0.05 * smoothstep(0.45, 0.30, f.y); base = mix(base, mix(vec3(0.34), in_, pane), w); base *= 1.0 - 0.55 * fine * w * smoothstep(0.69, 0.76, f.y) - 0.35 * fine * w * smoothstep(0.215, 0.17, f.x); base *= 1.0 + 0.25 * band(f.x, 0.155, 0.845, A.x / 4.0) * band(f.y, 0.275, 0.30, A.y / 4.2); base *= 1.0 - 0.28 * fine * band(f.x, 0.17, 0.83, A.x / 4.0) * smoothstep(0.12, 0.275, f.y) * step(f.y, 0.275) * texture(uNoise, vec2(vUv.x / 1.7, vUv.y / 40.0)).r; if (dim > 0.42 && fract(dim * 31.0) > 0.45) { vec2 q = (f - vec2(0.915, 0.16)) * vec2(4.0, 4.2); float ac = band(q.x, -0.30, 0.30, A.x) * band(q.y, -0.24, 0.24, A.y); base = mix(base, vec3(0.50) * (0.45 + 0.55 * smoothstep(0.0, 0.03, abs(length(q + vec2(0.08, 0.0)) - 0.16))), ac * fine); base *= 1.0 - 0.45 * fine * band(q.x, -0.30, 0.34, A.x) * band(q.y, -0.42, -0.24, A.y); } gloss = pane; glow = pane * uNight * step(0.35, hash(floor(g))) * 0.35; }
  if (kind > 13.5 && kind < 19.5) { // the ways an airport building is clad
    base *= kind == 18.0 ? 0.66 : 0.76;
    float fine = smoothstep(0.9, 0.12, km), dirt = texture(uNoise, vUv / vec2(11.0, 31.0)).r;
    if (kind == 14.0) { vec2 g = vUv / vec2(3.0, 1.25), f = fract(g); base *= 0.95 + 0.08 * hash(floor(g)) * fine; base *= 1.0 - 0.45 * max(joint(vUv.x, 3.0, 0.022, A.x), joint(vUv.y, 1.25, 0.022, A.y)); base *= 0.92 + 0.14 * dirt; gloss = 0.7; }
    else if (kind == 15.0) { float f = abs(fract(vUv.x / 0.36) - 0.5) * 2.0, w = smoothstep(0.35, 0.05, km) * smoothstep(0.20, 0.08, A.x); base *= mix(0.93, 0.76 + 0.30 * smoothstep(0.15, 0.85, f), w); base *= 1.0 - 0.3 * joint(vUv.y, 3.0, 0.036, A.y); base *= 0.86 + 0.22 * dirt; gloss = 0.35; }
    else if (kind == 16.0) { vec2 g = vUv / vec2(1.7, 4.0), f = fract(g), id = floor(g); vec2 ag = A / vec2(1.7, 4.0); float w = band(f.y, 0.30, 0.80, ag.y), pane = w * (1.0 - joint(vUv.x, 1.7, 0.085, A.x)) * band(f.y, 0.325, 0.785, ag.y), h = hash(id); base *= 0.94 + 0.10 * dirt; base *= 1.0 - 0.3 * joint(vUv.y, 4.0, 0.048, A.y) * (1.0 - w); vec3 in_ = mix(vec3(0.025, 0.035, 0.045), vec3(0.18, 0.18, 0.17), step(0.7, h) * step(0.55 + 0.2 * fract(h * 9.0), f.y)); base = mix(base, mix(vec3(0.30), in_, pane), w); gloss = pane * 1.4; glow = pane * uNight * step(0.4, hash(id + 5.0)) * 0.4; }
    else if (kind == 17.0) { vec2 g = vUv / vec2(6.0, 4.6), f = fract(g); float h = hash(vec2(floor(g.x), 3.0)), in_x = step(0.10, f.x) * step(f.x, 0.90) * step(f.y, 0.80); base *= 0.90 + 0.16 * dirt; base *= 1.0 - 0.25 * joint(vUv.x, 6.0, 0.05, A.x);
      if (h < 0.38) base = mix(base, vec3(0.30, 0.32, 0.33) * (0.80 + 0.25 * step(0.35, fract(vUv.y / 0.16))), in_x); else if (h < 0.62) { base = mix(base, vec3(0.016, 0.018, 0.020) + 0.06 * step(0.72, f.y) * step(0.8, fract(vUv.x / 1.5)), in_x); glow = in_x * uNight * 0.12; } else { float door = step(abs(f.x - 0.3), 0.075) * step(f.y, 0.48); base = mix(base, vec3(0.10, 0.13, 0.17), door); float win = step(abs(f.x - 0.66), 0.2) * step(0.3, f.y) * step(f.y, 0.56); base = mix(base, vec3(0.03, 0.04, 0.05), win); gloss = win; glow = win * uNight * 0.25; }
      base = mix(base, mix(vec3(0.60, 0.42, 0.02), vec3(0.02), step(0.5, fract((vUv.x + vUv.y) / 0.6))), step(f.y, 0.07) * step(abs(abs(f.x - 0.5) - 0.42), 0.022)); }
    else if (kind == 18.0) { base *= 1.0 - 0.34 * joint(vUv.x, 0.5, 0.05, A.x); base *= 0.86 + 0.24 * texture(uNoise, vUv / vec2(5.0, 40.0)).r; gloss = 0.6; }
    else { vec2 g = vUv / vec2(1.2, 0.8); g.x += 0.5 * mod(floor(g.y), 2.0); vec2 f = fract(g); float vein = texture(uNoise, vUv / 3.1 + hash(floor(g))).r; base *= 0.80 + 0.32 * vein + 0.10 * hash(floor(g)); base *= 1.0 - 0.3 * max(joint(vUv.y, 0.8, 0.015, A.y), joint(vUv.x + 0.6 * mod(floor(g.y), 2.0), 1.2, 0.015, A.x)); gloss = 0.5; }
  }
#ifdef HULL
  float shine = 0.0;
  if (kind == 10.0) base = pow(fuselage(vUv, vLook.rg, gloss, glow), vec3(2.2));
  if (kind == 12.0) base = pow(wingSkin(vUv, vLook.rgb, gloss, shine), vec3(2.2));
  if (kind == 20.0) base = pow(viper(vUv, vLook.rgb, gloss), vec3(2.2));
  if (kind == 21.0) base = pow(uFrame.z > 12.5 ? army(vUv, vLook.rgb, gloss) : uFrame.z > 11.5 ? robin(vUv, vLook.rgb, gloss) : hawk(vUv, vLook.rgb, gloss), vec3(2.2));
  if (kind == 11.0) gloss = 2.6;
  if (kind == 13.0) { shine = 1.0; if (vLook.r + vLook.g < 0.01) base = vec3(0.78, 0.79, 0.80); }
#endif
#ifdef TOWER
  vec3 extra = vec3(0.0); {
    bool body = vHigh > 118.0 && vHigh < 386.8; float t = body ? 1.0 + floor((vHigh - 118.0) / 33.6) : vHigh <= 118.0 ? 0.0 : vHigh < 445.0 ? 9.0 : 10.0, f = body ? fract((vHigh - 118.0) / 33.6) : vHigh <= 118.0 ? clamp(vHigh / 118.0, 0.0, 1.0) : fract((vHigh - 386.8) / 29.5);
    int i = int(t); vec3 wash = uTier[i], pop = uPop[i]; if (vHigh <= 118.0) pop *= f * f;
    if (kind == 26.0) { color = pack(uTier[int(vLook.r * 16.0 + 0.5)] * 5.0 + uPop[int(vLook.r * 16.0 + 0.5)] * 0.2 + vec3(0.012), km); return; }
    float up = 0.10 + 0.95 * exp(-f * 4.2) + 0.20 * f * f * f, fire = 0.16 + 0.75 * f * f * f + 0.75 * exp(-f * 5.5); // lamps stand at the foot of a tier, fireworks leave from the setbacks above and below it
    if (kind == 25.0) { // double panes in a grid: posts every 1.47 m, a spandrel at every floor
      vec2 g = vec2(vUv.x / 2.9333 + 0.5, vUv.y / 4.2), id = floor(g); float fy = fract(g.y), post_ = joint(vUv.x, 1.4667, 0.10, A.x), slab = band(fy, 0.0, 0.20, A.y / 4.2), rail = joint(vUv.y - 2.6, 4.2, 0.09, A.y), bar = max(post_, rail);
      vec3 pane = vec3(0.030, 0.085, 0.072) * (0.8 + 0.5 * hash(floor(vec2(vUv.x / 1.4667, g.y)) + t * 17.0)); base = mix(mix(pane, vec3(0.10, 0.19, 0.165), slab), vec3(0.33, 0.38, 0.36), bar); gloss = mix(1.9, 0.4, bar);
      float room = step(0.87, hash(mod(id, 97.0) + t * 31.0 + floor(vN.x * 3.0) * 5.0 + floor(vN.z * 3.0) * 11.0)) * (1.0 - bar) * (1.0 - slab); extra += vec3(1.0, 0.80, 0.52) * room * uNight * (0.015 + 0.075 * hash(id + 9.0)) * (0.55 + 0.45 * fy);
      vec3 skin = mix(vec3(0.20, 0.27, 0.25) * (0.7 + 0.6 * hash(floor(vec2(vUv.x / 1.4667, g.y)) + t * 7.0)), vec3(0.95), bar) * mix(1.0, 0.55, slab); extra += skin * (wash * up * 0.72 + pop * fire * 0.105);
      if (body && uGlyph[i] >= 0.0 && abs(vUv.x) < 15.0) { // a numeral in lit windows, five bays by seven floors
        int row = 6 - int(floor(f * 8.0 - 0.45)), col = 4 - int(floor(vUv.x / 5.867 + 2.5)); if (row >= 0 && row < 7 && col >= 0 && col < 5) { int g_ = int(uGlyph[i] + 0.5), bits = g_ == 2 ? TWO[row] : g_ == 7 ? SEVEN[row] : NIL[row]; if (((bits >> col) & 1) == 1) extra += vec3(1.0, 0.93, 0.80) * (0.55 + 0.45 * (1.0 - bar)) * (1.0 - 0.6 * slab) * 1.5 * uGlyphOn; } } }
    else if (kind == 0.0) extra += (base * 0.9 + 0.05) * (wash * (up + 0.1) * 1.2 + pop * (fire + 0.1) * 0.17);
    else extra += base * (wash * 0.12 + pop * 0.08);
  }
#endif
  if (kind == 2.0) { base *= 0.82 + 0.3 * texture(uNoise, vUv / 7.0).r * (0.7 + 0.6 * texture(uNoise, vUv / 1.3).r); }
  if (kind == 3.0) gloss = 0.05;
  if (kind == 22.0) gloss = 2.4;
  if (kind == 9.0 && uLivery.a > 0.0) base = pow(uLivery.rgb * 0.8, vec3(2.2));
  if (kind == 8.0) base = pow(uLivery.rgb, vec3(2.2));
  if (kind == 4.0) { color = pack(base * (0.35 + 3.0 * uNight), km); return; }
  if (kind == 7.0) { vec4 q7 = texture(uSkin, vUv); if (q7.a < 0.4) discard; vec3 t = pow(q7.rgb, vec3(2.2)); color = pack(t * (sunAt(uEye.y, mu) * max(dot(n, uSun), 0.0) + skyFill(mu) * 0.7 + 0.55 * uNight + uCabin), km); return; }
  vec2 p = uEye.xz + vRel.xz / 1000.0;
  vec3 light = sunAt(uEye.y + vRel.y / 1000.0, mu) * smoothstep(-0.02, 0.05, mu) * cloudShade(p, uEye.y + vRel.y / 1000.0 + dot(vRel.xz, vRel.xz) / 1.2742e10, mu) * (kind == 11.0 ? 1.0 : sunlit(vRel, n));
  float ndl = max(dot(n, uSun), 0.0), hemi = n.y * 0.5 + 0.5; if (kind == 11.0) { ndl = 0.35 * abs(dot(n, uSun)); hemi = 0.5; } // both faces of a clear canopy catch the light, so no seam where the far side turns away
  float dusk = 1.0;
#ifndef HULL
  dusk = mix(1.0, 0.35, smoothstep(0.6, 0.95, n.y)); // lamps stand below the roofs
#endif
#ifdef DIM
  dusk = mix(0.75, 0.16, smoothstep(0.3, 0.9, n.y));
#endif
  vec3 c = base * (light * ndl * 1.9 + (mix(uBelow, mix(vec3(dot(uSkyTone, vec3(0.3, 0.5, 0.2))), uSkyTone, 0.5), smoothstep(0.1, 0.85, hemi)) * 1.1 * (1.0 - 0.5 * uNight * smoothstep(0.4, 0.95, n.y)) + sunAt(uEye.y, mu) * max(mu, 0.0) * vec3(0.10, 0.09, 0.075) * (1.0 - hemi * 0.6)) + sparkOn(vRel, n) * SPARKS + fireOn(vRel) * max(dot(n, normalize(uFire.xyz - vRel)), 0.0) * 0.7 + vec3(1.0, 0.8, 0.55) * uNight * 0.05 * dusk * exp(-max(vRel.y + uEye.y * 1000.0 - 60.0, 0.0) * 0.02));
  if (uNight > 0.0 && km < 2.5) c += base * floodOn(vRel, n) * 0.6;
  vec3 h = normalize(view + uSun);
  float ndv = max(dot(n, view), 0.0), nh = max(dot(n, h), 0.0), fres = 0.04 + 0.96 * pow(1.0 - ndv, 5.0), a2 = 0.02, dn = nh * nh * (a2 - 1.0) + 1.0;
  c += light * a2 / (dn * dn) * 0.06 * ndl * gloss;
  vec3 r = reflect(-view, n);
  float line_ = kind == 11.0 ? 0.55 : 0.12; c += mix(uBelow, uSkyTone * 1.5, smoothstep(-line_, line_, r.y)) * fres * 0.75 * gloss;
#ifdef HULL
  if (shine > 0.0) { vec3 e = mix(uBelow * 0.9, uSkyTone * mix(1.9, 0.9, smoothstep(0.0, 0.9, r.y)), smoothstep(-0.07, 0.07, r.y)); c = mix(c, base * (e * 1.05 + light * ndl * 0.35) + light * a2 / (dn * dn) * 0.05 * ndl, shine * 0.85); }
#endif
  if (uSpark[0].w > 0.5) for (int i = 0; i < 4; i++) { vec3 e = normalize(uSpark[i].xyz - vRel); c += uSparkTone[i] * pow(max(dot(r, e), 0.0), 60.0) * (0.08 + fres) * 0.5 * gloss / (1.0 + dot(uSpark[i].xyz - vRel, uSpark[i].xyz - vRel) / 90000.0); }
#ifdef TOWER
  c += extra;
#endif
  color = pack(c + vec3(1.0, 0.76, 0.45) * glow, km);
}`;
/** Depth only, for the shadow maps. */
export const depthVertex = {
  object: /* glsl */ `
precision highp float; in vec3 position;
#ifdef INSTANCED
in vec4 iPlace;
#endif
uniform mat4 uModel; uniform vec3 uOrigin; uniform mat4 uLight;
void main() { vec3 p = position;
#ifdef INSTANCED
  float c = cos(iPlace.w), s = sin(iPlace.w); p = vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z) + iPlace.xyz;
#endif
  gl_Position = uLight * vec4((uModel * vec4(p, 1.0)).xyz + uOrigin, 1.0); }`,
  house: /* glsl */ `
precision highp float; in vec3 position; in vec4 iPlace; in vec4 iSize; uniform vec3 uOrigin; uniform mat4 uLight;
${houseShape}
void main() { float shed, c = cos(iPlace.w), s = sin(iPlace.w); vec3 v = house(position, iSize, shed); gl_Position = uLight * vec4(iPlace.xyz + vec3(c * v.x - s * v.z, v.y - 2.0, s * v.x + c * v.z) + uOrigin, 1.0); }`,
  tree: /* glsl */ `
precision highp float; in vec3 position; in vec4 iPlace; uniform vec3 uOrigin; uniform mat4 uLight;
void main() { gl_Position = uLight * vec4(iPlace.xyz + position * iPlace.w * 0.9 + uOrigin, 1.0); }`,
};
export const depthFragment = `precision highp float; out vec4 color; void main() { color = vec4(1.0); }`;

/** Runway, taxiway, approach and PAPI lights. */
export const lightVertex = /* glsl */ `
precision highp float;
in vec3 position; in vec4 iTint; in vec3 iAim; // colour and kind: 0 all round, 1 one way, over 2 a PAPI angle + 10, 5 rabbit
uniform float uScale; uniform float uNight; uniform float uTime; uniform float uDim; uniform float uWet;
${place}
out vec3 vTint; out float vWet; // wet ground draws every light out towards the eye
void main() {
  gl_Position = project(position, vTint);
  vec3 rel = vTint, tint = iTint.rgb; float far = length(rel), power = (0.10 + 0.90 * uNight), size = 1.0;
  float toward = dot(normalize(-rel.xz), iAim.xy);
  if (iTint.a > 9.0) {
    float angle = degrees(atan(-rel.y, length(rel.xz)));
    tint = mix(vec3(1.0, 0.05, 0.02), vec3(1.0, 0.96, 0.9), smoothstep(-0.03, 0.03, angle - (iTint.a - 10.0)));
    power = toward > 0.3 ? 0.9 + 0.6 * uNight : 0.0; size = 1.7;
  } else if (iTint.a > 4.5) { float beat = fract(uTime * 2.0) * 21.0; power = toward > 0.2 && abs(beat - iAim.z) < 0.7 ? 1.6 : 0.0; size = 2.0; }
  else if (iTint.a > 0.5) power *= smoothstep(-0.1, 0.35, toward);
  else if (iAim.z > 0.5) { size = 0.55; power *= 0.6 * smoothstep(4500.0, 1500.0, far); }
  vTint = tint * power * (1.0 + 5.0 * uNight) * uDim;
  gl_PointSize = clamp(1.25 * size * uScale / far, 1.6 + 1.4 * uNight * size, 28.0);
  vWet = uWet * smoothstep(0.35, 0.9, uNight) * smoothstep(6000.0, 3000.0, far); if (vWet > 0.05) gl_PointSize *= 5.0;
  float h = max(-rel.y, 0.5), low = h / (h / far + gl_PointSize * (vWet > 0.05 ? 0.42 : 0.55) / uScale); gl_Position = uView * vec4(rel * clamp(low / far, 0.02, 1.0), 1.0); /* as near as the ground below it in the picture, which would otherwise cut off its lower half */
  if (power <= 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
export const lightFragment = /* glsl */ `
precision highp float;
in vec3 vTint; in float vWet; out vec4 color;
void main() {
  vec2 p = (gl_PointCoord * 2.0 - 1.0) * (vWet > 0.05 ? 5.0 : 1.0); float r = length(p);
  float path = vWet > 0.05 && p.y > 0.0 ? vWet * 0.11 * exp(-p.x * p.x * 3.2) * exp(-p.y * 0.55) * smoothstep(5.0, 3.0, p.y) * smoothstep(0.0, 0.8, p.y) : 0.0;
  color = vec4(vTint * (pow(max(1.0 - r, 0.0), 2.0) + smoothstep(0.5, 0.2, r) + path), 0.0);
}`;
/** Aircraft lamps, beacons and vehicle lights: position with size, colour with blink pattern. */
export const lampVertex = /* glsl */ `
precision highp float;
in vec3 position; in vec4 aTint; in float aSize;
uniform mat4 uModel; uniform float uScale; uniform float uTime; uniform float uNight; uniform vec2 uFlex; uniform vec4 uLit; // nav, strobe, beacon, landing
${place}
out vec3 vTint;
void main() {
  vec3 p = position; float out_ = max(abs(p.x) - 2.0, 0.0) / uFlex.y; p.y += uFlex.x * out_ * out_ * step(-uFlex.y * 0.62, p.z); // rides on the bending wing
  vec3 rel; gl_Position = project((uModel * vec4(p, 1.0)).xyz, rel);
  float beat = mod(uTime, 1.2), k = aTint.a, on = k < 0.5 ? uLit.x : k < 1.5 ? uLit.y * (beat < 0.06 || (beat > 0.16 && beat < 0.22) ? 1.0 : 0.0) : k < 2.5 ? uLit.z * (beat > 0.6 && beat < 0.72 ? 1.0 : 0.0) : uLit.w;
  if (k > 2.5) { vec3 f = normalize(mat3(uModel) * vec3(0.0, -0.05, 1.0)); on *= smoothstep(0.2, 0.95, dot(f, -normalize(rel))) * 2.0; }
  vTint = aTint.rgb * on * (0.35 + 1.6 * uNight);
  gl_PointSize = clamp(aSize * uScale / length(rel), 2.0, max(uScale * 0.075, 24.0));
  if (on <= 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
export const lampFragment = /* glsl */ `
precision highp float;
in vec3 vTint; out vec4 color;
void main() {
  float r = length(gl_PointCoord * 2.0 - 1.0);
  color = vec4(vTint * (pow(max(1.0 - r, 0.0), 3.2) * 0.42 + smoothstep(0.17, 0.05, r) * 1.4), 0.0);
}`;
/** Afterburner: light gathered along the line of sight through the jet, with a train of shock cells, and the lit inside of the pipe behind it. Lengths are in nozzle sizes. */
export const flameVertex = /* glsl */ `
precision highp float;
in vec3 position;
uniform mat4 uModel; uniform vec4 uBurn; // strength, glow without reheat, length, time
uniform vec3 uJet; // size, radius and place of the opening
${place}
out vec3 vRel; out vec3 vAt;
void main() { vAt = vec3(position.xy * 0.66, mix(uJet.z + 0.03, -uBurn.z, -position.z)); gl_Position = project((uModel * vec4(vAt * uJet.x, 1.0)).xyz, vRel); }`;
export const flameFragment = /* glsl */ `
precision highp float;
in vec3 vRel; in vec3 vAt; uniform vec4 uBurn; uniform vec3 uJet; uniform vec3 uFrom; uniform float uNight; uniform sampler2D uNoise; out vec4 color;
const float PI2 = 6.28318;
float tex(vec2 p) { return texture(uNoise, p).r; }
/** What the eye meets inside the pipe: glowing petals, the lined duct, and the flame holder at its end. */
vec3 pipe(vec3 q, vec3 d, float T) {
  float z0 = uJet.z, zt = -0.35, e = uJet.y, t = 0.0, h = 0.05, wall = e; bool hit = false;
  for (int i = 0; i < 44; i++) { vec3 a = q + d * t; if (a.z > 1.0) break; wall = a.z < zt ? mix(e, 0.33, sin(clamp((a.z - z0) / (zt - z0), 0.0, 1.0) * 1.5708)) : mix(0.33, 0.44, smoothstep(zt, zt + 0.22, a.z)); if (length(a.xy) > wall) { hit = true; break; } t += h; }
  if (hit) { t -= h; for (int i = 0; i < 5; i++) { h *= 0.5; vec3 a = q + d * (t + h); wall = a.z < zt ? mix(e, 0.33, sin(clamp((a.z - z0) / (zt - z0), 0.0, 1.0) * 1.5708)) : mix(0.33, 0.44, smoothstep(zt, zt + 0.22, a.z)); if (length(a.xy) < wall) t += h; } }
  else t = (1.0 - q.z) / max(d.z, 1e-3);
  vec3 a = q + d * t; float r = length(a.xy), ang = atan(a.y, a.x), w = max(fwidth(ang) , 0.004), beat = 0.90 + 0.20 * tex(vec2(T * 1.9, 0.3));
  if (!hit) { // flame holder: three gutters and their struts, with fire torn off them
    float ring = max(max(exp(-pow((r - 0.11) / 0.020, 2.0)), exp(-pow((r - 0.23) / 0.020, 2.0))), exp(-pow((r - 0.35) / 0.020, 2.0))), strut = smoothstep(0.10, 0.03, abs(fract(ang / PI2 * 12.0) - 0.5) * r * 2.2) * smoothstep(0.05, 0.10, r);
    float n = tex(vec2(ang / PI2 * 3.0, r * 1.7 - T * 2.3)), m = tex(a.xy * 1.9 + vec2(T * 1.3, -T * 1.7)); vec3 c = mix(vec3(2.6, 1.05, 0.20), vec3(3.3, 2.2, 0.95), smoothstep(0.42, 0.05, r)) * (0.55 + 0.9 * n * m * 2.2);
    return c * (1.0 - 0.45 * max(ring, strut * 0.8)) * beat + vec3(1.6, 1.1, 0.6) * exp(-pow((r - 0.17) / 0.03, 2.0)) * n; }
  if (a.z > zt) { float line = 0.80 + 0.20 * smoothstep(0.15, 0.45, abs(fract(a.z / 0.085) - 0.5)); return mix(vec3(1.65, 0.50, 0.06), vec3(2.3, 0.95, 0.20), smoothstep(-0.3, 0.9, a.z)) * line * (0.75 + 0.5 * tex(vec2(ang / PI2 * 4.0, a.z * 0.5 - T * 1.1))) * beat; }
  float u = clamp((a.z - z0) / (zt - z0), 0.0, 1.0), f = fract(ang / PI2 * 15.0), seam = smoothstep(0.0, 0.055 + w, min(f, 1.0 - f)), leaf = 0.86 + 0.24 * sin(f * 3.1416) + 0.10 * (fract(sin(floor(ang / PI2 * 15.0) * 12.99) * 437.5) - 0.5), rib = smoothstep(0.02, 0.09, abs(fract(f + 0.5) - 0.5));
  float soot = tex(vec2(ang / PI2 * 7.0, u * 0.35)), lick = tex(vec2(ang / PI2 * 5.0, u * 0.6 + T * 2.0));
  return mix(vec3(0.34, 0.066, 0.012), vec3(1.65, 0.52, 0.065), pow(u, 0.95)) * leaf * mix(0.42, 1.0, seam) * mix(0.82, 1.0, rib) * (0.68 + 0.55 * soot) * (0.80 + 0.40 * lick) * beat;
}
void main() {
  vec3 d = normalize(vAt - uFrom), o = dot(uFrom.xy, uFrom.xy) < 0.4356 && uFrom.z < uJet.z && uFrom.z > -uBurn.z ? uFrom : vAt; float len = uBurn.z, S = uBurn.x, T = uBurn.w, e0 = uJet.y, z0 = uJet.z, a = dot(d.xy, d.xy), b = dot(o.xy, d.xy), c0 = dot(o.xy, o.xy) - 0.4357;
  float side = a > 1e-6 ? (-b + sqrt(max(b * b - a * c0, 0.0))) / a : 1e3, end = d.z < 0.0 ? (-len - o.z) / d.z : (z0 - o.z) / max(d.z, 1e-5); bool in_ = d.z > 0.0 && end <= side + 1e-3; vec3 q0 = o + d * end; in_ = in_ && length(q0.xy) < e0;
  float far = clamp(min(side, end), 0.0, len + 2.0);
  vec3 back = vec3(0.0); float ba = 0.0; if (in_) { back = pipe(q0, d, T); ba = 1.0; }
  if (uBurn.y > S * 0.99) { back *= vec3(1.0, 0.55, 0.35) * uBurn.y * (0.6 + 1.6 * uNight); color = vec4(back, 0.0); if (!in_) discard; return; }
  const int N = STEPS; float h = far / float(N), jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); vec3 sum = vec3(0.0); float tau = 0.0;
  for (int i = 0; i < N; i++) {
    vec3 q = o + d * h * (float(i) + jit); float z = z0 - q.z, x = clamp(z / (len + z0), 0.0, 1.0), r = length(q.xy), ang = atan(q.y, q.x) / PI2;
    // gas torn into long threads that run aft, finer toward the rim
    float n1 = tex(vec2(ang + z * 0.012, z * 0.045 - T * 1.35)) - 0.5, n2 = tex(vec2(ang * 3.0 - z * 0.02, z * 0.075 - T * 2.4)) - 0.5, n3 = tex(vec2(q.x * 0.9 + q.y * 0.4, z * 0.42 - T * 5.2)) - 0.5;
    float rough = smoothstep(0.0, 0.75, x), rr = r * (1.0 + (n1 * 0.55 + n2 * 0.45 + n3 * 0.35) * (0.16 + 1.25 * rough));
    float edge = e0 * (0.97 - 0.52 * pow(x, 0.85)), core = smoothstep(edge, edge * 0.18, rr), rim = smoothstep(edge * 1.02, edge * 0.90, rr) * smoothstep(edge * 0.62, edge * 0.92, rr), fade = pow(1.0 - x, 1.35) * smoothstep(0.0, 0.06, 1.0 - x);
    float thread = 0.12 + 1.15 * pow(clamp(0.95 + 2.6 * n2 + 2.2 * n1 + 1.2 * n3, 0.0, 2.2), 1.9);
    // shock cells: a hot disc where the waves meet, tapering into a diamond before and behind it, each one weaker than the last
    float cell = e0 * 2.05 * (1.0 - 0.22 * x), p = (z - e0 * 1.15) / cell, k = fract(p + 0.5) - 0.5, id = floor(p + 0.5), tri = 1.0 - min(abs(k) * (k > 0.0 ? 1.9 : 2.7), 1.0), live = step(-0.5, p) * exp(-max(id, 0.0) * 0.20) * smoothstep(1.0, 0.70, x);
    float gem = smoothstep(edge * (0.10 + 0.62 * tri), edge * 0.05, r * (1.0 + n1 * 0.35 + n3 * 0.15)) * pow(tri, 1.6), disc = smoothstep(edge * 0.66, edge * 0.12, r * (1.0 + n1 * 0.4)) * exp(-k * k * 190.0);
    vec3 gas = mix(mix(vec3(1.55, 0.62, 0.16), vec3(1.45, 0.44, 0.10), smoothstep(0.05, 0.45, x)), vec3(1.10, 0.26, 0.05), smoothstep(0.45, 0.95, x));
    float body = core * fade * thread * (0.55 + 0.75 * smoothstep(edge, 0.0, rr)) * (1.0 + 0.8 * exp(-z * 1.7));
    vec3 e = gas * body * mix(1.75, 1.0, uNight) + vec3(0.34, 0.24, 0.80) * rim * exp(-z * 1.15) * 0.34 * (0.7 + n2) + vec3(2.35, 1.42, 0.62) * (gem * 1.15 + disc * 1.7) * live * (0.85 + 0.7 * n1 + 0.5 * n3);
    sum += e; tau += (body * mix(1.5, 0.75, uNight) + (gem + disc) * live * 1.1);
  }
  float beat = 0.93 + 0.14 * tex(vec2(T * 2.7, 0.7)); vec3 c = sum * h * S * beat * mix(1.0, 1.25, uNight); float al = (1.0 - exp(-tau * h * S * 1.15)) * mix(0.80, 0.35, uNight);
  c = c / (1.0 + max(c.r, max(c.g, c.b)) * 0.16); float dim = 1.0 - al * 0.75; float on = clamp(S * 1.6, 0.0, 1.0);
  color = vec4(c + back * dim * on, 1.0 - (1.0 - al) * (1.0 - ba * on));
}`;
/** Puffs: tyre smoke, spray and vapour. */
export const puffVertex = /* glsl */ `
precision highp float;
in vec3 position; in vec4 aPuff; // size, opacity, tone, height of the middle over the ground
uniform float uScale;
${place}
out vec4 vA;
void main() { vec3 rel; gl_Position = project(position, rel); float want = aPuff.x * uScale / length(rel); gl_PointSize = clamp(want, 0.0, 400.0); vA = vec4(aPuff.yz, 2.0 * aPuff.w * want / (aPuff.x * max(gl_PointSize, 1e-3)), length(rel.xz) / length(rel)); }`;
export const puffFragment = /* glsl */ `
precision highp float;
in vec4 vA; uniform vec3 uPuff; out vec4 color;
void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; /* thins out to nothing where it meets the ground, so that the ground does not cut it off in a line */ color = vec4(uPuff * vA.y, vA.x * pow(max(1.0 - length(q), 0.0), 1.4) * smoothstep(0.03, 0.6, vA.z - q.y * vA.w)); }`;
/** One star of a firework: thrown out, slowed by the air, falling, and leaving sparks along its way. */
export const starVertex = /* glsl */ `
precision highp float;
in vec3 position; in vec4 iFrom; in vec4 iGo; in vec4 iTone; in vec4 iWay; // place and second; speed and life; colour and size; drag, fall, trail, style
uniform float uShow; uniform vec3 uShowWind; uniform float uScale;
${place}
out vec3 vC; out vec4 vAt; out vec3 vWay; // along, across, head, seconds of flight here; style, seed, life left
vec3 way(float t) { float k = iWay.x, e = (1.0 - exp(-k * t)) / k; return iFrom.xyz + iGo.xyz * e + (vec3(0.0, -iWay.y / k, 0.0) + uShowWind) * (t - e); }
void main() {
  float age = uShow - iFrom.w, life = iGo.w, trail = iWay.z, style = floor(iWay.w); gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (age < 0.0 || age > life + trail) return;
  bool head = position.z > 0.5; float t = head ? min(age, life) : clamp(age - position.x * trail, 0.0, min(age, life)), rest = age - t; vec3 p = way(t); if (!head) p += uShowWind * rest * 0.7 + vec3(0.0, -2.2 * rest * rest, 0.0) * step(0.5, style);
  vec3 rel; vec4 at = project(p, rel); float far = length(rel), px = iTone.a * uScale / far, w = iTone.a * max(1.0, 1.15 / px); vec3 see = rel / far;
  float left = clamp(1.0 - age / life, 0.0, 1.0); vC = iTone.rgb * min(px / 1.15, 1.0) * mix(0.7, 1.0, clamp(px, 0.0, 1.0));
  if (head) { if (age > life) return; vec3 x = normalize(cross(see, vec3(0.0, 1.0, 0.0))), y = cross(x, see); w *= mix(2.6, 1.7, smoothstep(3.0, 9.0, px)); rel += (x * position.x + y * position.y) * w; }
  else { vec3 d = way(t + 0.02) - way(t), s = cross(d, see); s = length(s) > 1e-5 ? normalize(s) : vec3(0.0, 1.0, 0.0); rel += s * position.y * w * mix(0.55, 1.15, position.x * step(0.5, style)); }
  gl_Position = uView * vec4(rel, 1.0); vAt = vec4(position.xy, position.z, t); vWay = vec3(style, fract(iWay.w), left);
}`;
export const starFragment = /* glsl */ `
${common}
in vec3 vC; in vec4 vAt; in vec3 vWay; uniform float uShow; out vec4 color;
void main() {
  float style = vWay.x, seed = vWay.y, left = vWay.z, burn = smoothstep(0.0, 0.22, left), k; vec3 c = vC, hot = mix(vC, vec3(1.0, 0.95, 0.88) * max(vC.r, max(vC.g, vC.b)), 0.42);
  if (vAt.z > 0.5) { float r = length(vAt.xy), blink = style == 2.0 ? step(0.45, hash(vec2(floor(uShow * 17.0 + seed * 9.0), seed * 341.0))) * 1.7 : style > 2.5 ? 0.45 : 1.0; if (r > 1.0) discard; k = (pow(1.0 - r, 3.0) * 1.3 + smoothstep(0.42, 0.12, r) * 4.2) * blink * mix(burn, 1.0, 0.1); color = vec4(mix(c, hot, smoothstep(0.5, 0.1, r)) * k, 0.0); return; }
  float x = vAt.x, y = vAt.y, soft_ = exp(-y * y * 2.6);
  if (style < 0.5 || style == 2.0) { k = pow(1.0 - x, 1.8) * soft_ * 1.9 * burn * (style == 2.0 ? 0.25 : 1.0); c = mix(c, hot, pow(1.0 - x, 6.0)); }
  else { // sparks left behind: each burns where it was dropped, flickers and goes out
    vec2 q = vec2(vAt.w * 46.0, y * 1.6 + 2.0), id = floor(q); float h = hash(id + seed * 311.0), f = hash(id + seed * 97.0 + floor(uShow * 15.0)), on = smoothstep(x * 0.95 - 0.12, x * 0.95 + 0.10, h) * (0.35 + 1.5 * f * f), dot_ = exp(-dot((fract(q) - 0.5) * vec2(2.0, 2.6), (fract(q) - 0.5) * vec2(2.0, 2.6)) * 1.5);
    float far = clamp(fwidth(q.x) * 0.8, 0.0, 1.0); k = mix(on * dot_ * 1.7, 0.8 * (1.0 - x * 0.75), far) * soft_ * pow(1.0 - x, style > 2.5 ? 0.8 : 1.25) * 2.2 * mix(1.0, burn, 0.5); c = mix(c, hot, pow(1.0 - x, 5.0)); c *= mix(vec3(1.0), vec3(1.0, 0.62, 0.36), x * 0.55); }
  color = vec4(c * k, 0.0);
}`;
/** Smoke of the show, lit by the tier it hangs at. */
export const smokeVertex = /* glsl */ `
precision highp float;
in vec3 position; in vec4 iFrom; in vec4 iGrow; in vec4 iMore; // place and second; size, growth, life, thickness; seed
uniform float uShow; uniform vec3 uShowWind; uniform vec3 uPop[11]; uniform vec3 uTier[11];
${place}
out vec2 vQ; out vec4 vSmoke; out float vSeed;
void main() {
  float age = uShow - iFrom.w, u = age / iGrow.z; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); if (u < 0.0 || u > 1.0) return;
  float size = iGrow.x * (1.0 - 0.6 * exp(-age * 2.0)) + iGrow.y * age; vec3 p = iFrom.xyz + uShowWind * age * (0.8 + 0.5 * iMore.x), rel, see; project(p, rel); see = normalize(rel);
  vec3 x = normalize(cross(see, vec3(0.0, 1.0, 0.0))), y = cross(x, see); rel += (x * position.x + y * position.y) * size; gl_Position = uView * vec4(rel, 1.0);
  int i = clamp(int((p.y - 118.0) / 33.6 + 1.0), 0, 9); vec3 lit = uPop[i] * 0.6 + uPop[min(i + 1, 10)] * 0.3 + uPop[max(i - 1, 0)] * 0.3; float away = length(p.xz) / 60.0; lit = (lit * 0.20 + uTier[i] * 0.05) / (1.0 + away * away) + vec3(0.016, 0.013, 0.012);
  vQ = position.xy; vSeed = iMore.x; vSmoke = vec4(lit, iGrow.w * smoothstep(0.0, 0.06, u) * pow(1.0 - u, 1.3));
}`;
export const smokeFragment = /* glsl */ `
precision highp float; precision highp sampler2D;
in vec2 vQ; in vec4 vSmoke; in float vSeed; uniform sampler2D uNoise; out vec4 color;
void main() { float r = length(vQ); if (r > 1.0) discard; float n = texture(uNoise, vQ * 0.035 + vSeed).r + 0.6 * texture(uNoise, vQ.yx * 0.10 + vSeed * 3.0).r, a = smoothstep(1.0, 0.1, r + (n - 0.75) * 0.9); color = vec4(vSmoke.rgb * (0.7 + 0.5 * n), vSmoke.a * a); }`;
/** Vapour trails: a strip that always faces the viewer, two threads near the engines that run together and spread out. */
export const trailVertex = /* glsl */ `
precision highp float;
in vec3 position; in vec3 aDir; in vec3 aLook; // side, metres behind the aircraft, strength
uniform float uScale;
${place}
out vec3 vAt; out vec3 vRel;
void main() {
  vec3 rel = position + uOrigin; float far = max(length(rel), 1.0), wide = 13.0 + 62.0 * smoothstep(0.0, 26000.0, aLook.y) + 0.0006 * aLook.y, half_ = max(wide, 1.5 * far / uScale);
  vec3 side = cross(aDir, rel / far); side /= max(length(side), 0.02);
  gl_Position = project(position + side * aLook.x * half_, vRel);
  vAt = vec3(aLook.xy, aLook.z * pow(wide / half_, 0.6) * smoothstep(23000.0, 5000.0, aLook.y) * exp(-far / 120000.0));
}`;
export const trailFragment = /* glsl */ `
precision highp float;
in vec3 vAt; in vec3 vRel; uniform vec3 uPuff; uniform sampler2D uNoise; out vec4 color;
void main() {
  float s = vAt.y, x = vAt.x, k = smoothstep(500.0, 5200.0, s), n = texture(uNoise, vec2(s / 2600.0, x * 0.10 + 0.3)).r, m = texture(uNoise, vec2(s / 640.0, x * 0.22)).r;
  float two = exp(-pow((abs(x) - 0.42) / 0.17, 2.0)), one = exp(-x * x * 3.4) * mix(1.0, 0.45 + 1.1 * n * (0.5 + m), k);
  float a = mix(two, one, k) * smoothstep(35.0, 120.0, s) * mix(1.0, 0.62, k) * (1.0 - smoothstep(0.75, 1.0, abs(x)));
  color = vec4(uPuff, clamp(a * vAt.z * 1.35, 0.0, 0.96));
}`;
/** An aircraft too far away to make out: a dark dot by day that catches the sun, a light at night. */
export const dotVertex = /* glsl */ `
precision highp float;
in vec3 position; in vec4 aDot; // size, opacity, beat, landing lights
uniform float uScale; uniform float uTime;
${place}
out vec4 vA;
void main() { vec3 rel; gl_Position = project(position, rel); float b = mod(uTime + aDot.z, 1.2), on = b < 0.07 ? 1.0 : 0.0; gl_PointSize = max(aDot.x * uScale / length(rel), 3.4) + 2.0 * on + aDot.w; vA = vec4(aDot.y, on, aDot.w, exp(-length(rel) / 45000.0)); }`;
export const dotFragment = /* glsl */ `
precision highp float;
in vec4 vA; uniform vec3 uTone; uniform float uNight; out vec4 color;
void main() { float r = length(gl_PointCoord * 2.0 - 1.0), a = smoothstep(1.0, 0.35, r); vec3 c = mix(uTone, vec3(0.75, 0.72, 0.62) * (0.45 + vA.z), uNight) + vec3(1.3) * vA.y + vec3(1.0, 0.95, 0.8) * vA.z * 0.5; color = vec4(c, a * vA.x * mix(0.35 + 0.5 * vA.w, 0.9, max(uNight, vA.y))); }`;
/** Taxi guidance painted in light on the ground. */
export const guideVertex = /* glsl */ `
precision highp float;
in vec3 position; in vec2 uv;
${place}
out vec2 vUv;
void main() { vec3 rel; vUv = uv; gl_Position = project(position, rel); gl_Position.z -= 0.0006 * gl_Position.w; }`;
export const guideFragment = /* glsl */ `
precision highp float;
in vec2 vUv; uniform float uTime; uniform float uNight; out vec4 color;
void main() {
  float s = fract(vUv.x / 14.0 - uTime * 0.7 + abs(vUv.y) * 0.28), a = smoothstep(0.0, 0.12, s) * smoothstep(0.6, 0.45, s) * smoothstep(1.0, 0.7, abs(vUv.y));
  color = vec4(vec3(0.02, 0.38, 0.75) * mix(1.6, 0.35, uNight), a * 0.85);
}`;

/** Paint seen from straight above, drawn into the ground textures. */
export const paintVertex = /* glsl */ `
precision highp float;
in vec2 position; in vec3 aUv; in vec4 aLook; // along, across, spare; colour and kind
uniform vec4 uBox;        // centre and half size from the airport's centre
out vec3 vUv; out vec4 vLook; out vec2 vAt;
void main() { vUv = aUv; vLook = aLook; vAt = position; gl_Position = vec4((position - uBox.xy) / uBox.z * vec2(1.0, 1.0), 0.0, 1.0); }`;
// Kinds: 0 plain, 1 asphalt, 2 concrete slabs, 3 runway, 4 worn paint, 5 letters, 6 road
export const paintFragment = /* glsl */ `
${common}
in vec3 vUv; in vec4 vLook; in vec2 vAt;
uniform sampler2D uNoise; uniform sampler2D uLetters; uniform float uTexel;
out vec4 color;
void main() {
  float kind = floor(vLook.a * 10.0 + 0.5), a = 1.0; vec3 c = vLook.rgb;
  float n1 = texture(uNoise, vAt / 61.0).r, n2 = texture(uNoise, vAt.yx / 7.3).r, n3 = texture(uNoise, vAt / 390.0).r;
  if (kind == 1.0 || kind == 3.0) {
    c *= 0.92 + 0.10 * n1 + 0.05 * n2 + 0.09 * n3;
    float crack = smoothstep(0.012 + uTexel * 0.3, 0.0, abs(n3 - 0.47)) * step(uTexel, 0.2); c *= 1.0 - 0.16 * crack;
  }
  if (kind == 7.0) { color = vec4(0.0, 0.0, 0.0, 0.008); return; }
  if (kind == 2.0) {
    vec2 g = vUv.xy / 7.5, f = abs(fract(g) - 0.5), id = floor(g); float w = max(0.004, uTexel / 7.5), h = hash(id), e = 0.5 - max(f.x, f.y);
    c *= 0.90 + 0.10 * h + 0.10 * n1; c = mix(c, c * vec3(1.13, 1.12, 1.09), step(0.955, hash(id + 17.0))); c = mix(c, c * vec3(0.80, 0.81, 0.83), step(0.968, hash(id + 31.0)));
    c *= 1.0 - 0.10 * smoothstep(0.045, 0.0, e) * (0.4 + n2) * smoothstep(0.8, 0.2, uTexel); // dirt gathers along the joints
    c *= 1.0 - 0.45 * smoothstep(w, 0.0, e) * smoothstep(1.2, 0.2, uTexel);
    c *= 1.0 - 0.16 * smoothstep(0.55, 0.85, n2) * smoothstep(0.4, 0.7, n1);
    c *= 1.0 - 0.22 * smoothstep(0.62, 0.8, n3) ;
  }
  if (kind == 3.0) { // rubber in the touchdown zones: aUv.x metres from the start, aUv.z length
    float e = min(vUv.x, vUv.z - vUv.x), zone = smoothstep(120.0, 330.0, e) * smoothstep(950.0, 520.0, e), track = exp(-pow((abs(vUv.y) - 4.2) / 2.6, 2.0)) + 0.4 * exp(-pow(vUv.y / 7.0, 2.0));
    c = mix(c, vec3(0.13), clamp(zone * track * (0.55 + 0.6 * n2), 0.0, 0.85));
    c *= 1.0 - 0.05 * step(0.5, fract(vUv.y / 7.5)); }
  if (kind == 4.0) a = 0.94 - 0.35 * smoothstep(0.45, 0.8, n2) - 0.2 * smoothstep(0.6, 0.8, n1);
  if (kind == 5.0) { a = texture(uLetters, vUv.xy).r * (0.95 - 0.3 * smoothstep(0.5, 0.8, n2)); if (a < 0.01) discard; }
  if (kind == 6.0) { c *= vec3(1.03, 1.0, 0.89) * (0.9 + 0.15 * n1); /* the ground shader knows a street by this warm grey and lights it at night */ float half_ = vUv.z * 0.5, line = max(0.12, uTexel * 0.6);
    if (vUv.z > 9.0 && uTexel < 0.8) { float mid = step(abs(vUv.y), line) * step(0.5, fract(vUv.x / 10.0)), side = step(abs(abs(vUv.y) - half_ + 0.7), line); c = mix(c, vec3(0.82), max(mid, side) * 0.8); } }
  color = vec4(c * a, a);
}`;

export const copyVertex = /* glsl */ `
in vec3 position; out vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
/** Enlarges the world with a five-tap curve that keeps edges, then a touch of sharpening. */
export const copyFragment = /* glsl */ `
precision highp float; in vec2 vUv; uniform sampler2D uPic; uniform vec2 uStep; out vec4 color;
void main() {
  vec2 p = vUv / uStep, c = floor(p - 0.5) + 0.5, f = p - c, w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w12 = w1 + w2;
  vec2 a = (c - 1.0) * uStep, b = (c + w2 / w12) * uStep, d = (c + 2.0) * uStep; vec3 m = texture(uPic, b).rgb;
  vec3 up = texture(uPic, vec2(b.x, a.y)).rgb, dn = texture(uPic, vec2(b.x, d.y)).rgb, l = texture(uPic, vec2(a.x, b.y)).rgb, r = texture(uPic, vec2(d.x, b.y)).rgb;
  float kc = w12.x * w12.y, ku = w12.x * w0.y, kd = w12.x * w3.y, kl = w0.x * w12.y, kr = w3.x * w12.y; vec3 o = (m * kc + up * ku + dn * kd + l * kl + r * kr) / (kc + ku + kd + kl + kr);
  o += (m - (up + dn + l + r) * 0.25) * 0.10; vec3 lo = min(m, min(min(up, dn), min(l, r))), hi = max(m, max(max(up, dn), max(l, r))); color = vec4(clamp(o, lo, hi), 1.0);
}`;
export const finalVertex = /* glsl */ `
in vec3 position;
uniform vec3 uRight; uniform vec3 uUpward; uniform vec3 uForward;
out vec3 vRay; out vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; vRay = uForward + uRight * position.x + uUpward * position.y; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
/** Solid cloud: the columns above, cut into heaps and wisps by noise in three dimensions. */
const volume = /* glsl */ `
precision highp sampler3D;
uniform sampler3D uPuff;  // r: rounded lumps, g: finer curls; both repeat
uniform float uBoil;      // km the lumps have risen: clouds keep turning over
/** 0 to 1. k: the column here. fine: 0 leaves the small curls out. */
float puff(vec2 p, float alt, vec4 k, float lod, float fine) {
  float up = (alt - k.y) / max(k.z - k.y, 0.05); if (k.x <= 0.0 || up <= 0.0 || up >= 1.0) return 0.0;
  vec3 q = vec3(p.x - uDrift.x, alt - uBoil, p.y - uDrift.y); float tall = smoothstep(3.0, 6.0, k.z - k.y);
  float s = textureLod(uPuff, q / mix(2.6, 5.2, tall), max(lod + mix(4.62, 3.62, tall), 0.0)).r;
  float body = smoothstep(0.0, mix(0.8, 1.0, tall), k.x) * smoothstep(0.0, 0.09, (alt - k.y) * mix(0.35, 1.0, k.w)) * (1.0 - smoothstep(mix(0.45, 0.6, tall), 1.0, up));
  float r = body - (1.0 - s) * mix(0.55, 1.05, k.w) * mix(1.0, 0.75, smoothstep(0.7, 1.0, uCover)); if (r <= 0.0) return 0.0;
  if (fine > 0.0) r -= (1.0 - textureLod(uPuff, q.zxy / 0.52, max(lod + 6.94, 0.0)).g) * 0.42 * fine * (1.0 - smoothstep(0.05, 0.6, r));
  return clamp(r * 3.6, 0.0, 1.0);
}
float thick(float w) { return mix(16.0, 34.0, w); } // share of light lost per km
`;
/** The clouds, drawn small and then gathered over several frames. */
export const cloudFragment = (low: boolean) => /* glsl */ `
#define AIR_STEPS 1
#define STEPS ${low ? 60 : 104}
#define SUN_STEPS ${low ? 4 : 5}
${common}
${air}
${volume}
in vec2 vUv;
uniform sampler2D uScene; uniform vec3 uRight; uniform vec3 uUpward; uniform vec3 uForward; uniform vec4 uJit; // part of a pixel, frame, 1 when many frames are gathered
uniform vec4 uBolt; uniform float uBoltAlt; uniform vec2 uVeil; // lightning: place in km, reach, strength; ice cloud: old and new
layout(location = 0) out vec4 cloud;  // light, already dimmed by coverage; coverage
layout(location = 1) out vec4 where_; // mean distance, where it starts, distance of the land behind, share of the way that lies in sun
float lobe(float c, float g) { return (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5); }
void main() {
  vec2 uv = vUv + uJit.xy; vec3 d = normalize(uForward + uRight * (uv.x * 2.0 - 1.0) + uUpward * (uv.y * 2.0 - 1.0));
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + uJit.z * 0.61803399);
  float a_ = texelFetch(uScene, ivec2(uv * vec2(textureSize(uScene, 0))), 0).a, sea_ = reach(d, 0.0), full = sea_ > 0.0 ? exp(-sea_ / 30.0) * 0.97 : 0.0, land = a_ > 0.0025 && a_ >= full ? -log(min(a_, 1.0)) * 30.0 : sea_ > 0.0 ? sea_ : 9e3;
  if (land < 0.6) land = sea_ > 0.0 ? max(sea_, 0.6) : 9e3; // the aircraft itself: what is behind it is needed all round its edge
  float low_ = min(uOld.y, uNew.y), high = max(max(uOld.z, uNew.z), max(uTower.x, uTower.y) * 1.25), a = 0.0, b, T = 1.0, sum = 0.0, dist = 0.0, start = 9e3; vec3 L = vec3(0.0);
  if (uFront.w <= 0.0) { low_ = uNew.y; high = max(uNew.z, uTower.y > uNew.z + 0.05 ? uTower.y * 1.25 : 0.0); }
  if (uEye.y > high) { a = reach(d, high); b = reach(d, low_); if (b < 0.0) b = 140.0; } else if (uEye.y < low_) { a = climb(d, low_); b = climb(d, high); } else { b = reach(d, low_); if (b < 0.0) b = climb(d, high); }
  b = min(b, min(land, 140.0)); float cs = dot(d, uSun);
  if (a >= 0.0 && a < b) {
    float t = a, was = a, px = uPixel * 2.0, ph0 = min(lobe(cs, 0.80), 7.0) * 0.55 + lobe(cs, -0.2) * 0.45, ph1 = lobe(cs, 0.35), ph2 = lobe(cs, 0.1); float gap = 0.0; bool in_ = false, short_ = false; vec3 last = vec3(0.0); float ups = max(uSun.y, 0.03);
    bool storm = high > max(uOld.z, uNew.z) + 0.05; float most = max(uOld.z, uNew.z) + 0.1, first = 0.10 + 0.03 * a; t += first * jit;
    for (int i = 0; i < STEPS; i++) {
      if (t >= b || T < 0.015) break; short_ = i == STEPS - 1 && in_;
      float lod = log2(max(t * px, 0.004)), alt = altAt(d, t), fine = (0.028 + t * 0.013) * mix(2.6, 1.0, T) * (1.0 + 1.6 * smoothstep(0.4, 1.0, float(i) / float(STEPS))); vec2 p = ground(d, t), lean = vec2(0.0); if (storm) { lean = (textureLod(uPuff, vec3(p.x - uDrift.x, alt - uBoil, p.y - uDrift.y) / 10.4, max(lod + 2.6, 1.0)).rg - 0.5) * 3.4 * smoothstep(low_ + 0.6, low_ + 3.0, alt); } /* walls bulge instead of standing straight */ vec4 k = column(p + lean, lod);
      if (k.x <= 0.0 || alt < k.y || alt > k.z) { in_ = false; was = t; t += alt > most ? 0.35 + 0.06 * t : max(fine * 2.0, 0.10 + 0.050 * t); continue; }
      if (!in_) { in_ = true; if (t - was > fine * 1.5) { t = was + fine * (0.5 + jit); continue; } }
      float r = puff(p, alt, k, lod, 1.0 - smoothstep(12.0, 30.0, t)), dt = min(fine, b - t);
      if (r > 0.004) {
        float s = thick(k.w), tau = 0.0, ds = 0.05, at = 0.02; vec3 up = upAt(d, t); float mu = dot(up, uSun);
        if (mu > -0.09) for (int j = 0; j < SUN_STEPS; j++) { float m = at + ds * (0.3 + 0.4 * jit); vec2 pp = p + uSun.xz * m; float al = alt + ups * m; vec4 kk = column(pp + lean, log2(ds)); tau += puff(pp, al, kk, log2(ds * 0.5), 0.0) * thick(kk.w) * ds; at += ds; ds *= 2.15; if (tau > 14.0) break; }
        float h = clamp((alt - k.y) / max(k.z - k.y, 0.05), 0.0, 1.0), under = exp(-(k.z - alt) * mix(1.0, 0.7, k.w) * smoothstep(0.0, 0.5, k.x) * 1.1);
        vec3 sun = sunAt(alt, mu) * smoothstep(-0.09, 0.02, mu), fill = skyFill(mu) * (1.0 - 0.3 * step(uEye.y, k.y) * (1.0 - under));
        vec3 S = sun * 1.42 * (0.42 * ph0 * exp(-tau) + 0.40 * ph1 * exp(-tau * 0.24) + 0.22 * ph2 * exp(-tau * 0.05)) * mix(1.0, 1.0 - exp(-r * 6.0 - 0.6), 0.55);
        S += fill * mix(0.34, 0.80, under) + sun * max(mu, 0.0) * 0.13 * (1.0 - h) * (1.0 - 0.7 * smoothstep(0.6, 0.95, uCover)); // the sky above and the bright land below
        if (k.w < 0.95) { vec2 g = p - uDrift; float n = (textureLod(uNoise, g / 9.0, max(lod + 5.83, 0.0)).r - 0.47) * 1.1 + (textureLod(uNoise, g.yx / 2.9, max(lod + 7.46, 0.0)).r - 0.47) * 0.8; S *= mix(clamp(1.0 + n * 1.5, 0.45, 1.6), 1.0, max(under, k.w * 0.6)); } // thick and thin places show through a grey ceiling
        S *= 1.0 - 0.35 * (1.0 - h) * min(rainField(p, -9.0), 1.0) * (1.0 - under);
        S = mix(S, vec3(dot(S, vec3(0.3, 0.5, 0.2))), 0.55 * (1.0 - exp(-tau * 0.09)) * (1.0 - under)); // deep inside, light from all sides runs together to grey
        if (uBolt.w > 0.0) { vec3 q = vec3(p - uBolt.xy, (alt - uBoltAlt) * 1.4); S += vec3(0.62, 0.70, 1.0) * uBolt.w * exp(-length(q) / uBolt.z); }
        S += vec3(0.0035, 0.0040, 0.0055) * uNight;
        float o = 1.0 - exp(-r * s * dt), w = T * o; last = S; L += S * w; dist += t * w; sum += w; T *= 1.0 - o; if (start > 8e3) start = t;
      }
      if (r > 0.004) { gap = 0.0; t += dt * (0.85 + 0.3 * jit); } else { gap++; t += min(fine * (1.0 + 0.7 * gap), 0.12 + 0.055 * t); } // pores and hollows are crossed ever faster
    }
    if (short_) { float w = T * smoothstep(0.02, 0.5, 1.0 - T); L += last * w; sum += w; dist += t * w; T -= w; } // out of steps inside a cloud: the rest is more of the same
    float A = 1.0 - T; if (T < 0.015) { L /= A; T = 0.0; } dist = sum > 0.0 ? dist / sum : 9e3;
    float gone = smoothstep(140.0, 60.0, dist); L *= gone; T = 1.0 - (1.0 - T) * gone;
  }
  { // ice cloud, combed out by the wind at 9 km
    float h = 9.2, t = uEye.y > h ? reach(d, h) : climb(d, h); if (t > 0.0 && t < min(land, 260.0) && max(uVeil.x, uVeil.y) > 0.01) {
      vec2 p = ground(d, t), q = p - uDrift * 1.5; float v = mix(uVeil.x, uVeil.y, behind(p)), l = log2(max(t * uPixel * 2.0, 0.01)); vec2 bend = vec2(textureLod(uNoise, q / 130.0, max(l + 2.0, 4.0)).r, textureLod(uNoise, q.yx / 130.0 + 0.4, max(l + 2.0, 4.0)).r) - 0.47;
      vec2 g = mat2(0.82, -0.57, 0.57, 0.82) * q + bend * 9.0; float big = textureLod(uNoise, q / 230.0 + 0.2, max(l + 1.2, 0.0)).r, comb = textureLod(uNoise, g / vec2(210.0, 30.0) + bend * 0.12, max(l + 4.1, 0.0)).r * 0.55 + textureLod(uNoise, g / vec2(88.0, 7.0) + bend * 0.25, max(l + 6.2, 0.0)).r * 0.30 + textureLod(uNoise, g / vec2(34.0, 1.9), max(l + 8.1, 0.0)).r * 0.15;
      float r = smoothstep(0.40, 0.80, comb) * smoothstep(0.66 - 0.32 * v, 0.98 - 0.32 * v, big + comb * 0.35) * (0.4 + 0.6 * v), slant = 1.0 / max(abs(d.y), 0.12), o = (1.0 - exp(-r * 0.34 * min(slant, 4.0))) * smoothstep(260.0, 80.0, t); float mu = dot(upAt(d, t), uSun);
      vec3 S = sunAt(h, mu) * smoothstep(-0.11, 0.0, mu) * (0.50 + 0.10 * min(lobe(cs, 0.75), 9.0)) + skyFill(mu) * 0.8; float A = 1.0 - T, front = step(t, dist); // from above it lies in front of the heaps
      L = mix(L + T * S * o, L * (1.0 - o) + S * o, front); float B = 1.0 - T * (1.0 - o); dist = A + o > 1e-4 ? (min(dist, 9e3) * A * mix(1.0, 1.0 - o, front) + t * o * mix(T, 1.0, front)) / max(B, 1e-4) : 9e3; T = 1.0 - B; if (o > 0.01) start = min(start, t); } }
  float sunny = 0.0, all_ = 0.0; if (uSun.y > 0.02 && uCover > 0.1) { float to = min(land, 45.0); for (int i = 0; i < 7; i++) { float u = (float(i) + jit) / 7.0, t = to * u * u, w = u * exp(-t / 22.0); sunny += w * cloudShade(ground(d, t), altAt(d, t), uSun.y); all_ += w; } sunny /= max(all_, 1e-4); } else sunny = 1.0;
  cloud = vec4(L, 1.0 - T); where_ = vec4(min(dist, 9e3), start, land, sunny);
}`;
/** Gathers frames: finds where each piece of cloud was a moment ago and mixes the old picture in, held within what is there now. */
export const gatherFragment = /* glsl */ `
precision highp float; precision highp sampler2D; in vec2 vUv;
uniform sampler2D uRaw; uniform sampler2D uRawAt; uniform sampler2D uPast; uniform sampler2D uPastAt; uniform mat4 uWas; uniform vec3 uMoved; uniform float uKeep; uniform vec3 uRight; uniform vec3 uUpward; uniform vec3 uForward;
layout(location = 0) out vec4 cloud; layout(location = 1) out vec4 where_;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy), top = textureSize(uRaw, 0) - 1; vec4 v = texelFetch(uRaw, c, 0), w = texelFetch(uRawAt, c, 0), m = vec4(0.0), q = vec4(0.0); float near = w.x, land = w.z;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { ivec2 at = clamp(c + ivec2(i, j), ivec2(0), top); vec4 s = texelFetch(uRaw, at, 0); m += s; q += s * s; near = min(near, texelFetch(uRawAt, at, 0).x); }
  m /= 9.0; vec4 sd = sqrt(max(q / 9.0 - m * m, 0.0)) * 1.5 + 0.004; cloud = v; where_ = w; if (uKeep <= 0.0) return;
  vec3 d = normalize(uForward + uRight * (vUv.x * 2.0 - 1.0) + uUpward * (vUv.y * 2.0 - 1.0)); vec4 p = uWas * vec4(d * min(near, 200.0) + uMoved, 1.0); vec2 uv = p.xy / p.w * 0.5 + 0.5; if (p.w <= 0.0 || any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return;
  vec4 old = texture(uPast, uv), oldAt = texture(uPastAt, uv); float k = uKeep * (1.0 - 0.6 * smoothstep(0.1, 0.6, abs(log(max(oldAt.z, 0.01) / max(land, 0.01))))); cloud = mix(v, clamp(old, m - sd, m + sd), k);
  where_ = vec4(exp(mix(log(max(w.x, 0.01)), log(max(oldAt.x, 0.01)), k * step(0.02, old.a))), mix(w.y, oldAt.y, oldAt.y < 8e3 && w.y < 8e3 ? k : 0.0), land, mix(w.w, oldAt.w, k));
}`;
export const finalFragment = (low: boolean) => /* glsl */ `
#define AIR_STEPS ${low ? 9 : 14}
#define RAIN_STEPS ${low ? 7 : 12}
#define RAIN_LAYERS ${low ? 4 : 5}
${common}
${air}
${volume}
in vec3 vRay; in vec2 vUv; uniform sampler2D uCloud; uniform sampler2D uCloudAt; uniform vec4 uBolt; uniform float uBoltSeed; uniform float uBloom;
uniform vec4 uHeat; uniform vec4 uShim; // hot exhaust on screen: from, to; radius at both ends, strength, aspect
uniform sampler2D uScene; uniform sampler2D uFire; uniform float uFireAt; uniform float uExposure; uniform float uRain; uniform float uTime; uniform float uFog; uniform vec4 uFall; uniform vec4 uFallAt; uniform vec4 uBeam; uniform vec3 uBeamDir; // fall: where drops come from, speed; at: distance run, spacing, nearest layer, amount near the eye
out vec4 color;
float star(vec3 d) {
  vec2 g = vec2(atan(d.x, d.z) * 60.0, asin(d.y) * 60.0), id = floor(g);
  float r = hash(id + 11.0); if (r < 0.93) return 0.0;
  vec2 c = vec2(hash(id), hash(id + 3.0)) * 0.6 + 0.2;
  return smoothstep(0.11, 0.0, length((fract(g) - c) * vec2(cos(asin(d.y)), 1.0))) * pow((r - 0.93) / 0.07, 4.0);
}
/** Drops on tubes around the way they fall past the eye: threads hang still in the world, and rush at a moving aircraft. */
float drops(vec3 d, float farm, out float near) {
  vec3 ax = uFall.xyz; float ca = dot(d, ax), sa = sqrt(max(1.0 - ca * ca, 1e-5)); near = 0.0; if (sa < 0.03) return 0.0;
  vec3 A = normalize(abs(ax.y) > 0.9 ? cross(ax, vec3(1.0, 0.0, 0.0)) : cross(ax, vec3(0.0, 1.0, 0.0))), B = cross(ax, A); float phi = atan(dot(d, B), dot(d, A)) / (2.0 * PI) + 0.5, sum = 0.0, len = uFall.w * 0.030, cellL = uFallAt.y;
  for (int k = 0; k < RAIN_LAYERS; k++) {
    float r = uFallAt.z * pow(2.05, float(k)), dist = r / sa; if (dist > farm) break;
    float n = floor(2.0 * PI * r / (0.085 * pow(1.55, float(k)))), u = phi * n, id = floor(u), h = hash(vec2(id, 7.0 + float(k) * 31.0)), q = (r * ca / sa + uFallAt.x * (0.92 + 0.16 * h)) / cellL + h * 17.0, row = floor(q), g = hash(vec2(id + float(k) * 71.0, mod(row, 512.0)));
    if (g > uFallAt.w * 0.62) continue;
    float w = 2.0 * PI * r / n, x = (fract(u) - 0.5 - (fract(g * 91.7) - 0.5) * 0.6) * w, z = (fract(q) - 0.5) * cellL, thick = 0.0011 + 0.0012 * fract(g * 53.0), pix = dist * uPixel * 0.75, half_ = max(thick, pix);
    float a = smoothstep(half_, half_ * 0.35, abs(x)) * smoothstep(0.5, 0.36, abs(z) / max(len * (0.7 + 0.6 * fract(g * 17.0)), pix * 3.0)) * min(thick / pix * 0.75, 1.0) * smoothstep(0.03, 0.16, sa);
    a *= 0.62 * smoothstep(farm, farm * 0.8, dist); sum += a * (1.0 - sum); near += a / (1.0 + dist * dist * 0.012);
  }
  return sum;
}
/** Curtains of rain under the cloud base between the eye and what is behind them. */
vec4 curtain(vec3 d, float far, float jitter) {
  if (uShower.x < 0.004) return vec4(0.0, 0.0, 0.0, 1.0);
  float top = mix(max(uEye.y + 0.12, uBase), uBase, smoothstep(0.15, 0.6, uEye.y - uBase)); // just above the ragged base there is still rain all round
  float a = 0.0, b = min(far, 60.0); if (uEye.y > top) { a = reach(d, top); if (a < 0.0) return vec4(0.0, 0.0, 0.0, 1.0); } else b = min(b, climb(d, top)); if (b <= a) return vec4(0.0, 0.0, 0.0, 1.0);
  float depth = 0.0, bow = 0.0, last = 0.0;
  for (int i = 0; i < RAIN_STEPS; i++) { float u = (float(i) + 0.45 + jitter * 0.04) / float(RAIN_STEPS), t = a + (b - a) * u * u, dt = (b - a) * 2.0 * u / float(RAIN_STEPS), alt = altAt(d, t), f = rainField(ground(d, t) + vec2(0.35, 0.12) * (alt - 0.3), log2(dt) - 0.5) * smoothstep(60.0, 34.0, t); /* fall streaks lean with the wind */ depth += f * dt * smoothstep(top + 0.05, top - 0.25, alt); }
  float T = exp(-depth * 0.46), mu = uSun.y; vec3 fill = skyFill(mu), c = mix(fill, vec3(dot(fill, vec3(0.24, 0.50, 0.26))), 0.55) * mix(0.72, 0.50, 1.0 - exp(-depth * 0.12)) + sunAt(0.3, mu) * max(mu, 0.0) * 0.10 * (1.0 - uShower.z);
  float open_ = clamp(1.0 - uShower.z * 2.2, 0.0, 1.0) * smoothstep(0.0, 0.06, mu) * smoothstep(0.75, 0.6, mu); if (open_ > 0.0) { // opposite a low sun the drops send back a bow
    float an = degrees(acos(clamp(-dot(d, uSun), -1.0, 1.0))); vec3 x = vec3((an - 41.5) / 0.95) - vec3(0.95, 0.0, -0.95), y = vec3((an - 51.6) / 1.5) + vec3(0.95, 0.0, -0.95), hue = exp(-x * x * 1.3), two = exp(-y * y * 1.3);
    c += (hue * 0.40 + two * 0.10 + 0.05 * smoothstep(41.0, 38.0, an)) * sunAt(0.3, mu) * open_ * 0.55; }
  return vec4(c * (1.0 - T), T);
}
/** The small cloud picture at the size of the screen: only from pixels that see as far as this one does. */
vec4 clouds(vec3 d, float far, out float hit, out float sunny) {
  vec2 n = vec2(textureSize(uCloud, 0)), at = vUv * n - 0.5, f = fract(at); ivec2 c = ivec2(floor(at)), top = ivec2(n) - 1; vec4 sum = vec4(0.0), w4 = vec4(0.0); float all_ = 0.0; bool close = far < 0.6; float lf = log(max(far, 0.01));
  for (int i = 0; i < 4; i++) { ivec2 o = ivec2(i & 1, i >> 1), q = clamp(c + o, ivec2(0), top); vec4 w = texelFetch(uCloudAt, q, 0); float k = (o.x == 1 ? f.x : 1.0 - f.x) * (o.y == 1 ? f.y : 1.0 - f.y); if (!close) k = k * exp(-6.0 * abs(lf - log(max(w.z, 0.01)))) + 1e-5; vec4 v = texelFetch(uCloud, q, 0); sum += v * k; w4 += w * k; all_ += k; }
  sum /= all_; w4 /= all_; hit = min(w4.x, 9e3); sunny = w4.w;
  if (close) { // between the eye and its own aircraft only the cloud it is flying in counts
    if (w4.y > far * 1.2 + 0.02 || sum.a < 0.01) return vec4(0.0);
    vec2 p = ground(d, far * 0.5); vec4 k = column(p, -7.0); float a = 1.0 - exp(-puff(p, altAt(d, far * 0.5), k, -7.0, 1.0) * thick(k.w) * far); hit = far * 0.5; return vec4(sum.rgb / sum.a, 1.0) * min(a, sum.a); }
  return sum;
}
/** A stroke of lightning between the cloud and the ground: one path, soft, gone with the flash. */
vec3 stroke(vec3 d, float far) {
  if (uBoltSeed < 0.0) return vec3(0.0);
  vec2 to = uBolt.xy - uEye.xz; float D = length(to), run = length(d.xz); if (run < 0.05) return vec3(0.0); vec2 u = to / max(D, 0.01); float along = dot(d.xz / run, u); if (along < 0.3) return vec3(0.0);
  float t = D / along / run, h = altAt(d, t), top = uBase + 0.35, x = dot(ground(d, t) - uBolt.xy, vec2(-u.y, u.x)); vec3 glow = vec3(0.10 * exp(-length(vec2(x, max(max(-h, h - top), 0.0))) / 0.9)) * smoothstep(0.3, 0.7, along); // the rain around it lights up
  if (h < top && h > 0.0 && t < far + 0.3) {
    float y = h / 0.9 + uBoltSeed, bend = (textureLod(uNoise, vec2(y * 0.05, uBoltSeed), 0.0).r - 0.47) * 1.7 * (top - h) + (textureLod(uNoise, vec2(y * 0.31, uBoltSeed + 0.3), 0.0).r - 0.47) * 0.16, w = max(0.006, t * uPixel * 0.8), r = abs(x - bend);
    float split = h - uBase * 0.55, fork = split < 0.0 ? abs(x - bend - (-split) * 0.55 - (textureLod(uNoise, vec2(y * 0.27, uBoltSeed + 0.6), 0.0).r - 0.47) * 0.2) : 9.0;
    glow += (3.0 * smoothstep(w, 0.0, r) + 0.4 * exp(-r / 0.05) + smoothstep(-uBase * 0.45, 0.0, split) * smoothstep(w, 0.0, fork) * 1.2) * smoothstep(top, top - 0.2, h); }
  return vec3(0.75, 0.82, 1.0) * uBolt.w * exp(-t * 0.06) * glow;
}
/** A small copy of the picture spread with a round filter: plain sampling shows its texels as boxes around bright lights at night. */
vec3 wide(sampler2D s, int l) {
  vec2 n = vec2(textureSize(s, l)), p = vUv * n - 0.5, f = fract(p); p -= f; vec2 a = 1.0 - f, w0 = a * a * a / 6.0, w3 = f * f * f / 6.0, w1 = 2.0 / 3.0 - 0.5 * f * f * (2.0 - f), w2 = 1.0 - w0 - w1 - w3, u = w0 + w1, v = w2 + w3, lo = (p - 0.5 + w1 / u) / n, hi = (p + 1.5 + w3 / v) / n; float k = float(l);
  return (textureLod(s, lo, k).rgb * u.x + textureLod(s, vec2(hi.x, lo.y), k).rgb * v.x) * u.y + (textureLod(s, vec2(lo.x, hi.y), k).rgb * u.x + textureLod(s, hi, k).rgb * v.x) * v.y;
}
/** What is brighter than the first amount, levelling off gently at the second. */
vec3 ease(vec3 c, float from, float most) { c = max(c - from, 0.0); return c * most / (c + most); }
void main() {
  vec3 d = normalize(vRay);
  float jitter = hash(gl_FragCoord.xy); vec2 at = vUv;
  if (uShim.y > 0.0) { vec2 k = vec2(uShim.w, 1.0), p = (vUv - uHeat.xy) * k, ax = (uHeat.zw - uHeat.xy) * k; float l = max(length(ax), 1e-4), t = dot(p, ax) / l / l, r = length(p - ax * clamp(t, 0.0, 1.0)) / mix(uShim.x, uShim.y, clamp(t, 0.0, 1.0)); if (t > -0.05 && r < 1.0) { vec2 q = p / max(uShim.y, 1e-3); at += (vec2(texture(uNoise, q * 0.23 + vec2(0.0, uTime * 0.31) - ax / l * uTime * 0.9).r, texture(uNoise, q * 0.21 + 0.4 - ax / l * uTime * 1.1).r) - 0.5) * uShim.z * uShim.y * (1.0 - r) * smoothstep(-0.05, 0.10, t) * smoothstep(1.05, 0.55, t) / k; } }
  vec4 s = texture(uScene, at);
  vec3 c = s.rgb;
  float far, open = 0.0;
  float gt = reach(d, 0.0), full = gt > 0.0 ? exp(-gt / 30.0) * 0.97 : 0.0; // nothing in the scene is farther than the sea behind it: less than this is a pixel the scene covers in part
  if (s.a > 0.0025 && s.a >= full) far = -log(min(s.a, 1.0)) * 30.0;
  else {
    if (gt > 0.0) {
      far = gt;
      float mu = dot(upAt(d, gt), uSun);
      vec2 p = ground(d, gt);
      c += (1.0 - min(s.a / full, 1.0)) * sea(vec3(0.006, 0.022, 0.045), d, p, gt * uPixel / max(sqrt(abs(d.y)), 0.12), mu, sunAt(0.0, mu), cloudShade(p, 0.0, mu));
    } else {
      open = 1.0;
      float b = (R + uEye.y) * d.y;
      far = -b + sqrt(b * b + (70.0 - uEye.y) * (2.0 * R + 70.0 + uEye.y));
      c += vec3(star(d)) * mix(0.5, 0.2, min(uBloom, 1.0)) * smoothstep(-0.05, -0.2, uSun.y) + vec3(0.0105, 0.0088, 0.0092) * exp(-max(d.y, 0.0) * 7.0) * min(uBloom, 1.0); // a big city lights the air over it
    }
  }
  float farScene = far, hit;
  float sunny; vec4 cloud = clouds(d, open > 0.5 ? 9e3 : far, hit, sunny);
  bool over = uEye.y > uBase + 0.3; if (over) { vec4 r = curtain(d, open > 0.5 ? 1e4 : far, jitter); c = c * r.a + r.rgb; } // rain below the clouds is seen through their gaps
  c = c * (1.0 - cloud.a) + cloud.rgb;
  far = mix(far, min(hit, far), cloud.a);
  vec3 T;
  vec3 light = airlight(d, far, 0.25 + jitter * 0.5, T) * mix(1.0, sunny, 0.62 * smoothstep(0.02, 0.10, uSun.y));
  c = c * T + light; if (open > 0.5) c += s.rgb * (1.0 - T * (1.0 - cloud.a)) * min(uBloom, 1.0); // a show burns in front of the clouds
  float lit = uFireAt < 0.0 ? 0.0 : s.a > 0.0025 && s.a >= full && -log(min(s.a, 1.0)) * 30.0 < uFireAt * 0.8 - 0.03 ? 0.0 : 1.0;
  if (open > 0.5) {
    float sd = dot(d, uSun);
    c += (smoothstep(0.99994, 0.99998, sd) * 26.0 + pow(max(sd, 0.0), 1400.0) * 0.9) * T * (1.0 - cloud.a);
  }
  if (uFog > 0.0) { // ground fog, about 250 m deep
    float h0 = uEye.y * 1000.0, depth = uFog * 12.0 * (abs(d.y) < 1e-3 ? far * exp(-h0 / 90.0) : 0.09 / abs(d.y) * abs(exp(-h0 / 90.0) - exp(-max(h0 + d.y * far * 1000.0, 0.0) / 90.0)));
    c = mix(sunAt(0.0, uSun.y) * max(uSun.y, 0.0) * 0.55 + skyFill(uSun.y) * 0.75 + vec3(0.02, 0.014, 0.008) * uNight, c, exp(-depth));
  }
  { // after the mist, which lies along the ground behind most of the rain
    vec4 r = over ? vec4(0.0, 0.0, 0.0, 1.0) : curtain(d, open > 0.5 ? 1e4 : far, jitter); c = c * r.a + r.rgb; if (uBolt.w > 0.0) c += stroke(d, open > 0.5 ? 9e3 : farScene) * exp(-0.13 * length(uBolt.xy - uEye.xz) * rainField(mix(uBolt.xy, uEye.xz, 0.5), 1.0)) * (1.0 - cloud.a * step(hit, length(uBolt.xy - uEye.xz) * 0.8)); }
  vec3 glow = max(min(textureLod(uScene, vUv, 2.0).rgb, 2.0) - 0.5, 0.0) * 0.04 + ease(wide(uScene, 3), 0.4, 0.8) * 0.035 + ease(wide(uScene, 4), 0.12, 0.48) * 0.05 * uNight;
  if (lit > 0.0) { vec4 fr = texture(uFire, at); c = c * (1.0 - clamp(fr.a, 0.0, 1.0)) + fr.rgb; glow += max(min(textureLod(uFire, vUv, 2.0).rgb, 2.0) - 0.5, 0.0) * 0.04 + ease(wide(uFire, 3), 0.4, 0.8) * 0.035 + ease(wide(uFire, 4), 0.0, 0.6) * 0.05 * uNight; }
  if (uBloom > 0.0) glow += uBloom * (ease(wide(uScene, 3), 0.5, 2.0) * 0.045 + ease(wide(uScene, 4), 0.25, 1.6) * 0.045 + ease(wide(uScene, 5), 0.0, 1.0) * 0.028);
  c += min(glow, 1.5);
  if (uRain > 0.004) { float near, a = drops(d, open > 0.5 ? 1e5 : min(farScene * 1000.0, 1e5), near); vec3 p = d * uFallAt.z * 2.0 - uBeam.xyz; float beam = uBeam.w * smoothstep(0.90, 0.985, dot(normalize(p), uBeamDir));
    c = mix(c, skyFill(uSun.y) * 0.95 + vec3(0.030, 0.026, 0.021) * uNight + vec3(1.0, 0.93, 0.82) * beam * 0.55, min(a, 0.75)); }
  color = vec4(encode(c * uExposure) + (hash(gl_FragCoord.xy + 7.0) - 0.5) / 160.0, 1.0);
}`;

/** The cockpit, drawn over the finished view with its own depth. The same vertices also draw the sun's shadow map. */
export const cabinVertex = /* glsl */ `
in vec3 position; in vec3 normal; in vec2 uv; in vec4 aLook;
uniform mat4 uModel; uniform mat4 uView; uniform mat4 uPart; uniform mat4 uSunM; uniform float uPass;
out vec3 vP; out vec3 vN; out vec2 vUv; out vec4 vLook; out vec3 vLocal; out vec3 vLocalN;
void main() {
  vec4 l = uPart * vec4(position, 1.0); vLocal = l.xyz; vLocalN = mat3(uPart) * normal;
  vec4 p = uModel * l;
  vP = p.xyz; vN = mat3(uModel) * vLocalN; vUv = uv; vLook = aLook;
  gl_Position = uPass > 0.5 ? uSunM * l : uView * p;
}`;
// Kinds: 0 plastic, 1 metal, 2 display, 3 lettered panel, 4 leather, 5 tinted visor, 6 window glass, 7 painted lining, 8 sheepskin, 9 webbing, 12 fighter canopy
export const cabinFragment = /* glsl */ `
${common}
precision highp sampler3D; precision highp sampler2DShadow;
in vec3 vP; in vec3 vN; in vec2 vUv; in vec4 vLook; in vec3 vLocal; in vec3 vLocalN;
uniform sampler2D uSkin; uniform vec3 uSun; uniform vec3 uLight; uniform vec3 uSky; uniform vec3 uBelow; uniform float uExposure; uniform vec4 uGlow; // flood, panel, displays, light from the displays
uniform vec3 uSunLocal; uniform float uHot; uniform sampler2D uNoise; uniform mat4 uModel; uniform float uPass; uniform mat4 uSunM; uniform sampler2DShadow uSunMap; uniform sampler3D uVox; uniform vec3 uVoxLow; uniform vec3 uVoxSize; uniform vec4 uDrops; // rain, seconds, how fast air drags the water (0 to 1), distance dragged
uniform sampler2D uBehind; uniform vec2 uPixels; uniform vec4 uWipe; // the finished view outside; one over the screen; wiper pivot, phase, on, sweep
uniform vec4 uHome; // passenger cabin: on, x of its centre line, how dark the dimming windows are, half its width at the windows
uniform vec4 uLamps; uniform vec3 uWash; uniform vec3 uCove; uniform vec3 uRoom; // its lamps: distance from the centre line and height of the wall strip and of the ceiling strip; their light; what never goes dark
uniform vec2 uRows; // spacing of the seat rows; past the end of the grid the last rows repeat
uniform float uSoft; // airliner flight deck: gentler sun, more light from the lining
out vec4 color;
/** Share of a widening ray that gets out of the cabin. */
float opening(vec3 p, vec3 d, float wide, float reach) {
  float t = 0.05, free = 1.0; if (uHome.x > 0.5) p.z -= uRows.x * (ceil(max(p.z - 2.9, 0.0) / uRows.x) - ceil(max(-0.95 - p.z, 0.0) / uRows.x));
  for (int i = 0; i < 7; i++) { if (t > reach) break; float w = max(t * wide, 0.044), l = log2(w / 0.044); free *= 1.0 - clamp(textureLod(uVox, (p + d * t - uVoxLow) / uVoxSize, l).r * exp2(l) * 0.72, 0.0, 0.93); t += max(w * 0.85, 0.05); }
  return free;
}
float tri(vec3 p, vec3 w, float s) { return texture(uNoise, p.yz * s).r * w.x + texture(uNoise, p.zx * s).r * w.y + texture(uNoise, p.xy * s).r * w.z; }
float sunlit(vec3 p, vec3 n) {
  vec4 q = uSunM * vec4(p + n * 0.006, 1.0); vec3 s = q.xyz * 0.5 + 0.5; if (abs(q.x) > 0.99 || abs(q.y) > 0.99) return 1.0 - uHome.x; float a = 0.0, r = 1.1 / 2048.0; s.z -= 0.0004;
  a += texture(uSunMap, s + vec3(r, r, 0.0)); a += texture(uSunMap, s + vec3(-r, r, 0.0)); a += texture(uSunMap, s + vec3(r, -r, 0.0)); a += texture(uSunMap, s + vec3(-r, -r, 0.0)); return a * 0.25;
}
float cell(vec2 p);
/** Water on the glass. at: metres on the pane, x across and y along the way it runs. Gives the bend of the view and how much is covered. */
vec3 water(vec2 at, float rain, float fresh) {
  vec3 o = vec3(0.0); float drag = uDrops.z;
  for (int k = 0; k < 3; k++) { // beads that swell, sit and vanish
    float s = k == 0 ? 46.0 : k == 1 ? 83.0 : 150.0; vec2 g = at * s + float(k) * 7.3; g.x += 0.5 * mod(floor(g.y), 2.0); vec2 id = floor(g), q = fract(g) - 0.5; float h = cell(id), life = fract(uDrops.y * (0.05 + 0.13 * h) * (1.0 + drag) + cell(id + 3.0)); vec2 seed = id + floor(uDrops.y * (0.05 + 0.13 * h) * (1.0 + drag) + cell(id + 3.0)) * 13.0; seed = mod(seed, 511.0);
    if (cell(seed + 9.0) > rain * fresh * (k == 0 ? 0.55 : 0.85)) continue; float r = (0.13 + 0.25 * cell(seed + 5.0) * cell(seed + 6.0) * 1.6) * smoothstep(0.0, 0.05, life) * (1.0 - smoothstep(0.85, 1.0, life)) * (1.0 - 0.35 * drag);
    q -= (vec2(cell(seed + 1.0), cell(seed + 2.0)) - 0.5) * 0.45; q.y -= drag * (life - 0.5) * 0.25; q *= vec2(1.0 + 0.4 * drag + 0.12 * sin(q.y * 21.0 + h * 9.0), 1.0 - 0.3 * drag); float d = length(q) / max(r, 1e-3), m = smoothstep(1.0, 0.78, d); if (m > o.z) o = vec3(q / max(r, 1e-3), m);
  }
  for (int k = 0; k < 2; k++) { // runners: a heavy head and the thin broken trail it leaves
    float w = k == 0 ? 15.0 : 27.0, L = k == 0 ? 0.62 : 0.40; float x = at.x * w + 0.33 * (texture(uNoise, vec2(floor(at.x * w) * 0.173, at.y * 0.9)).r - 0.47) * 4.0 * (1.0 - 0.6 * drag) + float(k) * 3.7, id = floor(x), h = cell(vec2(id, 4.0 + float(k))), run = (at.y - uDrops.w * (0.55 + 0.9 * h) - h * 7.0) / L, row = floor(run), f = fract(run), g = cell(vec2(id, mod(row, 509.0) + 20.0));
    if (g > rain * fresh * 0.62) continue; float cx = fract(x) - 0.5, back = 0.86 - f; float hr = 0.17 + 0.10 * cell(vec2(id + 7.0, mod(row, 509.0))); vec2 q = vec2(cx, -back * L * w * 0.72) / hr; float m = smoothstep(1.0, 0.75, length(q)); if (m > o.z) o = vec3(q, m);
    if (back > 0.0) { float tw = hr * mix(0.62, 0.22, back / 0.86) * (0.55 + 0.9 * texture(uNoise, vec2(h, at.y * 2.3)).r), t = cx / max(tw, 1e-3); m = smoothstep(1.0, 0.6, abs(t)) * smoothstep(0.86, 0.25, back) * smoothstep(0.30, 0.42, texture(uNoise, vec2(h * 3.0, at.y * 5.1)).r + 0.25 * (1.0 - back)) * 0.8; if (m > o.z) o = vec3(t, 0.0, m); }
  }
  return o;
}
float cell(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
void main() {
  if (uPass > 0.5) { color = vec4(1.0); return; }
  vec3 view = normalize(-vP), n = normalize(vN), ln = normalize(vLocalN); if (dot(n, view) < 0.0) { n = -n; ln = -ln; }
  mat3 toWorld = mat3(uModel); vec3 lv = view * toWorld;
  float kind = floor(vLook.a + 0.5); vec3 skyish = mix(uBelow, uSky * 1.6, smoothstep(-0.25, 0.35, n.y));
  if (kind == 6.0 || kind == 12.0) { // window: dust that catches the sun, a ghost of the panel below, rain
    float toSun = max(dot(-view, uSun), 0.0), dust = texture(uNoise, vUv * 3.1).r * texture(uNoise, vUv * 0.7 + 0.3).r, streaks = smoothstep(0.62, 0.95, texture(uNoise, vUv * vec2(9.0, 0.9)).r);
    float fres = 0.02 + 0.6 * pow(1.0 - abs(dot(n, view)), 5.0); vec3 add = uLight * (dust * 0.9 + streaks * 0.35) * (pow(toSun, 6.0) * 0.10 + pow(toSun, 90.0) * 0.5) + (uSky * 0.35 + uLight * 0.05) * fres + uSky * dust * 0.012; float a = 0.0;
    vec3 c = add * uExposure; float o = clamp(max(c.r, max(c.g, c.b)) * 1.4, 0.0, 0.6); color = vec4(encode(o > 0.001 ? c / max(o, 0.001) : c), o);
    if (kind == 12.0) { // canopy: smoke tint, the sky and the sills mirrored in the curve and a bright foot. vUv: over the top from sill to sill, metres along
      vec3 d = -lv, r = reflect(d, ln), wr = toWorld * r; float u = vUv.x, foot = min(u, 1.0 - u) * 1.3, cosv = abs(dot(n, view)), mirror = 0.06 + 0.9 * pow(1.0 - cosv, 4.0);
      float t = min((0.44 - vLocal.x * (r.x < 0.0 ? -1.0 : 1.0)) / max(abs(r.x), 1e-3), 4.0), clear_ = smoothstep(-0.24, -0.08, vLocal.y + r.y * t); // the far wall or the sky above it
      vec3 seen = mix(uSky * 0.10 + uLight * 0.03, mix(uBelow, uSky * 1.5, smoothstep(-0.2, 0.4, wr.y)), clear_) * mirror;
      float z = vUv.y - 0.10 * pow(abs(u - 0.5) * 2.0, 2.0), arc = (z - 0.70) / 0.022, day_ = smoothstep(0.08, 0.40, uSun.y); // one faint hoop over the instrument cover, by daylight only: anything stronger reads as cloud or light in the sky
      seen += uSky * day_ * exp(-arc * arc) * 0.13 * smoothstep(0.05, 0.22, min(u, 1.0 - u)); seen += (uSky * 0.4 + uLight * 0.05) * exp(-foot / 0.03) * mix(0.25, 0.8, day_); // the thick edge along the frame
      c += seen; vec3 e = c * uExposure; o = clamp(max(e.r, max(e.g, e.b)) * 1.4, 0.0, 0.6); vec3 lit_ = encode(o > 0.001 ? e / o : e); float k = 0.10; float A = 1.0 - (1.0 - o) * (1.0 - k); color = vec4((lit_ * o + vLook.rgb * k * (1.0 - o)) / A, A); o = A;
    }
    if (uDrops.x > 0.01) { // the drops bend the view outside like small lenses, upside down
      vec3 al = abs(ln); bool top = al.y > 0.86, side = !top && al.x > al.z * 1.15; float drag = uDrops.z; vec2 at = top ? vec2(vLocal.x, -vLocal.z) : side ? (drag > 0.5 ? vec2(vLocal.y, -vLocal.z) : vec2(vLocal.z, -vLocal.y)) : vec2(vLocal.x, (vLocal.y - vLocal.z) * (drag > 0.5 ? 0.76 : -0.76));
      float fresh = 1.0; if (uWipe.z > 0.5 && !side && !top) { if (uWipe.x == 0.0) fresh = 0.4; else { // time since the blade went over
        float s = sign(vLocal.x); vec3 ax = normalize(vec3(0.0, 0.47, 0.88)), p = vLocal - vec3(s * uWipe.x, -0.245 - 0.10 * uSoft, 1.4), u0 = normalize(vec3(0.0, 0.88, -0.47)), v0 = cross(ax, u0); vec2 q = vec2(dot(p, u0), dot(p, v0) * s); float l = length(q), an = atan(q.y, q.x); if (l > 0.17 && l < 0.67 && an > 0.15 && an < 1.44) { float t = acos(clamp(1.0 - 2.0 * (1.42 - an) / 1.25, -1.0, 1.0)), T = 2.0 * PI, age = min(mod(uWipe.y - t, T), mod(uWipe.y - T + t, T)); fresh = 0.04 + 0.55 * smoothstep(0.0, T, age); } } }
      vec3 w = water(at, min(uDrops.x, 1.0), fresh); vec2 lens = side && drag > 0.5 ? w.yx : w.xy; if (!side && drag <= 0.5) lens.y = -lens.y; if (side && drag <= 0.5) lens.y = -lens.y;
      float film = min(uDrops.x, 1.0) * fresh * (0.25 + 0.45 * drag); vec2 wavy = (vec2(texture(uNoise, vec2(at.x * 2.6, at.y * 1.1 - uDrops.w * 0.9)).r, texture(uNoise, vec2(at.x * 2.1 + 0.4, at.y * 0.9 - uDrops.w * 0.7)).r) - 0.47) * film * 0.045;
      vec2 scr = gl_FragCoord.xy * uPixels; float d2 = min(dot(lens, lens), 1.0); vec3 seen = texture(uBehind, clamp(scr + mix(wavy, vec2(lens.x, -lens.y) * (0.05 + 0.13 * d2), w.z), 0.002, 0.998)).rgb; seen *= mix(1.0, 1.06 - 0.42 * smoothstep(0.45, 1.0, d2) * (0.6 + 0.4 * lens.y), w.z); seen += w.z * 0.22 * smoothstep(0.30, 0.0, length(lens - vec2(-0.3, 0.42))) * encode(uSky * uExposure * 1.5);
      float A = max(w.z * 0.94, smoothstep(0.02, 0.3, film) * 0.22); color = vec4(mix(color.rgb, seen, A / max(A + o * (1.0 - A), 1e-3)), A + o * (1.0 - A)); }
    return;
  }
  vec3 base = pow(vLook.rgb, vec3(2.2)); float lit = 0.0, rough = 0.52, f0 = 0.04;
  vec3 w = pow(abs(ln), vec3(4.0)); w /= w.x + w.y + w.z; float px = length(fwidth(vLocal)), sharp = clamp(0.0022 / max(px, 1e-5) - 0.6, 0.0, 1.0);
  float free = opening(vLocal, ln, 1.1, 0.45);
  if (kind == 14.0 || kind == 16.0) { vec3 e = (kind == 14.0 ? uWash : uCove) * vLook.rgb; float across = kind == 14.0 ? 0.80 + 0.20 * smoothstep(-0.2, 0.6, abs(dot(ln, lv))) : 1.0; color = vec4(encode((e * 1.55 * across + (uSky + uLight * 0.1) * 0.06) * uExposure), 1.0); return; } // lamp strips
  if (kind == 17.0) { color = vec4(encode(vec3(0.004, 0.013, 0.050) * (uSky.b + 0.02) * uExposure), uHome.z * 0.90); return; } // window that darkens
  if (kind == 10.0) { vec4 t = texture(uSkin, vUv); color = vec4(t.rgb * t.a * uGlow.z + uSky * 0.012, 1.0); return; } // combiner glass
  if (kind == 2.0) {
    vec3 t = texture(uSkin, vUv, -0.8).rgb; vec3 r = reflect(-lv, ln); float f = 0.025 + 0.6 * pow(1.0 - max(dot(ln, lv), 0.0), 5.0), out_ = opening(vLocal, r, 0.35, 2.0); vec3 wr = toWorld * r;
    vec3 c = pow(t, vec3(2.2)) * uGlow.z * mix(1.5, 2.0, uSoft) + (mix(uBelow, uSky * 1.5, smoothstep(-0.1, 0.3, wr.y)) * out_ + uSky * 0.05) * f * uExposure + uLight * sunlit(vLocal, ln) * max(dot(n, uSun), 0.0) * 0.012; color = vec4(pow(min(c, vec3(1.0)), vec3(1.0 / 2.2)), 1.0); return;
  }
  // Surface: grain, seams and the fine relief that breaks up highlights
  float height = 0.0, bump = 0.0;
  if (kind == 3.0) { vec4 t = texture(uSkin, vUv, -0.8); base = pow(t.rgb, vec3(2.2)); lit = smoothstep(0.55, 0.9, max(t.r, max(t.g, t.b))) * (uHome.x > 0.5 ? vLook.r : 1.0); rough = 0.46; bump = 0.000035; height = tri(vLocal, w, 31.0); }
  else if (kind == 1.0) { rough = 0.26; f0 = 0.5; base *= 0.9 + 0.2 * tri(vLocal, w, 7.0); }
  else if (kind == 4.0 && uHome.x > 0.5) { // hide with fine pores, a few creases and a soft sheen
    float pore = tri(vLocal, w, 58.0), fold = tri(vLocal, w, 4.5); rough = 0.44; height = pore * sharp + smoothstep(0.60, 0.74, fold) * 0.5; bump = 0.00022; base *= 0.93 + 0.08 * (pore - 0.5) * sharp + 0.10 * fold; }
  else if (kind == 4.0) { rough = 0.62; height = tri(vLocal, w, 17.0); bump = 0.00042; base *= 0.72 + 0.5 * height; }
  else if (kind == 7.0 && uHome.x > 0.5) { rough = 0.46; height = tri(vLocal, w, 95.0); bump = 0.00005; base *= 0.985 + 0.03 * (height - 0.5) * sharp; } // moulded lining: clean, with a fine even grain
  else if (kind == 7.0) { rough = 0.48; height = tri(vLocal, w, 42.0); bump = 0.00004; base *= 0.90 + 0.10 * mix(tri(vLocal, w, 1.7), 0.5, 0.75 * uSoft) + 0.10 * height * sharp; }
  else if (kind == 8.0) { rough = 0.92; height = tri(vLocal, w, 26.0); bump = 0.0007; base *= 0.78 + 0.30 * height + 0.10 * tri(vLocal, w, 3.0); }
  else if (kind == 9.0) { rough = 0.8; base *= 0.75 + 0.25 * sin(vUv.x * 260.0) * sin(vUv.y * 260.0); }
  else if (kind > 22.5) { // 23 quilted insulation, 24 riveted sheet with its joints
    vec3 al = abs(ln); vec2 q = al.y > max(al.x, al.z) ? vLocal.xz : al.x > al.z ? vLocal.zy : vLocal.xy; float fine = tri(vLocal, w, 24.0);
    if (kind < 23.5) { vec2 g = vec2(q.x + q.y, q.x - q.y) / 0.13; vec2 f = 0.5 - abs(fract(g) - 0.5); float e = min(f.x, f.y), stitch = 1.0 - smoothstep(0.012, 0.03 + px * 6.0, e); height = 1.0 - pow(1.0 - min(e * 2.6, 1.0), 2.0); bump = 0.011; rough = 0.72; base *= (0.72 + 0.30 * height) * (0.9 + 0.2 * fine) * (1.0 - 0.35 * stitch); }
    else { vec2 cellq = vec2(0.36, 0.27), f = abs(fract(q / cellq + 0.5) - 0.5) * cellq; float e = min(f.x, f.y), aa = px * 0.9, line = 1.0 - smoothstep(0.0010, 0.0022 + aa, e); vec2 r1 = vec2(f.x - 0.011, abs(fract(q.y / 0.030) - 0.5) * 0.030), r2 = vec2(f.y - 0.011, abs(fract(q.x / 0.030) - 0.5) * 0.030); float d = min(length(r1), length(r2)), dome = 1.0 - smoothstep(0.0022, 0.0042 + aa, d); height = dome * 0.6 - line; bump = 0.0016; rough = 0.46; base *= (0.90 + 0.18 * fine) * (1.0 - 0.55 * line * clamp(0.004 / px, 0.0, 1.0)) * (1.0 + 0.22 * dome); }
  }
  else if (kind == 13.0) { // woven cloth: a fine rib and small scattered tufts of a lighter yarn
    vec3 al = abs(ln); vec2 q = al.y > max(al.x, al.z) ? vLocal.xz : al.x > al.z ? vLocal.zy : vLocal.xy; float near_ = clamp(0.0011 / max(px, 1e-5) - 0.35, 0.0, 1.0), mid_ = clamp(0.004 / max(px, 1e-5) - 0.6, 0.0, 1.0); vec2 g = q / vec2(0.009, 0.0055); g.x += 0.5 * mod(floor(g.y), 2.0); vec2 f = fract(g) - 0.5; float dash = step(0.70, cell(mod(floor(g), 311.0))) * smoothstep(0.42, 0.30, abs(f.x)) * smoothstep(0.24, 0.12, abs(f.y));
    height = 0.5 + 0.25 * near_ * sin(q.x * 2600.0) * sin(q.y * 2600.0) + 0.25 * (tri(vLocal, w, 9.0) - 0.5); rough = 0.9; f0 = 0.03; bump = 0.0003; base *= 0.82 + 0.36 * height; base = mix(base, base * 1.5 + 0.010, dash * mid_ * 0.6); }
  else if (kind == 15.0) { // laminate with a straight grain
    vec3 al = abs(ln); vec2 q = al.y > max(al.x, al.z) ? vLocal.zx : al.x > al.z ? vLocal.yz : vLocal.yx; float wave = texture(uNoise, q * vec2(0.9, 2.6)).r, ring = texture(uNoise, vec2(q.x * 0.35 + wave * 0.05, q.y * 7.0)).r, pore = texture(uNoise, vec2(q.x * 3.0, q.y * 60.0)).r; rough = 0.34; height = pore; base *= 0.62 + 0.62 * ring + 0.16 * (pore - 0.5) * sharp; }
  else if (kind == 19.0) { rough = 0.9; f0 = 0.03; height = 0.5 * tri(vLocal, w, 21.0) + 0.5 * tri(vLocal, w, 55.0); bump = 0.0002; base *= 0.80 + 0.34 * height; } // fabric headliner
  else if (kind == 18.0) { height = tri(vLocal, w, 40.0); rough = 0.95; f0 = 0.02; bump = 0.0009; base *= 0.70 + 0.35 * height + 0.25 * step(0.72, texture(uNoise, vLocal.xz * 11.0).r) + 0.10 * tri(vLocal, w, 2.0); }
  else { rough = 0.5; height = tri(vLocal, w, uHome.x > 0.5 ? 85.0 : 36.0); bump = 0.00005; base *= uHome.x > 0.5 ? 0.97 + 0.06 * height * sharp : 0.92 + 0.16 * height; }
  if (bump > 0.0) { vec3 dx = dFdx(vP), dy = dFdy(vP); float hx = dFdx(height) * bump, hy = dFdy(height) * bump; vec3 r1 = cross(dy, n), r2 = cross(n, dx); float det = dot(dx, r1); vec3 g = sign(det) * (hx * r1 + hy * r2); n = normalize(abs(det) * n - g * (kind > 22.5 ? clamp((kind < 23.5 ? 0.03 : 0.006) / px - 0.4, 0.0, 1.0) : sharp)); ln = n * toWorld; }
  if (uHome.x > 0.5) { // Passenger cabin: daylight from both rows of windows, the strip that washes the wall, the strip that lights the ceiling
    float veil = kind == 7.0 ? 0.6 : kind == 19.0 ? 0.85 : 0.0, /* how little the coarse grid may shade the smooth lining */ mx = vLocal.x - uHome.y, sd = mx < 0.0 ? -1.0 : 1.0, ax = abs(mx), y = vLocal.y; vec3 fn = vec3(ln.x * sd, ln.y, ln.z), q = vLocal + ln * 0.03;
    vec3 day = uSky * 0.85 + uBelow * 0.55 + uLight * 0.05; day = mix(vec3(dot(day, vec3(0.33))), day, 0.35);
    float d1 = max(uHome.w - ax, 0.0), d2 = uHome.w + ax, level = smoothstep(-1.35, -0.25, y) * (1.0 - 0.75 * smoothstep(0.34, 0.62, y)), side_ = opening(q, normalize(vec3(sd, 0.12, 0.0) + ln * 0.6), 0.55, 1.1);
    float win = (0.22 + 0.78 * max(dot(fn, normalize(vec3(1.0, 0.25, 0.0))), 0.0)) / (0.42 + 1.5 * d1) * mix(0.3, 1.0, side_) + (0.2 + 0.8 * max(-fn.x, 0.0)) / (0.42 + 1.5 * d2);
    float reveal = smoothstep(0.004, 0.07, ax - uHome.w ) * (1.0 - smoothstep(0.30, 0.42, abs(y + 0.05)));
    vec3 lamp = vec3(0.0); { vec2 d = vec2(uLamps.x - ax, uLamps.y - y); float l = length(d); float e = (0.12 + 0.88 * max(dot(fn.xy, d / max(l, 1e-3)), 0.0)) / (0.16 + l * 1.05) * smoothstep(0.10, -0.06, y - uLamps.y); vec3 dir = vec3(d.x * sd, d.y, 0.0) / max(l, 1e-3); lamp += uWash * e * mix(0.18, 1.0, max(opening(q, dir, 0.25, max(l - 0.12, 0.06)), veil)) * 0.36; }
    { vec2 d = vec2(uLamps.z - ax, uLamps.w - y); float l = length(d); vec3 dir = vec3(d.x * sd, d.y, 0.0) / max(l, 1e-3); float e = (0.14 + 0.86 * max(dot(fn.xy, d / max(l, 1e-3)), 0.0)) / (0.20 + l * 0.95); lamp += uCove * e * mix(0.12, 1.0, max(opening(q, dir, 0.3, max(l - 0.10, 0.06)), veil)) * 0.46; }
    lamp += (uWash + uCove) * 0.088 * (0.55 + 0.45 * smoothstep(-1.3, 0.3, y)) * (0.85 + 0.15 * ln.y + 0.45 * smoothstep(0.2, 0.55, y) * max(-ln.y, 0.0));
    float ao = mix(0.42, 1.0, free), sh = sunlit(vLocal, normalize(vLocalN) * (dot(normalize(vLocalN), ln) < 0.0 ? -1.0 : 1.0)), ndl = max(dot(n, uSun), 0.0); if (veil > 0.0) sh *= smoothstep(0.45, 1.0, sh) * smoothstep(0.03, 0.22, ndl); // no crumbs of sun along the edges of the reveals
    vec3 dayIn = day * (win * level * 0.42 + reveal * 0.60 + 0.10), c = base * (uLight * ndl * 1.25 * sh + (dayIn + lamp + uRoom) * ao);
    float nv = max(dot(n, view), 0.02); vec3 h = normalize(view + uSun); float nh = max(dot(n, h), 0.0), al = rough * rough, a2 = al * al, D = a2 / (3.1416 * pow(nh * nh * (a2 - 1.0) + 1.0, 2.0)); vec3 F0 = kind == 1.0 ? base : vec3(f0), Fe = F0 + (max(vec3(1.0 - rough), F0) - F0) * pow(1.0 - nv, 5.0);
    vec3 r = reflect(-lv, ln); float rs = r.x * sd, open_ = opening(q, r, 0.25 + rough, 1.4); vec3 seen = day * (0.10 + 0.55 * smoothstep(0.35, 0.95, abs(r.x)) * smoothstep(0.55, 0.0, abs(r.y))) + (uWash + uCove) * (0.05 + 0.40 * smoothstep(0.15, 0.95, r.y));
    c += seen * open_ * Fe * mix(1.0, 0.45, rough) * ao + uLight * ndl * sh * D * F0 * 0.5 / (4.0 * max(ndl, nv) + 0.1);
    if (kind == 3.0) c += base * lit * uWash * 0.30;
    color = vec4(encode(c * uExposure * 1.3), 1.0); return;
  }
  // Sky through the windows: straight out of the surface and towards the glass
  vec3 to = uHome.x > 0.5 ? normalize(vec3(sign(vLocal.x - uHome.y), 0.05, 0.0)) : normalize(vec3(vLocal.x * 1.7, 0.22, 1.05) - vLocal), d1 = normalize(ln * 0.75 + to); float o1 = opening(vLocal + ln * 0.012, d1, 0.7, 2.2), o2 = opening(vLocal + ln * 0.012, normalize(ln + vec3(sign(vLocal.x) * 0.55, 0.15, 0.1)), 0.7, 2.2);
  vec3 g1 = toWorld * d1; float face = 0.35 + 0.65 * max(dot(ln, to), 0.0); vec3 out1 = mix(uBelow, uSky * 1.3, smoothstep(-0.3, 0.3, g1.y)), pale = vec3(dot(out1, vec3(0.33))); out1 = mix(pale, out1, 0.4);
  float hush = mix(0.5, 1.0, free) * (kind == 3.0 ? 1.45 : 1.12); vec3 fill = uSky * 0.55 + uBelow * 0.5 + uLight * 0.06; fill = mix(vec3(dot(fill, vec3(0.33))), fill, 0.4) * vec3(1.04, 1.0, 0.95); vec3 amb = (out1 * (o1 * face * 1.7 + o2 * 0.7) + fill * 0.95) * hush;
  float sh = sunlit(vLocal, normalize(vLocalN) * (dot(normalize(vLocalN), ln) < 0.0 ? -1.0 : 1.0)), ndl = max(dot(n, uSun), 0.0);
  vec3 flood = vec3(1.0, 0.82, 0.62) * uGlow.x * (0.35 + 0.65 * max(ln.y, 0.0)) * hush;
  vec3 at = vec3(sign(vLocal.x) * 0.45, -0.45, 0.88) - vLocal; float dd = dot(at, at); flood += vec3(0.35, 0.62, 1.0) * uGlow.w * max(dot(ln, at) / sqrt(dd) + 0.15, 0.0) * step(0.0, at.z) * free / (dd + 0.12);
  amb *= 1.0 + uSoft * 0.35; vec3 c = base * (uLight * ndl * mix(1.9, 1.15, uSoft) * sh + amb + flood);
  // Highlights: the sun and what the surface mirrors
  vec3 h = normalize(view + uSun); float nh = max(dot(n, h), 0.0), nv = max(dot(n, view), 0.02), al = rough * rough, a2 = al * al, D = a2 / (3.1416 * pow(nh * nh * (a2 - 1.0) + 1.0, 2.0)); vec3 F0 = kind == 1.0 ? base : vec3(f0), F = F0 + (1.0 - F0) * pow(1.0 - max(dot(view, h), 0.0), 5.0);
  c += uLight * ndl * sh * D * F * 0.8 / (4.0 * max(ndl, nv) + 0.1); vec3 r = reflect(-lv, ln), wr = toWorld * r; float seen = opening(vLocal + ln * 0.015, r, 0.3 + rough, 2.0); vec3 Fe = F0 + (max(vec3(1.0 - rough), F0) - F0) * pow(1.0 - nv, 5.0);
  c += (mix(uBelow, uSky * 1.5, smoothstep(-0.2, 0.3, wr.y)) * seen + fill * 0.35) * Fe * hush;
  c += base * lit * mix(vec3(1.0, 0.86, 0.66), vec3(1.0, 0.74, 0.42), uSoft) * (uGlow.y * mix(1.4, 1.6, uSoft) + 0.10 * uGlow.z) + base * uHot * 0.9;
  if (kind == 5.0) { color = vec4(encode((base * (amb + uLight * 0.25 * sh) + uSky * 0.06) * uExposure), 0.72); return; }
  color = vec4(encode(c * uExposure * 1.3), 1.0);
}`;
