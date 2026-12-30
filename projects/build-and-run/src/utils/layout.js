export const leftMin = 300,
  rightMin = 360,
  grip = 14;
export function split(width, ratio) {
  const space = width - grip;
  if (space < leftMin + rightMin) return null;
  const max = space - rightMin;
  return {
    left: Math.min(max, Math.max(leftMin, Math.round(space * ratio))),
    max,
    space,
  };
}
