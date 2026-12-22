# Archery Former

Real-time posture and technique coaching on the phone: the camera feed, a pose model, and an AR
reference silhouette you align yourself with. Runs entirely on device.

## Run it

Needs a physical phone, because simulators have no camera. Expo Go won't work: the app has native code.

```bash
npm install
npx expo run:android --device   # Android 9+ (API 28), JDK 17
npx expo run:ios --device       # iOS 16.4+, needs a Mac with Xcode
```

Checks: `npm test`, `npm run typecheck`, `npm run lint`.

Judge the frame rate in a release build (`--variant release` / `--configuration Release`).
Debug builds are several times slower. The HUD shows the analysed frames per second.

## How a frame flows

| Thread | Work | Code |
| --- | --- | --- |
| Camera | MediaPipe Pose Landmarker (Nitro module, called synchronously from a worklet) | `packages/pose-landmarker`, `src/camera` |
| UI | One Euro smoothing → view mapping → angles → phase logic → Skia paths | `src/session/engine.ts`, `src/core`, `src/overlay` |
| JS | HUD at 10 Hz, voice, haptics | `src/hud`, `src/feedback` |

If inference is slower than the camera, frames are dropped rather than queued, so the overlay
never falls behind. React does not render per frame.

`src/core` is plain TypeScript without native imports, and holds everything worth testing.
Functions there are worklets: **define helpers above the functions that call them**, because
worklets capture their helpers when they are defined.

## Add a drill or sport

1. Add a JSON file to `src/templates` that follows `technique-template.schema.json`.
2. List it in `src/templates/index.ts`.
3. Run `npm test`. It checks the schema, that every ghost satisfies its own constraints, and that
   holding one phase can't complete the next by accident.

### Landmarks

The 33 MediaPipe names (`LEFT_SHOULDER`, `RIGHT_WRIST`, `NOSE`, …) plus `MID_SHOULDER` and `MID_HIP`.

### Metrics

| `metricType` | Landmarks | Degrees |
| --- | --- | --- |
| `joint_angle` | 3 | Interior angle at the middle one, 0 to 180 |
| `segment_horizon_angle` | 2 | Elevation of first → second, −90 to 90, positive when the second is higher |
| `segment_vertical_angle` | 2 | Lean of first → second from straight up, positive towards the camera's right |
| `symmetry_delta` | 2 | Joint angle at the first minus joint angle at the second, e.g. both knees |
| `symmetry_delta` | 3 | Elevation of middle → first minus middle → third |

Horizon and vertical are relative to gravity: the phone's roll is measured and cancelled out.
`cueLow` is shown when the value is below target, `cueHigh` when it is above.

### Phases, holds and faults

- All green runs the hold timer. Amber, or a hidden joint, pauses it. Red restarts it.
- When the hold reaches `holdDurationMs` the next phase starts. After the last one a rep is counted.
- A fault fires when a constraint stays red for `faultAfterMs`, but only after the position was
  reached once. Moving into position is not a fault.

### Silhouettes

`silhouettePose` can use any 0–1 box with equal x and y units. The app scales it by the length of
`scaleReferencePair` and pins it to `anchorLandmark`, so both must be in the pose (as must shoulders
and hips). Write one-sided drills for a right-handed athlete, as the camera sees them, unmirrored.
The "Dominant side" setting flips them.

### Additions to the original schema

Both are optional: `faultAfterMs` on a phase (default 600), and `space: "2d" | "3d"` on a
`joint_angle` (default `2d`). Use `3d` when the joint bends towards the camera.

## Good to know

- The angle targets are sensible starting points, not validated coaching data. Have a coach review
  them before relying on them.
- MediaPipe's CocoaPods are deprecated in favour of Swift Package Manager. The pinned 1.0.1 pod still
  works, but later versions will need the podspec in `packages/pose-landmarker` migrated.
- After editing `packages/pose-landmarker/src/specs`, run `npm run specs`.
- The bundled `.task` models are Google's MediaPipe models (Apache 2.0).
