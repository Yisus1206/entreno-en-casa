// Genera los íconos PNG de la app (una mancuerna simple) sin librerías externas.
// Uso: npm run iconos
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const FONDO = [14, 17, 22];
const ACENTO = [61, 220, 151];

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(tipo, datos) {
  const len = Buffer.alloc(4); len.writeUInt32BE(datos.length);
  const td = Buffer.concat([Buffer.from(tipo), datos]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function png(tam) {
  const s = tam / 512;
  // Rectángulos en coordenadas de 512 px: barra y discos de una mancuerna.
  const rects = [
    [96, 236, 416, 276],   // barra
    [128, 156, 176, 356],  // disco izq grande
    [84, 196, 128, 316],   // disco izq chico
    [336, 156, 384, 356],  // disco der grande
    [384, 196, 428, 316]   // disco der chico
  ].map(r => r.map(v => v * s));
  const fila = tam * 3 + 1;
  const raw = Buffer.alloc(fila * tam);
  for (let y = 0; y < tam; y++) {
    raw[y * fila] = 0;
    for (let x = 0; x < tam; x++) {
      const dentro = rects.some(([x0, y0, x1, y1]) => x >= x0 && x < x1 && y >= y0 && y < y1);
      const c = dentro ? ACENTO : FONDO;
      raw.set(c, y * fila + 1 + x * 3);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(tam, 0); ihdr.writeUInt32BE(tam, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

mkdirSync('public', { recursive: true });
writeFileSync('public/icono-192.png', png(192));
writeFileSync('public/icono-512.png', png(512));
console.log('Íconos generados en public/');
