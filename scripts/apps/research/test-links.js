// Exercise the URLs emitted by the offline PGMaps chapter browser.
import {createReadStream,mkdirSync} from 'node:fs';
import {createServer} from 'node:http';
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {chromePath} from '../../../src/runtimes/web.js';

const lab=process.argv.includes('--lab');
const glass=process.argv.includes('--glass');
const output=process.env.LINKS_OUT||'dist/gallery/links'+(lab?'-lab':glass?'-glass':'');
mkdirSync(output,{recursive:true});
const browser=await chromium.launch({executablePath:chromePath(),args:['--enable-unsafe-swiftshader'],
  ...(process.env.LAB_PROXY?{proxy:{server:process.env.LAB_PROXY,bypass:'localhost,127.0.0.1'}}:{})});
const server=createServer((req,res)=>{
  if(req.url.split('?')[0]!=='/AppPath-lab.html'){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
  createReadStream(process.env.LAB_FILE||'dist/AppPath-lab.html').pipe(res);
});
if(lab)await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base=glass?new URL('?page=',process.env.PREVIEW_URL||'http://127.0.0.1:4832/').href:
  lab?'http://127.0.0.1:'+server.address().port+'/AppPath-lab.html?view='
  :new URL('lab/pgmaps-uikit/?page=',process.env.PAGES_URL||'http://127.0.0.1:4677/').href;
const attempts=lab||glass?[
  ['example-prague','chapter=4',4],['example-comparison','map=map'],['flight-paths','map=flat'],
]:[
  ['example-prague','chapter=4',4], ['example-docked','chapter=3',3],
  ['northern-health-climate-resilience','chapter=32',32],['example-scrolly','chapter=2',2],
  ['example-sidecar-docked','chapter=1',1],
  ['example-prague','chapter=999',1],['example-comparison','map=map'],['flight-paths','map=flat'],
];
const errors=[],failed=[];
try{
  for(const [project,query,expected] of attempts){
    const p=await browser.newPage({viewport:lab?{width:1430,height:1040}:glass?{width:390,height:844}:{width:402,height:874},hasTouch:true});
    p.setDefaultTimeout(50000);
    p.on('pageerror',err=>errors.push([project,err.message.slice(0,140)]));
    const pg=lab?p.locator('figure.slot').first().frameLocator('iframe'):glass?p.frameLocator('#left iframe'):p;
    const byId=id=>pg.getByTestId('story-'+id);
    const location=base+'project-'+project+'&'+query+(glass?'&focus=1':'');
    const settled=async()=>{
      const narrative = byId('chapters');
      await narrative.evaluate(async el=>{
        const start=performance.now();
        const busy=()=>[...document.querySelectorAll('[role=progressbar]')].some(n=>n.offsetWidth>=170 && n.offsetHeight>32);
        while(busy() && performance.now()-start<25000)await new Promise(done=>setTimeout(done,200));
        if(busy())throw Error('Reader still loading');
      });
      await p.waitForTimeout(1000);
    };
    const filename=output+'/'+project+'-'+query.replace('=','-');
    try{
      await p.goto(location,{waitUntil:'domcontentloaded',timeout:120000});
      if(glass){
        await p.locator('html[data-expanded=true][data-phone=left] #exit').waitFor();
        assert.equal(await p.locator('#active-name').innerText(),'PGMaps');
        assert.equal(await p.locator('#right').isVisible(),false);
        assert.equal(await p.locator('#route').inputValue(),'project-'+project);
      }
      if(query==='map=flat'){
        await pg.getByText('Drag to pan.',{exact:false}).first().waitFor();
        await p.screenshot({path:filename+'.png'});
        await pg.getByText('Globe',{exact:true}).tap();
        await pg.getByText('Drag to rotate.',{exact:false}).first().waitFor();
      }else if(query==='map=map'){
        await pg.locator('[data-testid=story-mode][aria-label=Story]').waitFor();
        await p.waitForTimeout(2100);await settled();
        await p.screenshot({path:filename+'.png'});
        await byId('mode').tap();
        await pg.locator('[data-testid=story-mode][aria-label="Full map"]').waitFor();
      }else{
        await byId('narrative').waitFor();
        const chapter=byId('chapter-'+(expected-1));
        const top=()=>chapter.evaluate(el=>{
          const article=document.querySelector('[data-testid=story-narrative]');
          return Math.abs(el.getBoundingClientRect().top-article.getBoundingClientRect().top);
        });
        for(let i=0;i<32;i++) {
          if(await top()<6)break;
          await p.waitForTimeout(360);
        }
        await p.waitForTimeout(1950);await settled();
        const offset=await top();
        assert(offset<6,'Incorrect chapter offset '+offset);
        assert((await chapter.innerText()).length>8);
        if(lab)await p.locator('.slot').last().frameLocator('iframe').locator('[aria-label="First editions"]').waitFor({state:'attached'});
        await p.screenshot({path:filename+'.png'});
        const next=byId('tab-0');
        if(expected>1 && await next.count()){
          await next.tap();
          await p.waitForTimeout(1150);
          assert(await top()>60,'The deep link must not override the next reader interaction');
        }
      }
      console.log('OK',project,query,expected||'projection');
    }catch(e){
      failed.push([project,query]);
      console.error('Failed',project,query,e.message.slice(0,194));
      await p.screenshot({path:filename+'-failed.png'}).catch(()=>{});
    }finally{await p.close()}
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(failed,[]);
}finally{
  await browser.close();
  if(lab)server.close();
}
