// What the showcase worlds (harbour.ts, reef.ts, orchard.ts, windmills.ts) share: the page they sit in and a few
// lines at the top of each world.js. Plain strings: these are the files, so each world reads whole on its own.

export const page = (title: string, back: string) => `<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<body style="margin:0;background:${back}">
<script type="module" src="world.js"></script>
`;

/** After the imports of a world.js that has THREE, and scene = world().scene. */
export const HANDY = `
let seed = 11;
const rnd = (a = 0, b = 1) => a + ((seed = (seed * 16807) % 2147483647) / 2147483647) * (b - a);
// One material per look, so shapes of one colour stay cheap.
const looks = new Map();
const paint = (color, glow = 0, opacity = 1) => {
  const key = color + glow + "/" + opacity;
  if (!looks.has(key)) looks.set(key, new THREE.MeshStandardMaterial({ color, flatShading: true, emissive: glow ? color : "#000000", emissiveIntensity: glow, transparent: opacity < 1, opacity, depthWrite: opacity === 1 }));
  return looks.get(key);
};
const put = (shape, color, x, y, z, { to = scene, glow = 0, opacity = 1, turn = 0, tip = 0, lean = 0, size } = {}) => {
  const m = new THREE.Mesh(shape, paint(color, glow, opacity));
  m.position.set(x, y, z);
  m.rotation.set(tip, turn, lean);
  if (size) m.scale.set(...size);
  to.add(m);
  return m;
};
const group = (x = 0, y = 0, z = 0, turn = 0, to = scene) => {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = turn;
  to.add(g);
  return g;
};
// Many copies of one shape in one draw: spots are [x, y, z, sx, sy, sz, turn, tip].
const many = (shape, color, spots, glow = 0, opacity = 1) => {
  const m = new THREE.InstancedMesh(shape, paint(color, glow, opacity), spots.length), o = new THREE.Object3D();
  spots.forEach(([x, y, z, sx = 1, sy = sx, sz = sx, turn = 0, tip = 0], i) => {
    o.position.set(x, y, z);
    o.scale.set(sx, sy, sz);
    o.rotation.set(tip, turn, 0);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
  });
  scene.add(m);
  return m;
};
// Small drifting things stay home: Agent Galaxy takes the rest as still shapes.
const adrift = (o) => (o.traverse((c) => (c.userData.live = true)), o);
const CUBE = new THREE.BoxGeometry(1, 1, 1);
const BLOB = new THREE.IcosahedronGeometry(1, 1);
const ROCK = new THREE.DodecahedronGeometry(1);
`;
