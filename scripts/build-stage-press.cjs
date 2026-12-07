// Rebuild the Daylight arcade theme with the game's existing original cover art.
// Run: node scripts/build-stage-press.cjs (use --check in CI).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname,'..');
const assets = path.join(root,'assets');
const sandbox = {window:{}};
vm.createContext(sandbox);
for (const file of ['games.js','art.js']) {
  vm.runInContext(fs.readFileSync(path.join(assets,file),'utf8'),sandbox,{filename:file});
}
const {GAMES_DATA, makeGameCover} = sandbox.window;
if (GAMES_DATA.length !== 100 || new Set(GAMES_DATA.map(g=>g.id)).size !== 100) {
  throw Error('Expected the complete 100 Games catalog');
}
const groups = {
  arcade:['repeating-linear-gradient(0deg,transparent 0 31px,var(--press-faint) 31px 32px)','auto'],
  action:['radial-gradient(circle at 12px 12px,transparent 0 7px,var(--press-faint) 7px 8px,transparent 8px)','37px 37px'],
  board:['radial-gradient(circle at 2px 2px,var(--press-faint) 0 1px,transparent 1.6px)','10px 10px'],
  brain:['repeating-linear-gradient(0deg,transparent 0 22px,var(--press-faint) 22px 23px)','auto'],
  creative:['radial-gradient(circle at 3px 3px,var(--press-faint) 0 1px,transparent 2px)','23px 23px'],
  sports:['repeating-linear-gradient(-26deg,transparent 0 33px,var(--press-faint) 33px 34px,transparent 34px 40px)','auto'],
};
const rgb = hex => [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const hex = rgb => '#'+rgb.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
const blend = (a,b,amt) => hex(rgb(a).map((v,i)=>v*(1-amt)+rgb(b)[i]*amt));
const luma = (r,g,b) => (.2126*r+.7152*g+.0722*b)/255;
const paperBase = '#fbf6e8';
const type = '#171b27';
const separator = /<circle cx="220" cy="24" r="64"[^>]*\/>/;
const palette = (color) => ({
  paper:blend(paperBase,color,.055),
  ink:blend(type,color,.13),
  signal:blend('#ffd878',color,.34),
  emph:blend(type,color,.60),
  wash:blend(paperBase,color,.30),
  faint:blend(paperBase,color,.13),
});
// SVG stamps are home-grown cover drawings, not screenshots or externally loaded assets.
// Re-ink each fill/stroke with a dot-print style range; preserve shapes and contrast.
function pressArt(cover,color,stamp=false) {
  const pieces = cover.split(separator);
  if (pieces.length !== 2) throw Error('Cover art template changed');
  const illustration = pieces[1].split('</svg>')[0].trim().replace(/\s+/g,' ');
  if (!illustration) throw Error('Missing illustration');
  const paint = (light) => blend(color,paperBase, stamp ? .07 + light*.66 : .51 + light*.34);
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 160" width="260" height="160">'
    + illustration.replace(/(fill|stroke)="(#[\da-fA-F]{3,6}|rgba?\([^)]*\))"/g,(whole,prop,value)=>{
      if (value[0]==='#') {
        const color = value.length===4?'#'+value.slice(1).split('').map(v=>v+v).join(''):value;
        return prop+'="'+paint(luma(...rgb(color)))+'"';
      }
      const values = value.match(/[\d.]+/g)?.map(Number)??[];
      if (values.length<3) return whole;
      const a = values[3]??1;
      return prop+'="'+paint(luma(...values))+'" '+prop+'-opacity="'+a+'"';
    })+'</svg>';
}
const data = [];
const patterns = new Map();
for(const game of GAMES_DATA) {
  const key = String(game.id).padStart(2,'0');
  if(!groups[game.cat]) throw Error('Unsupported cabinet class: '+game.cat);
  // Math Sprint's dedicated artwork and gameplay already set the design baseline.
  if (game.id===60) continue;
  const graphic = decodeURIComponent(makeGameCover(game).split(',').slice(1).join(','));
  const color = graphic.match(/stop offset="0%" stop-color="(#[\da-f]{6})"/i)?.[1];
  if (!color) throw Error('Could not identify the cover palette: '+game.id);
  const p = palette(color);
  const art = pressArt(graphic,p.emph);
  const uri = value => 'url("data:image/svg+xml;charset=utf-8,'+encodeURIComponent(value).replace(/'/g,'%27')+'")';
  const stamp = [2,7,20,97].includes(game.id) ? '--press-stamp:'+uri(pressArt(graphic,p.emph,true))+';' : '';
  const selector = `:root[data-arcade-stage="${key}"]`;
  if (!patterns.has(game.cat)) patterns.set(game.cat,[]);
  patterns.get(game.cat).push(selector);
  data.push(`${selector}{--press-paper:${p.paper};--press-ink:${p.ink};--press-signal:${p.signal};--press-emph:${p.emph};--press-wash:${p.wash};--press-faint:${p.faint};--press-art:${uri(art)};${stamp}}`);
}
for (const [group, selectors] of patterns) {
  const [pattern,size] = groups[group];
  data.push(selectors.join(',')+'{--press-pattern:'+pattern+';--press-repeat:'+size+';}');
}
const source = fs.readFileSync(path.join(root,'scripts','stage-press.css'),'utf8');
const result = '/* Generated from existing cover art by scripts/build-stage-press.cjs. */\n'+data.join('\n')+'\n'+source;
const target = path.join(assets,'stage-press.css');
if (process.argv.includes('--check')) {
  if (fs.readFileSync(target,'utf8') !== result) { console.error('Stage Press CSS is out of date'); process.exit(1); }
} else fs.writeFileSync(target,result);
