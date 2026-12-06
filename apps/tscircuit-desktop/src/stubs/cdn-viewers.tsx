// Stand-ins for runframe's system-block and drawing tabs. tscircuit ships those two
// viewers only as tarballs on its own CDN, not on npm, and runframe lists them as dev
// dependencies, so they never install. The other tabs are unaffected.
const Unavailable = ({ what }: { what: string }) => (
  <div style={{ padding: 24, opacity: 0.7 }}>The {what} view isn't in the desktop app yet.</div>
);
export const SystemBlockViewer = (_: unknown) => <Unavailable what="system block" />;
export const DrawingViewer = (_: unknown) => <Unavailable what="drawing" />;
