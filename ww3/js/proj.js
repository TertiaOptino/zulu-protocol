/** Web Mercator. Equal scale on both axes. Latitude is clamped so the poles stay drawable. */
export const LAT_MIN = -72;
export const LAT_MAX = 82;
export const MAP_W = 1000;

function mercY(lat) {
  const clamped = Math.max(LAT_MIN, Math.min(LAT_MAX, lat));
  const rad = (clamped * Math.PI) / 180;
  return Math.log(Math.tan(Math.PI / 4 + rad / 2));
}

const Y_TOP = mercY(LAT_MAX);
const Y_BOT = mercY(LAT_MIN);
export const MAP_H = MAP_W * ((Y_TOP - Y_BOT) / (Math.PI * 2));

export function project(lon, lat) {
  const x = ((lon + 180) / 360) * MAP_W;
  const y = ((Y_TOP - mercY(lat)) / (Y_TOP - Y_BOT)) * MAP_H;
  return [x, y];
}

export function unproject(x, y) {
  const lon = (x / MAP_W) * 360 - 180;
  const merc = Y_TOP - (y / MAP_H) * (Y_TOP - Y_BOT);
  const lat = (2 * Math.atan(Math.exp(merc)) - Math.PI / 2) * (180 / Math.PI);
  return [lon, lat];
}
