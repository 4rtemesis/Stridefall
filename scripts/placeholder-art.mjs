// Generate the temporary, independently replaceable PNGs used by the equipment menu.
import { mkdirSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';
const root = new URL('../assets/armory/', import.meta.url);
mkdirSync(root, { recursive: true });
function int(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([int(data.length), body, int(crc32(body))]);
}
function sprite(name, pattern, colors, scale = 10) {
  const rows = pattern.trim().split(/\s+/);
  const size = Math.max(rows.length, ...rows.map((row) => row.length));
  const width = size * scale;
  const pixels = Buffer.alloc(width * (width * 4 + 1));
  rows.forEach((row, y) =>
    [...row].forEach((key, x) => {
      if (!colors[key]) return;
      const value = parseInt(colors[key] + 'ff', 16);
      for (let j = 0; j < scale; j++)
        for (let i = 0; i < scale; i++)
          pixels.writeUInt32BE(
            value,
            1 +
              ((y + Math.floor((size - rows.length) / 2)) * scale + j) * (width * 4 + 1) +
              (x * scale + i) * 4,
          );
    }),
  );
  writeFileSync(
    new URL(name + '.png', root),
    Buffer.concat([
      Buffer.from('89504e470d0a1a0a', 'hex'),
      chunk('IHDR', Buffer.concat([int(width), int(width), Buffer.from([8, 6, 0, 0, 0])])),
      chunk('IDAT', deflateSync(pixels)),
      chunk('IEND', Buffer.alloc(0)),
    ]),
  );
}
const steel = {
  k: '10111c',
  s: '39405b',
  m: '747f98',
  l: 'b9cee0',
  w: 'fff5db',
  o: '9d612c',
  g: 'f8ba57',
  r: 'de504e',
  b: '6b3630',
  c: '53f7eb',
};
const icons = {
  helmet: `
......oggo......
.....ogrrgo.....
....ogrbro......
...kllggmmsk....
..klwlggmmssk...
..kllmggmmssk...
.kggggwwgggggk..
.koollggllmook..
..klkkggkkksk...
..klccggccksk...
..klmkggkmsmk...
..klmsggssmsk...
..kmlmkksmsmk...
...kmlkkmssk....
....kogggok.....
`,
  chestguard: `
....gg....gg....
..glwwgkkglmgo..
.glwlmmggmmmsso.
glmmssoggosmmsso
oggggolwwloggggo
.kssglwllmmgssk.
..kmlmlggmlmsk..
...kmggccggsk...
...klsgrrgmsk...
...kmlmggmssk...
...komllllmok...
...kbggrrggbk...
..kmlmgoogmsmk..
..gmmsskkssmmg..
...ook....koo...
`,
  legguards: `
..gggggwwggggg..
..obbbgrrgbbbo..
..gllmgogmlmmg..
..klwmmkkmmssk..
..kllmmkkmmssk..
.kglmmskksmmsgk.
.kmgggskksgggsk.
.klwlmgkkglmmsk.
.klwlgk..kmlmsk.
.kmlmgk..kgmmsk.
..gggok..kogggo.
..kbbbk..kbbbk..
..kmmmk..kmmmk..
..ksssk..ksssk..
`,
  boots: `
........ggggggg.
..ggggggolwmmso.
..olwmskolwmmso.
..olwmskklmmmsk.
..klmmmkogggggo.
..oggggokbbbbbk.
..kbbbkklmmmssk.
..klmmklwlmmmsk.
.klwmmkgggggggo.
.klmmksbbbbbbbk.
klwmmskkkkkkkkk.
klmlmsssk.......
ogggggggo.......
kbbbbbbbk.......
.kkkkkkk........
`,
  ring: `
......gggg......
.....gwcccg.....
....gwlccmsg....
...gwlccmmsg....
..gwglmmssggo...
.gwggggggggogo..
.ggo.oooo..ogo..
.ggo.......ogo..
.ogo.......ogo..
.ogo.......ggo..
..ggo.....ggo...
..owgg...ggo....
...oggwwwgo.....
.....oooo.......
`,
};
for (const [id, pattern] of Object.entries(icons)) sprite(id, pattern, steel);
// Different stones and metals keep unique rings distinguishable at inventory scale.
const stones = {
  hunter: ['ff8d46','be451d','743017','d3dfef','677896'],
  gleaner: ['fffcd6','f5bd52','b75f20','ffd462','995d25'],
  fortune: ['a5ff76','54ae36','29723b','ffcd54','96501f'],
  dawn: ['fff78d','f39048','bf5445','fcb09c','a85955'],
  hemorrhage: ['ff4346','ba1843','5b1334','b5b8cf','675575'],
  caller: ['9effd3','3bc6a6','166364','f4bb71','99652c'],
  well: ['6aaaff','385ad2','222975','bcdbff','4d7092'],
  comet: ['c3ffff','71daff','428bdb','ffd266','c37035'],
  archon: ['f5a6ff','ab56f2','6733a8','ffe298','9b6640'],
};
for (const [id,[c,m,s,g,o]] of Object.entries(stones)) {
  sprite('ring-'+id,icons.ring,{...steel,c,m,s,g,o});
}
const head = `
..........gg..........
........ggoogg........
.......ghhHHhhg.......
......ghHHhhhhhg......
.....ghHHhhhhdhdg.....
....ghHHhddhhhdhdg....
....gHhhdffdhhhddg....
...ghHhdffFfdhddhdg...
...ghhdfFFFffdhdddg...
...ghdfbbbbffbbdhdg...
...ghdfkckfffkckddg...
...ghdfbbffFfbbfdhg...
....ghdfbfFFffbdhg....
....gdhdfboobfdhdg....
...ghdhhdbffbdhhdhg...
..gggddhhddddhhdgggg..
.glllgddhhhhhddgllmlg.
glwlmmggddhddgglwlmmsg
glmmsssgggcgggsmmlmssg
ogggggkbbgcgbbkggggggo
ksssskkbboogbbkksssssk
`;
for (const [id, h, H, d, f, F, b, c] of [
  ['ember', '8f342d', 'd6613c', '461d29', 'da8a59', 'ffd294', '763932', 'ffca61'],
  ['frost', '31517c', '70adc5', '1c2949', 'bb7152', 'f8ac7c', '632e2b', '6effff'],
  ['thorn', '336353', '7cac74', '192e35', '975742', 'd78461', '52252c', 'a3fa84'],
  ['dusk', '674485', 'ad74bf', '332442', 'e4a889', 'ffdbad', '804b4b', 'ed8bff'],
])
  sprite(id, head, { ...steel, h, H, d, f, F, b, c });
const marks = {
  damage: '.......xx ......xxx .....xxx. ....xxx.. x..xxx... .xxxx.... ..xx..... .x..x.... x........',
  critical: '...xxx... ..x.x.x.. .x..x..x. x...x...x xxx...xxx x...x...x .x..x..x. ..x.x.x.. ...xxx...',
  haste: '.....xxx. ....xxx.. ...xxx... ..xxx.... .xxxxxxx. ....xxx.. ...xxx... ..xx..... .x.......',
  familiarDamage: '..xx.xx.. x.xx.xx.x x.......x ..xxxxx.. .xxxxxxx. xxxxxxxxx xxx...xxx',
  abilityPower: '....x.... ....xx... ...xxx.x. ..xxxx.xx .xxxxxxxx .xxx.xxxx .xx...xxx ..x.x.xx. ...xxx...',
  autoRage: '....x.... ....x..x. ...xxx... ..xxxxx.. xxxxxxxxx ..xxxxx.. ...xxx... .x..x.... ....x....',
};
for (const [id, pattern] of Object.entries(marks)) sprite(id, pattern, { x: 'ffffff' }, 6);
