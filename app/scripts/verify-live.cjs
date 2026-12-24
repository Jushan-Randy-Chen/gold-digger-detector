// Run against npm start with Playwright Core and Chrome installed.
const {chromium} = require('playwright-core');
const path = require('node:path');
const fs = require('node:fs/promises');

async function capture() {
  const mode = process.argv[2] || 'radar';
  if (!['talk','radar','fonts'].includes(mode)) throw Error('Choose radar, talk or fonts');
  const talk = mode === 'talk';
  const sample = talk ? 'pexels_talking_8814086.mp4' : 'pexels_street_32724916.mp4';
  const file = path.resolve(process.argv[3] || path.join('../verify',sample));
  const out = path.resolve('../verify');
  if (mode !== 'fonts') await fs.access(file);
  await fs.mkdir(out,{recursive:true});
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
    page.on('pageerror',e=>console.error(e.message));
    page.on('requestfailed',r=>console.error(r.url(),r.failure()?.errorText));
    await page.goto('http://localhost:8000/');
    if (mode === 'fonts') return await checkFonts(page,out);
    if (talk) await page.click('#talkMode');
    await page.setInputFiles(talk ? '#talk input[type=file]' : '#file',file);
    const panel = talk ? '#talk' : '#scan';
    const rec = talk ? '#talk .sf-rec' : '#record';
    await page.waitForFunction(selector=>{
      const status = document.querySelector(selector).dataset.tracking;
      if (status === 'offline') throw Error('Model offline. No verification capture.');
      return status === 'live' && (selector === '#talk' || Number(document.querySelector('#ticker').textContent)>0);
    },panel,{timeout:60000});
    if (talk) {
      await page.waitForFunction(() => {
        const d = document.querySelector('#talk').dataset;
        return d.tracking === 'live' && +d.blinks > 0 && +d.moves > 0;
      },null,{timeout:45000});
      await page.evaluate(() => {
        const panel = document.querySelector('#talk');
        let {blinks,moves} = panel.dataset;
        new MutationObserver(() => {
          const d = panel.dataset;
          if (+d.blinks < +blinks || +d.moves < +moves) window.counterReset = true;
          ({blinks,moves} = d);
        }).observe(panel,{attributes:true,attributeFilter:['data-blinks','data-moves']});
      });
    }
    await page.click(rec);
    await page.waitForSelector('body.recording');
    await page.waitForTimeout(1200);
    await page.screenshot({path:path.join(out,'live_'+mode+'.png'),fullPage:true});
    await page.waitForTimeout(5800);
    if (await page.locator(panel).getAttribute('data-tracking') !== 'live') throw Error('Tracking lost');
    const download = page.waitForEvent('download');
    await page.click(rec);
    const clip = await download;
    if (!clip.suggestedFilename().endsWith('.webm')) throw Error('WebM encoder unavailable');
    await clip.saveAs(path.join(out,'live_'+mode+'.webm'));
    if (talk) {
      // Observe at least one full loop of the 14-second sample, including REC.
      await page.waitForTimeout(8500);
      if (await page.evaluate(()=>window.counterReset)) throw Error('Movement counters decreased');
      console.log(await page.locator(panel).evaluate(el=>({...el.dataset})));
    }
  } finally { await browser.close(); }
}
capture().catch(error=>{console.error(error.message); process.exitCode=1;});

async function checkFonts(page,out) {
  await page.evaluate(async()=>{
    const panel = document.createElement('div');
    panel.id = 'font-check';
    panel.style.cssText = 'position:fixed;inset:0 auto auto 0;z-index:9999;background:black;color:white;width:340px';
    document.body.append(panel);
    for (const weight of [500,700]) {
      const font = weight+' 34px Mono, monospace';
      if (!(await document.fonts.load(font)).length) throw Error('Missing Mono '+weight);
      const row = document.createElement('div');
      row.style.font = font;
      row.style.lineHeight = '48px';
      row.textContent = 'SIMULATED MIMI';
      const canvas = document.createElement('canvas');
      canvas.width = 340;
      canvas.height = 48;
      canvas.style.display = 'block';
      const c = canvas.getContext('2d');
      c.font = font;
      c.fillStyle = 'white';
      c.fillText(row.textContent,0,36);
      panel.append(row,canvas);
    }
  });
  const png = await page.locator('#font-check').screenshot({path:path.join(out,'mono.png')});
  await page.evaluate(async data=>{
    const bitmap = await createImageBitmap(new Blob([data],{type:'image/png'}));
    const c = new OffscreenCanvas(bitmap.width,bitmap.height).getContext('2d');
    c.drawImage(bitmap,0,0);
    // Column 2 is M in SIMULATED. Its center must contain ink below mid-height.
    for (let row=0;row<4;row++) {
      const pixels = c.getImageData(49,row*48,4,48).data;
      const ink = y=>pixels.slice(y*16,y*16+16).some((v,i)=>i%4===0 && v>100);
      if (!Array.from({length:12},(_,i)=>i+23).some(ink)) throw Error('Missing M vertex in row '+row);
    }
  },new Uint8Array(png));
}
