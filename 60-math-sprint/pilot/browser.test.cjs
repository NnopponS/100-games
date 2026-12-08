const {test}=require('node:test');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core');
const rules=require('./rules.js');
const seed='CASTRO-CLASSIC-01';
const dir=process.env.SCREENSHOTS;
const demo=pathToFileURL(path.join(__dirname,'index.html')).href+'?seed='+seed;
test('desktop and touch: start, shared questions, timing, scoring, results, rematch',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox']});
 try {
  for(const mobile of [false,true]){
   const page=await browser.newPage(mobile?{viewport:{width:390,height:844},hasTouch:true,isMobile:true}:{viewport:{width:1366,height:900}});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('requestfailed',r=>errors.push(r.url()));
   await page.clock.install({time:new Date('2026-12-08T00:00:00Z')});await page.goto(demo);
   if(dir) await page.screenshot({path:path.join(dir,mobile?'mobile-opening.png':'desktop-opening.png')});
   await page.locator('#start').click();await page.clock.runFor(3100);
   const cards=page.locator('.lane'),first=cards.nth(0),second=cards.nth(1);
   assert.equal(await first.locator('.equation').textContent(),'9 − 3 = ?');
   assert.equal(await first.locator('.equation').textContent(),await second.locator('.equation').textContent());
   assert.deepEqual(await first.locator('.ans span').allTextContents(),await second.locator('.ans span').allTextContents());
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   assert.ok(await second.locator('.ans').last().evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));
   if(dir) await page.screenshot({path:path.join(dir,mobile?'mobile-race.png':'desktop-race.png')});
   if(mobile) await first.locator('.ans').nth(2).tap(); else await page.keyboard.press('e');
   assert.equal(await first.locator('.score').textContent(),'10');
   if(mobile) await second.locator('.ans').first().tap(); else await page.keyboard.press('u');
   assert.match(await second.locator('.feedback').textContent(),/−2s/);
   assert.equal(await second.locator('.seat-clock span').textContent(),'58');
   await page.clock.runFor(500);
   assert.equal(await first.locator('.equation').textContent(),await second.locator('.equation').textContent());
   const q=rules.makeDeck(seed)[1];const ix=q.choices.indexOf(q.answer);
   await first.locator('.ans').nth(ix).click();
   assert.equal(await first.locator('.score').textContent(),'22');
   await page.clock.runFor(58100);
   assert.equal(await second.locator('.equation').textContent(),'Finished');
   assert.equal(await page.locator('#result').isVisible(),false);
   await page.clock.runFor(2500);
   assert.equal(await page.locator('#winner').textContent(),'Player 1 wins');
   assert.match(await page.locator('#totals').textContent(),/^22 – 0 points/);
   assert.equal(await page.evaluate(()=>document.activeElement.id),'winner');
   if(dir) await page.screenshot({path:path.join(dir,mobile?'mobile-result.png':'desktop-result.png')});
   await page.locator('#rematch').click();await page.clock.runFor(3100);
   assert.equal(await first.locator('.score').textContent(),'0');
   assert.equal(await page.locator('#seed').textContent(),'Heat 2');
   assert.deepEqual(errors,[]);await page.close();
  }
 }finally{await browser.close();}
});
test('native Classic starts and reports correct 10 + 12 after two right choices',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:1366,height:900}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL(path.join(__dirname,'..','index.html')).href);
  await page.locator('#ov-btn').click();
  for(const expected of [10,22]){
   const [a,op,b]= (await page.locator('#equation').textContent()).trim().split(/\s+/);
   const answer = op==='+'?Number(a)+Number(b):Number(a)-Number(b);
   const button=page.locator('#answers [data-val="'+answer+'"]');
   await button.click();assert.equal(await page.locator('#score').textContent(),String(expected));await page.waitForTimeout(240);
  }
  assert.deepEqual(errors,[]);await page.close();
 }finally{await browser.close();}
});
