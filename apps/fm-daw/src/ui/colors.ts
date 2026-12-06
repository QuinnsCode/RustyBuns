// Every track colour lives here. A colour scheme swaps this list; read a track's through trackColor(i), never a hex.
export const TRACK_COLORS = ["#ff6b4a", "#ffb000", "#7bd389", "#3fc1c9", "#a78bfa", "#ff5d8f", "#5aa9ff", "#c9e265", "#f0a35e", "#9ad0ff", "#e48bd8", "#b8b2a7"];

/** Track i's colour. */
export const trackColor = (i: number): string => TRACK_COLORS[((i % TRACK_COLORS.length) + TRACK_COLORS.length) % TRACK_COLORS.length];
