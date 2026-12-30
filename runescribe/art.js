'use strict';
// Pictures of the game: they live in img/ and are made by tools/art. Icons, hearts, stars and the boss portraits are used from HTML and CSS only.
const IMG = {};
function load(n, tries = 0) { // a dropped connection must not leave the mage invisible: try again a few times
  const im = IMG[n] = IMG[n] ?? new Image(); im.onerror = () => { if (tries < 5) setTimeout(load, 300 * 2 ** tries, n, tries + 1); }; im.src = `img/${n}.webp`;
}
// the picture of the menu comes first and alone, then what the first lesson needs, then the rest: on a slow line the player sees the game at once
const FIRST = ['wall', 'wood', 'key', 'keyon', 'palm', 'finger0', 'finger1', 'finger2', 'finger3', 'finger4', 'rig_mage', 'slime', 'tag_word', 'tag_lit', 'propsL', 'propsR', 'fx_star', 'fx_spark'];
for (const p of ['staff', 'cape']) if (worn(p)) FIRST.push(worn(p).id); // what the mage has on
const REST = ['tag_ice', 'tag_pair', 'tag_boss', 'tag_ghost', 'ghost', 'field1', 'field2',
  'fx_fire', 'fx_ice', 'fx_meteor', 'fx_boom', 'fx_frost', 'fx_circle', 'fx_phoenix', 'fx_shock', 'fx_vortex', 'fx_bloom', 'fx_crystal', 'fx_pillar', 'fx_dome', 'fx_crack', 'fx_nova', 'fx_flake', ...['goblin', 'skeleton', 'imp', 'boss0', 'boss1', 'boss2'].map(n => 'rig_' + n), ...['goblin', 'skeleton', 'golem', 'imp', 'boss0', 'boss1'].map(n => 'body_' + n)];
for (const n of [...FIRST, 'field0', ...REST, ...PRIZES.map(p => p.id)]) IMG[n] = new Image(); // the prizes are loaded only when they are worn or looked at
const want = n => { if (!IMG[n].src) load(n); };
let left = FIRST.length + 1; const loadRest = () => REST.forEach(want), loadFirst = () => [...FIRST, 'field0'].forEach(n => { if (!IMG[n].src) { IMG[n].onload = () => { if (!--left) loadRest(); }; load(n); } });
if (newcomer()) { IMG.title = new Image(); REST.unshift('title'); loadFirst(); } // a new player starts in the fight, the menu comes later
else { load('title'); IMG.title.onload = loadFirst; setTimeout(loadFirst, 1500); } setTimeout(loadRest, 12000);
const ready = im => im.width > 0 && im.complete !== false; // a picture that is not loaded yet is simply not drawn
// the menu picture, and landscapes: height of the horizon as a share of the picture, lights that flicker: x, y, radius in picture pixels, colour
const TITLE = { crystal: [1030, 85], lights: [[1030, 85, 190, '#ffb347'], [1492, 392, 90, '#ffb347'], [948, 468, 70, '#ffd27a'], [78, 540, 150, '#ff9a4a']] };
const FIELD = [
  { hor: .318, lights: [[112, 382, 105, '#ffb347'], [251, 318, 55, '#ffb347'], [1421, 486, 115, '#ffb347'], [1295, 342, 55, '#ffb347'], [1138, 205, 70, '#ffd27a'], [274, 207, 120, '#ffb55c']] },
  { hor: .335, lights: [[119, 385, 150, '#ff8a3c'], [277, 335, 75, '#ff8a3c'], [1393, 480, 170, '#ff8a3c'], [1302, 338, 75, '#ff8a3c']] },
  { hor: .298, lights: [[1180, 130, 230, '#3fe0d0'], [120, 110, 150, '#ff9d3c'], [150, 215, 80, '#ff9d3c'], [1490, 170, 110, '#ff9d3c'], [45, 590, 110, '#3fe0d0'], [1460, 800, 130, '#3fe0d0'], [410, 215, 150, '#ff7a2c'], [1430, 890, 80, '#ffb347']] },
];

// the left hand as a puppet, little finger first: where each finger leaves the glove and where its pad is, in pixels of tools/art/src/hand.png (same numbers as in cut.py)
const RIG = [[210, 632, 102, 358], [330, 568, 268, 178], [459, 540, 465, 95], [598, 556, 672, 185], [762, 731, 915, 553]], PALM_AT = [100, 480];
const pictureUrl = n => `img/${n}.webp`;
