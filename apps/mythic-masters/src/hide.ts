// What a hide is made of, up close: fur strands and clumps, overlapping scales, pebbled hide or wrinkled skin,
// as a few lines of GLSL bumped into the beast's patched material (beasts.ts `stylize`). Like the field looks
// (effects.ts) it runs in the model's rest-pose space, so there are no UVs or textures and the pattern stays
// stuck to the body; the bump fades out where it would go below a pixel, so a beast far off or in the gallery
// doesn't shimmer. One noise lookup or a 2x2x2 cell search a pixel keeps it inside a phone's frame budget.

export type Surface = "fur" | "scale" | "hide" | "skin";

const FUR = /fur|mane|hair|shag|ruff|whisker|plume|fluff/;
const SCALE = /scale|scute|plate|snake/;
const SKIN = /^skin$|wart|blotch/;
const HARD = /horn|claw|spike|tooth|teeth|beak|talon|tusk|fang|bone|hoof|nail|iron|steel|gold|eye|pearl|shell|plastron|flame|ember|glow|core|spark|wand|cloth|robe|suit|chain/;

/** What the whole beast is covered in, from its materials' names: a furred beast's belly is fur too. */
export function surfaceOf(names: readonly string[]): Surface {
  if (names.some((n) => FUR.test(n) && !/mane|hair|plume|whisker/.test(n)) || names.filter((n) => FUR.test(n)).length > 1) return "fur";
  if (names.some((n) => SCALE.test(n))) return "scale";
  if (names.some((n) => SKIN.test(n))) return "skin";
  return "hide";
}

/** The detail one material wears: a mane is fur on any beast, a horn or a claw stays smooth. */
export function surfaceFor(name: string, beast: Surface): Surface | null {
  if (HARD.test(name)) return null;
  if (FUR.test(name)) return "fur";
  if (SCALE.test(name)) return "scale";
  if (/wing|fin|web|flipper/.test(name)) return beast === "fur" ? "skin" : beast === "scale" ? "hide" : beast;
  return beast;
}

/** Each pattern: `h` 0..1 at point `p` (rest pose, the model about 1 tall), its frequency, how deep the bump,
 * how much the colour darkens in its grooves, how far the raised tips lighten toward white (sheen), and `mottle`:
 * a broad light-dark patchiness (a few patches a body) that, unlike the grain, is still there at fight distance.
 * Fur takes the most of it: strands, clumps and patches are what make a coat read as fur. Skin and hide stay low
 * contrast, a finer or stronger grain there turns into a marble speckle (#2943 round 11). */
const PATTERN: Record<Surface, { freq: number; bump: number; tone: number; tip: number; mottle: number; h: string }> = {
  fur: { freq: 34, bump: 0.035, tone: 0.3, tip: 0.16, mottle: 0.16,
    h: "float c = hdNoise( p * 0.28 + 3.3 ); float s = hdNoise( p * vec3( 1.0, 0.16, 1.0 ) ) * 0.65 + hdNoise( p * vec3( 2.1, 0.3, 2.1 ) + 1.7 ) * 0.35; h = smoothstep( 0.25, 0.75, mix( s, c, 0.35 ) );" },
  scale: { freq: 13, bump: 0.045, tone: 0.28, tip: 0.2, mottle: 0.08, h: "float d = hdCell( p ); h = 1.0 - smoothstep( 0.05, 0.62, d );" },
  hide: { freq: 16, bump: 0.022, tone: 0.07, tip: 0.06, mottle: 0.06, h: "h = 0.6 * hdNoise( p ) + 0.4 * hdNoise( p * 2.3 + 3.1 ); h = smoothstep( 0.2, 0.8, h );" },
  skin: { freq: 9, bump: 0.025, tone: 0.08, tip: 0.06, mottle: 0.05, h: "h = 1.0 - abs( 2.0 * hdNoise( p ) - 1.0 ); h = 0.7 * h * h + 0.3 * hdNoise( p * 3.7 );" },
};

