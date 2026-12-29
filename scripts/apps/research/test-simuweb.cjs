// A successful guest must print its distribution and the shell markers.
const { chromium }=require("playwright-core"),fs=require('node:fs'), http=require('node:http'),path=require('node:path');
const root=path.resolve(process.env.SIMUWEB_PUBLIC || '.runtimes/exploration/simuweb/public');
const output=process.env.TRIAL_DIR||'dist/new';
fs.mkdirSync(output,{recursive:true});
const server=http.createServer((req,res)=>{
 const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
 if(!file.startsWith(root+'/')||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
 const size=fs.statSync(file).size,range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);const start=range?Number(range[1]):0,end=range&&range[2]?Math.min(Number(range[2]),size-1):size-1;
 if(start>=size || end<start){res.writeHead(416);res.end();return;}
 res.writeHead(range?206:200,{'Accept-Ranges':'bytes',...(range?{'Content-Range':'bytes '+start+'-'+end+'/'+size}:{}),'Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp','Cross-Origin-Resource-Policy':'same-origin','content-type':{'.mjs':'text/javascript','.wasm':'application/wasm','.html':'text/html','.js':'text/javascript'}[path.extname(file)]||'application/octet-stream','Content-Length':end-start+1});if(req.method==='HEAD')res.end();else fs.createReadStream(file,{start,end}).pipe(res);
});
server.listen(0,'127.0.0.1',async()=>{
let b;try{b=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
 const p=await b.newPage({viewport:{width:940,height:700}});
 p.on('pageerror',e=>console.log(e.message));p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,128))});
 await p.goto('http://127.0.0.1:'+server.address().port+'/unkernel-boot.html');await p.waitForFunction(()=>window.__boot.done||window.__boot.text.includes('PRETTY_NAME=')&&window.__boot.text.split('BROWSER_BOOT_OK').length>=3,null,{timeout:240000});
 const boot=await p.evaluate(()=>window.__boot);console.log(boot.text.slice(-1550)); await p.screenshot({path:path.join(output,'simuweb.png'),fullPage:true});
 if(!boot.text.includes('PRETTY_NAME=')||boot.text.split('BROWSER_BOOT_OK').length<3)throw Error(boot.error||'Guest did not boot');
 console.log("BROWSER_BOOT_PASS");
} finally {await b?.close();server.close()}
});
