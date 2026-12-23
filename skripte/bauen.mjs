// Stellt dist/ zusammen: nur die Dateien, die das Spiel im Browser braucht. Der Worker gehört nicht dazu.
import { cp, mkdir, rm } from 'node:fs/promises';
const wurzel = new URL('../', import.meta.url), ziel = new URL('dist/', wurzel);
await rm(ziel, { recursive: true, force: true }); await mkdir(ziel);
for (const n of ['index.html', 'kettenstahl.webmanifest', 'symbol.svg', 'css', 'lib', 'schriften', 'src']) await cp(new URL(n, wurzel), new URL(n, ziel), { recursive: true });
console.log('dist/ ist fertig.');