const HELPERS = `
float hdHash( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float hdNoise( vec3 x ) {
  vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( hdHash( i ), hdHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( hdHash( i + vec3( 0, 1, 0 ) ), hdHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
              mix( mix( hdHash( i + vec3( 0, 0, 1 ) ), hdHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( hdHash( i + vec3( 0, 1, 1 ) ), hdHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}
// distance to the nearest cell centre, centres jittered a quarter cell so the 8 nearest cells are enough
float hdCell( vec3 x ) {
  vec3 b = floor( x - 0.5 ); float d = 9.0;
  for ( int k = 0; k < 8; k++ ) {
    vec3 c = b + vec3( float( k & 1 ), float( ( k >> 1 ) & 1 ), float( ( k >> 2 ) & 1 ) );
    vec3 j = vec3( hdHash( c ), hdHash( c + 31.7 ), hdHash( c + 57.3 ) ) - 0.5;
    d = min( d, length( x - c - 0.5 - j * 0.7 ) );
  }
  return d;
}
vec3 hdPerturb( vec3 pos, vec3 n, vec2 dH, float side ) {
  vec3 sx = dFdx( pos ), sy = dFdy( pos ), r1 = cross( sy, n ), r2 = cross( n, sx );
  float det = dot( sx, r1 ) * side;
  vec3 g = sign( det ) * ( dH.x * r1 + dH.y * r2 );
  return normalize( abs( det ) * n - g );
}
`;

/** The GLSL a material splices in: `vert` after begin_vertex, `frag` after normal_fragment_maps (it bends
 * `normal` and darkens `diffuseColor` before the lights read them). `vHideP` is the rest-pose position. */
export function hideDetail(s: Surface) {
  const p = PATTERN[s];
  return {
    key: `hide-${s}`,
    vert: "vHideP = position;",
    pars: `varying vec3 vHideP;\n${HELPERS}`,
    frag: `{
      vec3 p = vHideP * ${p.freq.toFixed(1)}; float h = 0.0;
      ${p.h}
      float fade = 1.0 - smoothstep( 0.3, 0.8, length( fwidth( p ) ) );
      normal = hdPerturb( - vViewPosition, normal, vec2( dFdx( h ), dFdy( h ) ) * ${p.bump.toFixed(3)} * fade, faceDirection );
      diffuseColor.rgb *= 1.0 - ${p.tone.toFixed(2)} * ( 1.0 - h ) * fade;
      diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * 0.6 + 0.4, ${p.tip.toFixed(2)} * h * h * fade );
      float m = 0.65 * hdNoise( vHideP * 2.6 + 11.3 ) + 0.35 * hdNoise( vHideP * 5.9 + 4.7 );
      diffuseColor.rgb *= 1.0 + ${p.mottle.toFixed(2)} * ( 2.0 * smoothstep( 0.2, 0.8, m ) - 1.0 );
    }`,
  };
}

/** Skin as it is on a real animal, over a baked hide's own colours: which beast wears which. */
export type RealSkin = "ox" | "toad" | "ape" | "gecko" | "snake" | "croc" | "sleek" | "wrinkle" | "pelt" | "feather" | "web";
/** Each by the animal its legend builds it on. The ones left out aren't animals (a robe, a suit, stone, bark, a glow). */
const WEARS: Partial<Record<RealSkin, string>> = {
  ox: "hodag ushi-oni",
  toad: "squonk loveland-frogman kappa olgoi-khorkhoi",
  gecko: "tatzelwurm dover-demon lizard-man chupacabra",
  snake: "hydra imugi lambton-worm qilin hoop-snake boitata ninki-nanka red-dragon zmey",
  croc: "afanc emela-ntouka mokele-mbembe tarasque",
  sleek: "nessie champ bunyip camahueto kongamato ropen",
  wrinkle: "grootslang gryla oni dokkaebi curupira hidebehind snallygaster jersey-devil",
  pelt: "kelpie minotaur tikbalang nian manticore",
  feather: "roc",
  ape: "jackalope agropelter beast-of-bray-road tanuki sphinx black-shuck ahuizotl yeti chimera raiju mothman yule-cat teakettler gevaudan cadejo puca wolpertinger ozark-howler rougarou splintercat mapinguari lobizon kallikantzaros nue krampus sasabonsam sasquatch drop-bear wampus-cat fur-bearing-trout kyubi",
};
const REAL = new Map(Object.keys(WEARS).filter(isReal).flatMap((k) => (WEARS[k] ?? "").split(" ").map((id): [string, RealSkin] => [id, k])));
function isReal(k: string): k is RealSkin { return k in WEARS; }
/** The skin a beast's part wears, or null for its painted one. Bare wings and webs are skin stretched thin over veins, whatever the body has. */
export function realSkin(beast: string, part: string): RealSkin | null {
  const own = REAL.get(beast.replace(/\.(lod\d|glb).*$/, "")) ?? null;
  if (own === "wrinkle" && part === "inner") return own;
  if (/^(hide|skin|fur|hand|frill|crest|scale|feather|ear)$/.test(part)) return own;
  return own && own !== "feather" && /^(wing|hindwing|web|fin)$/.test(part) ? "web" : null;
}

