// Requires Playwright Chromium. Set ARCADE_ORIGIN to exercise a deployed copy instead.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require(process.env.ARCADE_PLAYWRIGHT || 'playwright');
const root = path.resolve(__dirname, '..');
async function main() {
  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url,'http://localhost').pathname;
    const local = path.resolve(root, '.' + (pathname.endsWith('/') ? pathname + 'index.html' : pathname));
    if (!local.startsWith(root + path.sep)) return res.writeHead(404).end();
    const mime = {'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};
    res.setHeader('Content-Type', mime[path.extname(local)] || 'application/octet-stream');
    fs.readFile(local, (err, data) => err ? res.writeHead(404).end() : res.end(data));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = process.env.ARCADE_ORIGIN || 'http://127.0.0.1:' + server.address().port + '/';
  let browser;
  try {
    browser = await chromium.launch({args:['--no-sandbox','--disable-dev-shm-usage']});
    const slugs = fs.readdirSync(root,{withFileTypes:true}).filter(e => e.isDirectory() && /^\d{2,3}-/.test(e.name)).map(e=>e.name);
    assert.equal(slugs.length,100);
    let next = 0;
    await Promise.all(Array.from({length:5},async()=> {
      const p = await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
      while(next < slugs.length) {
        const slug = slugs[next++];
        try {
          assert.equal((await p.goto(new URL(slug+'/?mode=practice',url).href)).status(),200);
          if (!slug.startsWith('60-')) {
            await p.getByRole('button',{name:'Start practice',exact:true}).waitFor({timeout:7000});
            assert.match(await p.locator('.mission-rules').textContent(),/own timer and rules/);
            await p.getByRole('button',{name:'Start practice',exact:true}).click();
            assert.equal(await p.locator('.mission-panel').evaluate(el=>el.open),false);
          } else await p.getByRole('button',{name:'Start drill',exact:true}).waitFor();
          const state = await p.locator('#arcadeMissionButton').getAttribute('data-state');
          assert.equal(state,'idle');
        } catch (err) { throw new Error(slug + ': ' + err.message); }
      }
      await p.close();
    }));
    const p = await browser.newPage({hasTouch:true,viewport:{width:320,height:640},reducedMotion:'reduce'});
    await p.clock.install();
    await p.goto(new URL('#play=60-math-sprint',url).href);
    await p.locator('#practiceModeBtn').tap();
    assert.match(p.url(), /mode=practice/);
    const frame = p.frameLocator('#playerFrame');
    await frame.locator('#practice-skill').selectOption('2');
    await frame.getByRole('button',{name:'Start drill',exact:true}).tap();
    assert.equal(await frame.locator('#seconds').textContent(),'1');
    await p.clock.runFor(65000);
    assert.equal(await frame.locator('#seconds').textContent(),'1');
    assert.equal(await frame.locator('#level').textContent(),'3');
    const wide = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    assert.equal(wide,false);
    for(let count=0;count<10;count++){
      await frame.locator('.ans').first().tap();
      await p.clock.runFor(950);
    }
    await frame.getByRole('button',{name:'Another drill',exact:true}).waitFor();
    assert.match(await frame.locator('#ov-body').textContent(),/of 10 problems/);
    assert.equal(await p.evaluate(()=>localStorage.getItem('mathSprintBest')),null);
    await frame.getByRole('button',{name:'Another drill',exact:true}).tap();
    assert.equal(await frame.locator('#seconds').textContent(),'1');
    await p.locator('#classicModeBtn').tap();
    await p.frameLocator('#playerFrame').getByRole('button',{name:'Start',exact:true}).waitFor();
    assert.doesNotMatch(p.url(),/mode=practice/);
    console.log('100/100 Practice entry routes. Math Sprint 10-question untimed drill, skill, replay, record isolation and return to Classic.');
  } finally {await browser?.close();server.close();}
}
main().catch(err=>{console.error(err);process.exitCode=1;});
