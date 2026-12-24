// Shared by the capture scripts. Needs playwright-core, which the app itself never loads.
// CHROME_PATH: browser executable (default: installed Chrome). CHROME_ARGS: extra flags, separated by spaces.
// PLAYWRIGHT_CORE: path to the module.
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');

const app = path.resolve(__dirname,'..');
const types = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml'};

function serve() {
  const server = http.createServer(async (req,res) => {
    try {
      const url = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
      const file = path.join(app,url.endsWith('/') ? url+'index.html' : url);
      if (!file.startsWith(app+path.sep)) throw Error('Outside the app');
      const body = await fs.readFile(file);
      res.writeHead(200,{'content-type':types[path.extname(file)] || 'application/octet-stream'}).end(body);
    } catch { res.writeHead(404).end(); }
  });
  return new Promise(resolve => server.listen(0,'127.0.0.1',() => resolve(server)));
}

exports.withApp = async run => {
  let chromium;
  try { ({chromium} = require(process.env.PLAYWRIGHT_CORE || 'playwright-core')); }
  catch { throw Error('Install playwright-core outside the app and set PLAYWRIGHT_CORE to its folder.'); }
  const server = await serve();
  let browser;
  try {
    const {CHROME_PATH,CHROME_ARGS} = process.env, args = CHROME_ARGS?.split(' ').filter(Boolean);
    browser = await chromium.launch(CHROME_PATH ? {executablePath:CHROME_PATH,args} : {channel:'chrome',args});
    await run(browser,`http://127.0.0.1:${server.address().port}/`);
  } finally {
    await browser?.close();
    server.closeAllConnections();
    server.close();
  }
};
