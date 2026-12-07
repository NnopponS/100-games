// Verify the shared graphics preference and real gameplay feedback. Requires Playwright Chromium.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require(process.env.ARCADE_PLAYWRIGHT || 'playwright');
const root = path.resolve(__dirname, '..');

function serve() {
  const mime = {'.html':'text/html; charset=utf-8', '.js':'application/javascript', '.css':'text/css', '.svg':'image/svg+xml'};
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://test.invalid').pathname;
    const local = path.resolve(root, '.' + (url.endsWith('/') ? url + 'index.html' : url));
    if (!local.startsWith(root + path.sep)) return res.writeHead(404).end();
    res.setHeader('Content-Type', mime[path.extname(local)] || 'application/octet-stream');
    fs.readFile(local, (err, file) => err ? res.writeHead(404).end() : res.end(file));
  });
  return new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(server)));
}

const fxButton = page => page.getByRole('button',{name:'Score popups and visual effects',exact:true});
const popup = page => page.locator('#scoreFeedback');
const readScore = page => page.locator('#score').textContent().then(Number);
async function updateValues(page, id, values) {
  for (const value of values) {
    await page.locator(id).evaluate((el,n)=>{el.textContent = n;},value);
  }
}
async function main() {
  const server = await serve();
  const origin = 'http://127.0.0.1:' + server.address().port + '/';
  let browser;
  try {
    browser = await chromium.launch({args:['--no-sandbox','--disable-dev-shm-usage']});
    const context = await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    const pac = await context.newPage();
    const errors = [];
    pac.on('pageerror', err=>errors.push(err.message));
    await pac.goto(origin+'26-pacman-lite/');
    assert.equal(await fxButton(pac).getAttribute('aria-pressed'),'true');
    assert.equal(await popup(pac).count(),1);
    await pac.locator('#ovBtn').tap();
    await pac.waitForFunction(()=>Number(document.getElementById('score').textContent)>=40);
    await popup(pac).waitFor({state:'visible'});
    assert.match(await popup(pac).innerText(),/^\+\d+( · \d+-hit combo)?$/);
    const first = await popup(pac).boundingBox();
    await pac.waitForFunction(()=>Number(document.getElementById('score').textContent)>=90);
    const second = await popup(pac).boundingBox();
    assert.equal(second.y,first.y, 'feedback does not move across the board between pellet scores');
    assert(second.x>=0 && second.x+second.width<=390 && second.y>=0 && second.y+second.height<=844);
    for(const id of ['#hudBar','.hud #score']) {
      const other = await pac.locator(id).boundingBox();
      assert(Math.min(other.x+other.width,second.x+second.width)<=Math.max(other.x,second.x) ||
             Math.min(other.y+other.height,second.y+second.height)<=Math.max(other.y,second.y), 'popups must leave score and toolbar readable');
    }
    assert.equal(await popup(pac).evaluate(el=>getComputedStyle(el).pointerEvents),'none');
    assert.equal(await popup(pac).getAttribute('aria-hidden'),'true');
    await fxButton(pac).tap();
    assert.equal(await fxButton(pac).getAttribute('aria-pressed'),'false');
    await popup(pac).waitFor({state:'hidden'});
    await pac.keyboard.press('ArrowRight');
    await pac.waitForFunction(()=>Number(document.getElementById('score').textContent)>90);
    assert(await readScore(pac)>90);
    assert.equal(await popup(pac).isVisible(),false);
    assert.equal(await pac.evaluate(()=>localStorage.getItem('aaa_fx')),'0');
    assert.equal(await pac.locator('#score').isVisible(),true);
    assert.equal(await popup(pac).isVisible(),false);

    const next = await context.newPage();
    await next.goto(origin+'60-math-sprint/?mode=practice');
    assert.equal(await fxButton(next).getAttribute('aria-pressed'),'false');
    await next.locator('#ov-btn').tap();
    let {equation,answer} = await next.evaluate(()=>{
      const text = document.getElementById('equation').textContent;
      const m = text.match(/(\d+)\s*([+−])\s*(\d+)/);
      return {equation:text,answer:m ? (m[2]==='+' ? +m[1]+ +m[3] : +m[1]- +m[3]):NaN};
    });
    assert(Number.isFinite(answer),equation);
    await next.getByRole('button',{name:String(answer),exact:true}).tap();
    assert.equal(await readScore(next),10);
    assert.match(await next.locator('#toast').innerText(), /Correct/);
    assert.equal(await popup(next).isVisible(),false,'essential answer feedback is not a score popup');
    await fxButton(next).focus();
    await next.keyboard.press('Space');
    assert.equal(await fxButton(next).getAttribute('aria-pressed'),'true');
    assert.equal(await next.evaluate(()=>document.querySelector('#aaa-arcade-host').shadowRoot.activeElement.id),'btnFx');
    await pac.reload();
    assert.equal(await fxButton(pac).getAttribute('aria-pressed'),'true');

    // Controlled high-rate mutations verify deduplication and dwell independently of ghost AI.
    await pac.clock.install();
    await updateValues(pac,'#score',[10,20,30,40,50,60,70,80,90]);
    await pac.clock.runFor(240);
    assert.equal(await popup(pac).innerText(),'+90 · 9-hit combo');
    const fixed = await popup(pac).boundingBox();
    await updateValues(pac,'#high',[9999]);
    await pac.clock.runFor(1200);
    assert.equal(await popup(pac).innerText(),'+90 · 9-hit combo','best score is never a gain source');
    assert.deepEqual(await popup(pac).boundingBox(),fixed,'one stable popup stays visible');
    await pac.clock.runFor(1200);
    assert.equal(await popup(pac).isVisible(),false);
    await pac.evaluate(()=>AAA.popup(12,13,'Test native bonus'));
    assert.equal(await popup(pac).innerText(),'Test native bonus');
    await fxButton(pac).tap();
    assert.equal(await popup(pac).isVisible(),false);
    await pac.evaluate(()=>AAA.popup(12,13,'Hidden native bonus'));
    assert.equal(await popup(pac).isVisible(),false);
    assert.deepEqual(errors,[]);

    const reduced = await browser.newPage({reducedMotion:'reduce',viewport:{width:320,height:640}});
    await reduced.goto(origin+'26-pacman-lite/');
    assert.equal(await fxButton(reduced).getAttribute('aria-pressed'),'false');
    await fxButton(reduced).click();
    await reduced.evaluate(()=>{
      AAA.burst(50,50,'#ff0',30); AAA.shockwave(50,50); AAA.flash();
      AAA.popup(0,0,'Static bonus');
    });
    assert.equal(await popup(reduced).innerText(),'Static bonus');
    assert.equal(await reduced.locator('#fxCanvas').evaluate(canvas=>canvas.getContext('2d').getImageData(40,40,20,20).data.some(Boolean)),false);
    console.log('Real Pac-Man Lite scoring; single batched popup and dwell; hide, reload, cross-game, keyboard, native feedback, no reduced-motion particles, and Math Sprint feedback protected.');
  } finally {
    await browser?.close();
    server.close();
  }
}
main().catch(err=>{console.error(err);process.exitCode=1;});
