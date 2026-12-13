# @rustybuns/util breaking changes

What changed in a stable module, newest first, and why. The stable ring's release notes read this.

## 2026-12-10: Bad's constructor declares why and path as fields instead of parameter properties, so Node's type stripping can load guard.ts; same arguments, same readonly why and path, no caller changes

- `guard: constructor(readonly why: string, readonly path: (string | number)[] = [])`

## 2026-12-04: reel optional fields also take undefined, for Fleet Commander's exactOptionalPropertyTypes; callers that compiled before still compile

- `reel: interface Cam { from: Vec3; at: Vec3; fov?: number; roll?: number }`
- `reel: interface Take { seconds: number; shot: Shot; /** How it joins the take before (the first take's is ignored). Default: a cut. */ into?: Into; /** 0..1: time ru…`
- `reel: function truck(subject: Vec3, vista: Vec3, o: { back?: number; height?: number; travel?: number; side?: number; keep?: number; lens?: number } = {}): Shot`
- `reel: function orbit(focus: Vec3, o: { radius?: number; height?: number; turns?: number; start?: number; rise?: number; look?: number; lens?: number } = {}): Shot`
- `reel: function crane(subject: Vec3, vista: Vec3, o: { back?: [from: number, to: number]; height?: [from: number, to: number]; shoulder?: number; lens?: [from: number…`
- `reel: function dollyZoom(focus: Vec3, o: { toward?: number; near?: number; far?: number; height?: number; lens?: number; look?: number } = {}): Shot`
