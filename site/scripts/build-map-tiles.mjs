// Unpacks the Réalisations map (map/maroc.pmtiles) into one small file per tile: public/maps/tiles/{z}/{x}/{y}.mvt.
// Runs by itself before npm run dev and npm run build (predev, prebuild), and skips the work when the tiles are already
// newer than the archive.
//
// Why: the map library reads a .pmtiles archive with HTTP Range requests (a few KB at a time). Cloudflare's static
// assets ignore Range and send the whole 25 MB file, which the library refuses, so the map stayed empty. Plain tile
// files need no Range support, and Cloudflare caches each one like an image.
//
// The tiles are written uncompressed: Cloudflare compresses them on the way to the browser.
// Morocco, zooms 0 to 11: about 13,000 files. Cloudflare's free plan allows 20,000 files per Worker.
import { PMTiles } from 'pmtiles';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const SOURCE = 'map/maroc.pmtiles';
const OUT = 'public/maps/tiles';
// Outside public/, so it is never served.
const STAMP = 'map/.tiles-built';

if (existsSync(STAMP) && statSync(STAMP).mtimeMs >= statSync(SOURCE).mtimeMs) {
  console.log(`map tiles: up to date (${OUT})`);
  process.exit(0);
}

const buf = readFileSync(SOURCE);
const archive = new PMTiles({
  getKey: () => SOURCE,
  getBytes: async (offset, length) => ({ data: buf.buffer.slice(buf.byteOffset + offset, buf.byteOffset + offset + length) }),
});
const h = await archive.getHeader();

// x and y of the tile holding a point, at zoom z (Web Mercator).
const tileX = (lon, z) => Math.floor(((lon + 180) / 360) * 2 ** z);
const tileY = (lat, z) => {
  const r = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
};

rmSync(OUT, { recursive: true, force: true });
let files = 0, bytes = 0;
for (let z = h.minZoom; z <= h.maxZoom; z++) {
  const [x0, x1] = [tileX(h.minLon, z), tileX(h.maxLon, z)];
  const [y0, y1] = [tileY(h.maxLat, z), tileY(h.minLat, z)];
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) {
      const tile = await archive.getZxy(z, x, y);
      if (!tile) continue;
      const file = `${OUT}/${z}/${x}/${y}.mvt`;
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, new Uint8Array(tile.data));
      files++; bytes += tile.data.byteLength;
    }
  }
}
writeFileSync(STAMP, '');
// The map's source (src/components/RealisationsMap.astro) repeats these zooms and bounds: keep them in step.
console.log(`map tiles: ${files} files, ${(bytes / 1048576).toFixed(1)} MB, zooms ${h.minZoom}–${h.maxZoom}, bounds ${[h.minLon, h.minLat, h.maxLon, h.maxLat].join(', ')}`);
