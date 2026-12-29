// Serve the two self-contained StateUI web experiments only on loopback.
import {createReadStream, existsSync, mkdirSync, statSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import path from 'node:path';
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {chromePath} from '../../../src/runtimes/web.js';

const base=path.resolve(process.env.STATE_OUT||'dist/new/stateui');
const server=createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost').pathname;
  if(url==='/favicon.ico'){res.writeHead(204);res.end();return}
  if(!/^\/(hello|sample)\/((Images\/)?[\w.-]+)?$/.test(url)){res.writeHead(404);res.end();return}
  const filename=path.resolve(base,'.'+url+(url.endsWith('/')?'index.html':''));
  if(!filename.startsWith(base+'/')||!existsSync(filename)||!statSync(filename).isFile()){
    res.writeHead(404);res.end();return
  }
  const type={'.html':'text/html; charset=utf-8','.wasm':'application/wasm','.js':'text/javascript',
    '.json':'application/json','.svg':'image/svg+xml','.css':'text/css'}[path.extname(filename)];
  res.writeHead(200,{'Content-Type':type});
  createReadStream(filename).pipe(res);
});
const names=process.argv.length>2?process.argv.slice(2):['hello','sample'];
assert(names.every(k=>['hello','sample'].includes(k)));
const browser=await chromium.launch({executablePath:chromePath()});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const url='http://127.0.0.1:'+server.address().port;
try{
  for(const variant of names){
    const page=await browser.newPage({viewport:{width:402,height:874},hasTouch:true});
    page.setDefaultTimeout(23500);
    const errors=[],states=[];
    const out=path.join(base,variant,'evidence');
    mkdirSync(out,{recursive:true});
    page.on('pageerror',e=>errors.push(e.message.slice(0,170)));
    page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,160))});
    await page.route('**/*',async route=>{
      if(!route.request().url().startsWith(url+'/')){
        errors.push('External request');return route.abort();
      }
      return route.continue();
    });
    const text=label=>page.getByText(label,{exact:true}).first();
    const click=label=>text(label).tap();
    async function capture(id,...labels){
      for(const label of labels)await text(label).waitFor();
      await page.waitForTimeout(190);
      await page.screenshot({path:path.join(out,id+'.png')});
      const metrics=await page.evaluate(()=>({
        width:innerWidth,pageWidth:document.documentElement.scrollWidth,body:document.body.innerText.slice(0,400),
        buttons:[...document.querySelectorAll('button')].map(b=>[b.textContent,b.offsetWidth,b.offsetHeight]),
      }));
      assert.equal(metrics.width,metrics.pageWidth,id);
      console.log('OK',variant,id,metrics.body.replace(/\s+/g,' ').slice(0,176));
      states.push({id,...metrics});
    }
    try{
      await page.goto(url+'/'+variant+'/');
      if(variant==='hello'){
        await capture('hello','Hello, StateUI!','Click me');
        await page.locator('input').first().fill('AppPath');
        await click('Click me');
        await click('Clicked 1 time');
        await capture('counter','Hello, AppPath!','Clicked 2 times');
        assert(await page.locator('img[src*="stateui_tile"]').first().evaluate(n=>n.complete&&n.naturalWidth>0));
      }else{
        await capture('initial','Copies: 1  ·  $42','Stop 180053');
        await click('Add copy');
        await click('Save stop');
        await capture('updated','Copies: 2  ·  $84','Stop 180053 saved','Remove stop');
        await click('Remove');
        await click('Remove stop');
        await capture('reset','Copies: 1  ·  $42','Stop 180053','Save stop');
        await click('Remove');
        await capture('zero','Copies: 0  ·  $0');
        await click('Add copy');
        await page.setViewportSize({width:320,height:715});
        await capture('phone','Copies: 1  ·  $42','Stop 180053');
        await page.emulateMedia({colorScheme:'dark'});
        await page.setViewportSize({width:402,height:874});
        await page.getByRole('button',{name:'Add copy',exact:true}).press('Enter');
        await capture('dark','Copies: 2  ·  $84');
      }
      assert.deepEqual(errors,[]);
      writeFileSync(path.join(out,'tests.json'),JSON.stringify(states,null,2)+'\n');
    }catch(e){
      await page.screenshot({path:path.join(out,'failed.png')}).catch(()=>{});
      console.warn(errors,(await page.locator('body').innerText()).slice(0,350));
      throw e
    } finally{await page.close()}
  }
}finally{await browser.close();server.close()}
