'use strict';
/* PORTABLE: npm install --no-save playwright; npx playwright install chromium; node tests/stage-press-browser.cjs */
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const {chromium} = require(process.env.ARCADE_PLAYWRIGHT || 'playwright');
const root = path.resolve(__dirname,'..');
const games = fs.readdirSync(root,{withFileTypes:true}).filter(d=>d.isDirectory() && /^\d{2,3}-/.test(d.name)).map(d=>d.name);
assert.equal(games.length,100);

function serve() {
  const server = http.createServer((req,res)=>{
    const route = new URL(req.url,'http://localhost').pathname;
    const file = path.resolve(root,'.'+route+(route.endsWith('/')?'index.html':''));
    if (!file.startsWith(root+path.sep)) return res.writeHead(403).end();
    const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.svg':'image/svg+xml'};
    if(types[path.extname(file)]) res.setHeader('Content-Type',types[path.extname(file)]);
    fs.createReadStream(file).on('error',()=>res.writeHead(404).end()).pipe(res);
  });
  return new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(server)));
}
const scenes = new Set([2,7,9,33,37,44,60,64,68,73,79,97]);
const screens = process.env.ARCADE_PRESS_SHOTS;
const only = process.env.ARCADE_FILTER?.split(',').map(Number);
const selected = only ? games.filter(slug=>only.includes(parseInt(slug))) : games;
const styleSnapshots = [];
const sizes=[{width:320,height:690},{width:1024,height:760},{width:740,height:380}];
(async()=>{
  const server=await serve();
  const site='http://127.0.0.1:'+server.address().port+'/';
  let browser;
  try{
    browser=await chromium.launch({args:['--no-sandbox','--disable-dev-shm-usage']});
    if(screens) fs.mkdirSync(screens,{recursive:true});
    for(const viewport of sizes){
      const touch=viewport.width!==1024;
      const context=await browser.newContext({viewport,isMobile:touch,hasTouch:touch,reducedMotion:'reduce'});
      const slugs=viewport.width===320?selected:selected.filter(s=>scenes.has(parseInt(s)));
      let next=0;
      const issues=[];
      await Promise.all(Array.from({length:4},async()=>{
        const page=await context.newPage();
        for(let i;(i=next++)<slugs.length;){
          const slug=slugs[i], id=parseInt(slug), errors=[];
          const onError=e=>errors.push(e.message);
          page.on('pageerror',onError);
          try{
            const nav=await page.goto(site+slug+'/',{waitUntil:'load',timeout:15000});
            assert.equal(nav.status(),200);
            if(id===60)await page.locator('#ov-title').waitFor({state:'visible'});
            else {
              await page.waitForFunction(()=>getComputedStyle(document.body).backgroundImage.includes('data:image/svg+xml'),null,{timeout:4000});
              const style=await page.evaluate(async()=>{
                const body=getComputedStyle(document.body);
                const root=getComputedStyle(document.documentElement);
                const art=root.getPropertyValue('--press-art');
                const graphicUri=art.slice(art.indexOf('"')+1,art.lastIndexOf('"'));
                const image=new Image();
                image.src=graphicUri;
                await image.decode();
                return {art:graphicUri, pattern:root.getPropertyValue('--press-pattern'), ink:root.getPropertyValue('--press-ink'),
                  paper:body.backgroundColor,w:image.naturalWidth,overflow:document.documentElement.scrollWidth-innerWidth};
              });
              assert.equal(style.w,260);
              assert(style.pattern.length>8);
              assert.match(style.ink,/^#[\da-f]{6}$/);
              assert(style.overflow<=2,'horizontal scroll: '+style.overflow);
              if(viewport.width===320)styleSnapshots.push(style);
            }
            if (id===33 && viewport.width===320) {
              const contrast=await page.locator('.cell.given .v').first().evaluate(v=>{
                const read=color=>[...color.matchAll(/\d+/g)].slice(0,3).map(m=>Number(m[0])/255)
                   .map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4)
                   .reduce((s,n,i)=>s+n*[.2126,.7152,.0722][i],0);
                return (read(getComputedStyle(document.getElementById('board')).backgroundColor)+.05)/
                  (read(getComputedStyle(v).color)+.05);
              });
              assert(contrast>=4.5,'Sudoku clue contrast: '+contrast.toFixed(2));
              const key=await page.locator('#pad button').first().boundingBox();
              assert(key.y+key.height<=viewport.height,'Sudoku pad pushed out of view');
            }
            if (id===68 && viewport.width===320) {
              const canvas=page.locator('#canvas');
              const box=await canvas.boundingBox();
              assert(box.width>=230&&box.y+box.height<=viewport.height,'Pixel Painter canvas outside viewport');
              await canvas.tap({position:{x:Math.floor(box.width/2),y:Math.floor(box.height/2)}});
              const changed=await page.evaluate(()=>window.__arcadeMissionSource.read());
              assert(changed>=1,'Pixel Painter touch did not paint a cell');
            }
            assert.deepEqual(errors,[]);
            if(screens&&scenes.has(id))await page.screenshot({path:path.join(screens,slug+'-'+viewport.width+'.png'),animations:'disabled'});
          }catch(error){issues.push(slug+': '+error.message);}
          finally{page.off('pageerror',onError);}
        }
        await page.close();
      }));
      console.log(`${viewport.width}×${viewport.height}: ${slugs.length-issues.length}/${slugs.length} game routes verified`);
      if(issues.length)throw Error(issues.join('\n'));
      await context.close();
    }
    assert.equal(new Set(styleSnapshots.map(s=>s.art)).size,styleSnapshots.length);
    if(!only)assert.equal(new Set(styleSnapshots.map(s=>s.pattern.replace(/#[0-9a-f]{6}/gi,"INK"))).size,6);
    console.log(`${styleSnapshots.length} distinct illustrations decoded; Math Sprint keeps its bespoke layout.`);
  }finally{ if(browser)await browser.close(); await new Promise(resolve=>server.close(resolve)); }
})().catch(e=>{console.error(e);process.exitCode=1;});
