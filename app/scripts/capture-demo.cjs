// node scripts/capture-demo.cjs [output.gif]   (default: docs/demo.gif)
// Drives the built-in demos with no camera or network. Needs ffmpeg. See browser.cjs for the browser settings.
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs/promises');
const {execFileSync} = require('node:child_process');
const {withApp} = require('./browser.cjs');

const out = path.resolve(process.argv[2] || path.join(__dirname,'../docs/demo.gif'));
const size = {width:1080,height:790};

(async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),'gdd-demo-'));
  try {
    const frames = [], writes = [];
    await withApp(async (browser,url) => {
      const page = await browser.newPage({viewport:size});
      page.on('pageerror',e => { console.error(e.message); process.exitCode = 1; });
      const cdp = await page.context().newCDPSession(page);
      cdp.on('Page.screencastFrame',({data,metadata,sessionId}) => {
        const file = path.join(dir,frames.length+'.jpg');
        frames.push({file,at:metadata.timestamp});
        writes.push(fs.writeFile(file,data,'base64'));
        cdp.send('Page.screencastFrameAck',{sessionId}).catch(() => {});
      });
      // Only the time inside a scene ends up in the GIF.
      const scene = async (...steps) => {
        const first = frames.length;
        await cdp.send('Page.startScreencast',{format:'jpeg',quality:95,maxWidth:size.width,maxHeight:size.height});
        for (const step of steps) typeof step === 'number' ? await page.waitForTimeout(step) : await step();
        await cdp.send('Page.stopScreencast');
        const end = frames.at(-1).at;
        for (let i=first;i<frames.length;i++) frames[i].duration = Math.max(.01,(frames[i+1]?.at ?? end+.04)-frames[i].at);
      };

      await page.goto(url);
      await page.click('#talkMode');
      // The fourth blink is 9 s into the script, just before the big line.
      await page.waitForFunction(() => Number(document.querySelector('#talk').dataset.blinks)%9 === 4,null,{timeout:45000});
      await scene(7300);
      await page.click('#scanMode');
      await page.waitForTimeout(1500);
      await scene(2300);
      await page.click('#bioMode');
      await page.waitForTimeout(300);
      await scene(1000,() => page.click('#selfie .share'),() => page.waitForSelector('.share-dialog img'),1700);
    });
    await Promise.all(writes);
    const kept = frames.filter(f => f.duration);
    const list = kept.map(f => `file '${f.file}'\nduration ${f.duration.toFixed(4)}`).join('\n');
    await fs.writeFile(path.join(dir,'list.txt'),list+`\nfile '${kept.at(-1).file}'\n`);
    await fs.mkdir(path.dirname(out),{recursive:true});
    execFileSync('ffmpeg',['-y','-v','error','-f','concat','-safe','0','-i',path.join(dir,'list.txt'),'-vf',
      'fps=10,scale=720:-2:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff:max_colors=128[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle',
      '-loop','0',out],{stdio:'inherit'});
    const {size:bytes} = await fs.stat(out);
    console.log(out,(bytes/1e6).toFixed(2)+' MB',kept.reduce((n,f) => n+f.duration,0).toFixed(1)+' s',kept.length+' source frames');
    if (bytes > 5e6) throw Error('The GIF is over 5 MB');
  } finally { await fs.rm(dir,{recursive:true,force:true}); }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
