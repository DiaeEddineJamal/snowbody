// Makes game/: the web build beside this folder, with the menu and pause added. The originals aren't changed.
const fs = require('node:fs');
const path = require('node:path');

const from = path.join(__dirname, '..');
const to = path.join(__dirname, 'game');

const PATCHES = {
  'index.html': [
    // The menu loads first, so that it hears every key before the game does.
    ['</head>', '<link rel="stylesheet" href="menu.css"><script src="menu.js"></script><script src="mirror.js"></script></head>'],
    // Load the patched game.js, not the packed copy of the original.
    ["fetch('game.wasm')", "Promise.reject()"],
  ],
  'game.js': [
    // Hand the menu the mode switch, the camera, the sound and the hints.
    ['a.camera=l,', 'a.camera=l,a.keys=h,__snow.begin(a,n,e,t),'],
    // Hand it the ride, once there is one.
    ['z=!0,V.title.held||=!o', '__snow.arrive(te),z=!0,V.title.held||=!o'],
    // Every step of the game goes through the menu, which may hold it still.
    [
      'xe(ge),oe||(ee.slow||a.pace(Ue,V.state!=="ride",',
      '__snow.tick(F,L,V,()=>xe(ge),()=>A.update(ge,"body",L,Y,V,D,O.cam,q)),oe||(ee.slow||a.pace(Ue,__snow.paused||V.state!=="ride",',
    ],
    // Volume, and a way to choose the sound rather than step through it.
    ['r===2||document.hidden?0:u', 'r===2||document.hidden?0:u*__snow.loudness'],
    ['{ready:x,start:d,hush:y,turn:m,', '{ready:x,start:d,hush:y,turn:m,refresh:f,choose(v){for(;r!==v;)m()},'],
    // The camera view, the figure in it and the small demonstrations come from mirror.js, drawn on every frame.
    ['function Tz(){', 'function Tz(){return __snow.mirror(kz,fc.stand);'],
    ['function vv(n,e,t,o,i,a={}){', 'function vv(n,e,t,o,i,a={}){return __snow.figure(n,e,t,o,i,a);'],
    ['function Wb(n,e){', 'function Wb(n,e){return __snow.tip(n,e);'],
    ['!(E>0)&&(E=.03,b&&', '!(E>0)&&(E=0,b&&'],
    ['ie(),E>0)return;E=.03,', 'ie(),E>0)return;E=0,'],
    ['(b||ee||(d=!d))&&(i.draw(', '(i.draw('],
    ['Sign in to Claude and\nallow the camera first.', 'Allow the camera in\nWindows Settings first.'],
  ],
};

fs.rmSync(to, { recursive: true, force: true });
fs.mkdirSync(to);
for (const name of fs.readdirSync(from)) {
  if (!/\.(html|js|wasm|webp|jpg|woff2)$/.test(name) || name === 'game.wasm') continue;
  const patches = PATCHES[name];
  if (!patches) {
    fs.copyFileSync(path.join(from, name), path.join(to, name));
    continue;
  }
  let text = fs.readFileSync(path.join(from, name), 'utf8');
  for (const [old, now] of patches) {
    const found = text.split(old).length - 1;
    if (found !== 1) throw new Error(`${name}: expected once, found ${found} times: ${old}`);
    text = text.replace(old, () => now);
  }
  fs.writeFileSync(path.join(to, name), text);
}
for (const name of fs.readdirSync(path.join(__dirname, 'menu'))) {
  fs.copyFileSync(path.join(__dirname, 'menu', name), path.join(to, name));
}
console.log(`game/ is ready: ${fs.readdirSync(to).length} files`);
