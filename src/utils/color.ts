/** True if a "#rrggbb" colour is light enough to need dark text/icons on top. */
export const isLightColor = (hex: string): boolean => {
  const h = hex.replace('#', '');
  if (h.length < 6) return false;
  const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 150;
};
