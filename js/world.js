/* the world coastline (data/world.bin) as rings of [lon, lat] */
export async function loadWorld(url) {
  const buf = await (await fetch(url)).arrayBuffer(), dv = new DataView(buf);
  const n = dv.getUint32(4, true); let off = 8; const rings = [];
  for (let r = 0; r < n; r++) {
    const m = dv.getUint32(off, true); off += 4; const pts = [];
    for (let k = 0; k < m; k++) { pts.push([dv.getInt16(off, true) / 150, dv.getInt16(off + 2, true) / 150]); off += 4; }
    rings.push(pts);
  }
  return rings;
}