/** `h` is the height at `p` (the model 1 tall), `tall` how far it stands (of the height), `dry` and `damp` the roughness of
 * its low and high ground. Damp skin glints on each bump: one smooth highlight over the body reads as a balloon. */
const REALS: Record<RealSkin, { tall: number; dry: number; damp: number; dark: number; freq: number; h: string }> = {
  // thick hide cracked into plates, creased across
  ox: { tall: 0.006, dry: 0.95, damp: 0.72, dark: 0.45, freq: 55, h: "float c = hdCell( p * 55.0 + 1.6 * hdNoise( p * 20.0 ) ); float w = abs( 2.0 * hdNoise( p * vec3( 26.0, 9.0, 9.0 ) ) - 1.0 ); h = ( 1.0 - smoothstep( 0.25, 0.75, c ) ) * 0.6 + smoothstep( 0.0, 0.3, w ) * 0.4;" },
  // loose wet skin: folds, warts of every size, pores between
  toad: { tall: 0.01, dry: 0.6, damp: 0.2, dark: 0.4, freq: 60, h: "float a = hdCell( p * 16.0 ), b = hdCell( p * 34.0 + 5.0 ), big = step( 0.45, hdNoise( p * 7.0 + 2.0 ) ); float f = abs( 2.0 * hdNoise( p * vec3( 8.0, 15.0, 8.0 ) ) - 1.0 ); h = 0.3 * smoothstep( 0.0, 0.25, f ) + 0.45 * big * ( 1.0 - smoothstep( 0.1, 0.42, a ) ) + 0.3 * ( 1.0 - smoothstep( 0.1, 0.45, b ) ) + 0.08 * hdNoise( p * 60.0 );" },
  // an ape's bare face and palms: fine creases, dull
  ape: { tall: 0.0006, dry: 0.85, damp: 0.6, dark: 0.1, freq: 90, h: "float w = abs( 2.0 * hdNoise( p * vec3( 30.0, 80.0, 30.0 ) ) - 1.0 ), v = abs( 2.0 * hdNoise( p * 90.0 + 9.0 ) - 1.0 ); h = 0.65 * smoothstep( 0.0, 0.3, w ) + 0.35 * smoothstep( 0.0, 0.35, v );" },
  // scales in rows, longer than they are wide, each with a ridge down it
  snake: { tall: 0.006, dry: 0.55, damp: 0.2, dark: 0.45, freq: 46, h: "vec3 q = p * vec3( 26.0, 44.0, 44.0 ); float a = hdCell( q ); h = 0.8 * sqrt( 1.0 - smoothstep( 0.02, 0.66, a ) ) + 0.2 * hdNoise( q * vec3( 0.6, 2.4, 2.4 ) );" },
  // broad plates with deep seams, pitted
  croc: { tall: 0.011, dry: 0.9, damp: 0.62, dark: 0.5, freq: 34, h: "float a = hdCell( p * vec3( 15.0, 21.0, 21.0 ) + 0.5 * hdNoise( p * 9.0 ) ); h = 0.85 * ( 1.0 - smoothstep( 0.3, 0.62, a ) ) + 0.15 * hdNoise( p * 70.0 );" },
  // a seal's or a whale's: smooth and wet, long faint folds, a few scars
  sleek: { tall: 0.0032, dry: 0.66, damp: 0.34, dark: 0.34, freq: 40, h: "float f = abs( 2.0 * hdNoise( p * vec3( 5.0, 13.0, 9.0 ) ) - 1.0 ), n = hdNoise( p * 40.0 ), b = hdNoise( p * 6.0 + 4.0 ), c = hdCell( p * 52.0 ); h = 0.35 * smoothstep( 0.0, 0.22, f ) + 0.2 * n + 0.3 * smoothstep( 0.3, 0.7, b ) + 0.15 * ( 1.0 - smoothstep( 0.1, 0.5, c ) );" },
  // an elephant's or an old man's: a net of deep creases, dry
  wrinkle: { tall: 0.0032, dry: 0.95, damp: 0.72, dark: 0.3, freq: 90, h: "float a = abs( 2.0 * hdNoise( p * vec3( 26.0, 62.0, 26.0 ) ) - 1.0 ), b = abs( 2.0 * hdNoise( p * vec3( 70.0, 34.0, 70.0 ) + 7.0 ) - 1.0 ); h = 0.55 * smoothstep( 0.0, 0.34, a ) + 0.45 * smoothstep( 0.0, 0.34, b );" },
  // a horse's or a bull's: short hair lying back along the body, with a sheen where it catches
  pelt: { tall: 0.0045, dry: 0.85, damp: 0.5, dark: 0.42, freq: 80, h: "float a = hdNoise( p * vec3( 12.0, 64.0, 64.0 ) ), b = hdNoise( p * vec3( 5.0, 11.0, 11.0 ) + 3.0 ); h = 0.6 * a + 0.4 * b;" },
  // feathers lying over one another, each with its barbs
  feather: { tall: 0.009, dry: 0.8, damp: 0.5, dark: 0.45, freq: 60, h: "vec3 q = p * vec3( 9.0, 19.0, 19.0 ); float a = hdCell( q ), b = hdNoise( p * vec3( 22.0, 110.0, 110.0 ) ); h = ( 1.0 - smoothstep( 0.1, 0.6, a ) ) * 0.75 + b * 0.25;" },
  // skin stretched thin: branching veins stand out, the rest is fine creases
  web: { tall: 0.003, dry: 0.7, damp: 0.36, dark: 0.34, freq: 34, h: "float v = abs( 2.0 * hdNoise( p * vec3( 7.0, 7.0, 10.0 ) ) - 1.0 ), c = abs( 2.0 * hdNoise( p * 34.0 + 5.0 ) - 1.0 ); h = 0.7 * ( 1.0 - smoothstep( 0.0, 0.16, v ) ) + 0.3 * smoothstep( 0.0, 0.4, c );" },
  // round pebbles packed close with a bigger one here and there, a little sticky
  gecko: { tall: 0.007, dry: 0.6, damp: 0.16, dark: 0.5, freq: 62, h: "float a = hdCell( p * 62.0 ), b = hdCell( p * 21.0 + 3.0 ); h = 0.6 * sqrt( 1.0 - smoothstep( 0.0, 0.62, a ) ) + 0.5 * ( 1.0 - smoothstep( 0.08, 0.36, b ) );" },
};
/** Its GLSL, spliced in as `hideDetail`'s is. `cover` is how much of the skin a coat hides there (GLSL, 0 to 1). */
export function realDetail(s: RealSkin, cover: string) {
  const p = REALS[s];
  return {
    key: `real-${s}`,
    vert: "vHideP = position / max( uTop, 1e-4 );",
    pars: `varying vec3 vHideP;\n${HELPERS}`,
    frag: `{
      vec3 p = vHideP; float h = 0.0;
      ${p.h}
      float px = length( fwidth( p ) ), fade = ( 1.0 - smoothstep( 0.35, 0.95, px * ${p.freq.toFixed(1)} ) ) * ( 1.0 - ${cover} );
      float m = length( fwidth( vViewPosition ) ) / max( px, 1e-6 ); // metres in one height of the beast
      normal = hdPerturb( - vViewPosition, normal, vec2( dFdx( h ), dFdy( h ) ) * ${p.tall.toFixed(4)} * m * fade, faceDirection );
      diffuseColor.rgb *= mix( 1.0, mix( ${(1 - p.dark).toFixed(2)}, 1.12, smoothstep( 0.1, 0.7, h ) ), fade );
      roughnessFactor = mix( ${((p.dry + p.damp) / 2 + 0.1).toFixed(2)}, mix( ${p.dry.toFixed(2)}, ${p.damp.toFixed(2)}, smoothstep( 0.35, 0.8, h ) ), fade );
    }`,
  };
}
