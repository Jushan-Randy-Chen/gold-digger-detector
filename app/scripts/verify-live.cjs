// node scripts/verify-live.cjs demo | talk <video> | radar <video> | photo <image>
// Output goes to ../verify, or VERIFY_OUT. See browser.cjs for the browser settings.
const path = require('node:path');
const fs = require('node:fs/promises');
const assert = require('node:assert/strict');
const {withApp} = require('./browser.cjs');

const mode = process.argv[2] || 'demo';
const out = path.resolve(process.env.VERIFY_OUT || path.join(__dirname,'../../verify'));
const shot = (page,name) => page.screenshot({path:path.join(out,name+'.png')});
const tracked = () => /^[1-9]\d* (person|people) tracked$/.test(document.querySelector('#scan strong').textContent);

async function record(page,panel,name,seconds) {
  await page.click(panel+' .sf-rec');
  await page.waitForSelector('body.recording');
  await page.waitForTimeout(seconds*1000);
  const download = page.waitForEvent('download');
  await page.click(panel+' .sf-rec');
  const clip = await download, type = path.extname(clip.suggestedFilename());
  assert.match(type,/^\.(mp4|webm)$/);
  const file = path.join(out,name+type);
  await clip.saveAs(file);
  assert.ok((await fs.stat(file)).size > 50000,'The clip is nearly empty');
  console.log('Saved',file);
}

async function checkDemo(browser,url) {
  const page = await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
  const problems = [];
  page.on('pageerror',e => problems.push(e.message));
  page.on('request',r => { if (!r.url().startsWith(url) && !/^(data|blob):/.test(r.url())) problems.push('Remote request: '+r.url()); });
  await page.goto(url);
  await page.waitForFunction(tracked);
  await shot(page,'demo_radar');

  await page.click('#talkMode');
  await page.waitForFunction(() => document.querySelector('#talk').dataset.tracking === 'demo');
  const before = await page.textContent('#talk strong');
  await page.waitForFunction(text => document.querySelector('#talk strong').textContent !== text,before);
  await record(page,'#talk','demo_talk',4);
  await shot(page,'demo_talk');

  await page.click('#bioMode');
  await page.fill('#mock-bio','Our vesting cliff is a private jet 💎');
  assert.equal(await page.textContent('#selfie strong'),'69 / 100');
  await page.click('#selfie .share');
  await page.waitForFunction(() => document.querySelector('.share-dialog img')?.naturalWidth === 1600);
  const post = new URL(await page.getAttribute('.share-post','href'));
  const {hash} = new URL(post.searchParams.get('url'));
  assert.match(hash,/^#bio=/);
  await shot(page,'demo_share');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.share-dialog',{state:'detached'});

  const linked = await browser.newPage({viewport:{width:390,height:844}});
  linked.on('pageerror',e => problems.push(e.message));
  await linked.goto(url+hash);
  assert.equal(await linked.inputValue('#mock-bio'),'Our vesting cliff is a private jet 💎');
  for (const button of ['#bioMode','#scanMode','#talkMode']) {
    await linked.click(button);
    assert.ok(await linked.evaluate(() => document.documentElement.scrollWidth <= innerWidth),button+' overflows at 390 px');
  }
  await shot(linked,'demo_mobile');
  const talk = await browser.newPage({viewport:{width:1080,height:790}});
  await talk.goto(url+'#talk');
  await talk.waitForTimeout(500);
  const top = await talk.evaluate(() => scrollY);
  assert.deepEqual(problems,[]);
  assert.equal(top,0,'#talk scrolls the parody badge out of view');
}

async function checkPhoto(browser,url) {
  assert.ok(process.argv[3],'Pass a photo');
  const page = await browser.newPage({viewport:{width:1440,height:900}});
  page.on('pageerror',e => { console.error(e.message); process.exitCode = 1; });
  await page.goto(url);
  await page.click('#bioMode');
  const before = await page.textContent('#selfie strong');
  await page.setInputFiles('#selfie input[type=file]',path.resolve(process.argv[3]));
  await page.waitForFunction(() => document.querySelector('#selfie .source').textContent === 'Local photo' &&
    document.querySelector('#selfie .sf-note').textContent !== 'Looking for a face…',null,{timeout:60000});
  await shot(page,'live_photo');
  assert.equal(await page.textContent('#selfie .sf-note'),'');
  assert.equal(await page.textContent('#selfie strong'),before,'The photo changed the score');
}

async function checkVideo(browser,url) {
  const file = path.resolve(process.argv[3] || '');
  assert.ok(process.argv[3],'Pass a video file');
  await fs.access(file);
  const page = await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
  page.on('pageerror',e => { console.error(e.message); process.exitCode = 1; });
  page.on('requestfailed',r => console.error(r.url(),r.failure()?.errorText));
  const panel = mode === 'talk' ? '#talk' : '#scan';
  await page.goto(url+(mode === 'talk' ? '#talk' : '#radar'));
  await page.setInputFiles(mode === 'talk' ? '#talk input[type=file]' : '#file',file);
  await page.waitForFunction(selector => {
    const {tracking} = document.querySelector(selector).dataset;
    if (tracking === 'offline') throw Error('The model did not load');
    return tracking === 'live';
  },panel,{timeout:60000});
  if (mode === 'talk') await page.waitForFunction(() => {
    const {blinks,moves} = document.querySelector('#talk').dataset;
    return +blinks > 0 && +moves > 0;
  },null,{timeout:45000});
  else await page.waitForFunction(tracked,null,{timeout:30000});
  await shot(page,'live_'+mode);
  await record(page,panel,'live_'+mode,7);
  console.log(await page.locator(panel).evaluate(el => ({...el.dataset,result:el.querySelector('strong').textContent})));
}

(async () => {
  assert.ok(['demo','talk','radar','photo'].includes(mode),'Choose demo, talk, radar or photo');
  await fs.mkdir(out,{recursive:true});
  await withApp({demo:checkDemo,photo:checkPhoto}[mode] || checkVideo);
  console.log(mode,process.exitCode ? 'finished with page errors' : 'passed');
})().catch(error => { console.error(error.message); process.exitCode = 1; });
