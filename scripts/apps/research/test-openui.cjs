// Re-run both SwiftOpenUI WebAssembly examples without a separate web server.
const {chromium}=require('playwright-core');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const assert=require('node:assert/strict');
const root=path.resolve(process.env.OPENUI_OUT||'dist/new/openui');
const out=process.env.TRIAL_DIR||'dist/new';
fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{
  let target=new URL(req.url,'http://localhost').pathname;
  if(target.endsWith('/'))target+='index.html';
  const file=path.resolve(root,'.'+target);
  const type={'.html':'text/html; charset=utf-8','.wasm':'application/wasm','.js':'text/javascript'}[path.extname(file)];
  if (!file.startsWith(root+'/') || !type || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404);res.end();return;
  }
  res.writeHead(200,{'Content-Type':type});
  fs.createReadStream(file).pipe(res);
});
server.listen(0,'127.0.0.1',async()=>{
  let browser;
  const errors=[];
  try{
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium'});
    for(const name of ['calc','sample']){
      const page=await browser.newPage({viewport:{width:393,height:852}});
      page.setDefaultTimeout(42000);
      page.on('pageerror',error=>errors.push(error.message.slice(0,250)));
      await page.goto('http://127.0.0.1:'+server.address().port+'/'+name+'/');
      const body=()=>page.locator('body').innerText();
      const snap=key=>page.screenshot({path:path.join(out,'openui-'+name+'-'+key+'.png')});
      const click=async t=>{
        await page.getByText(t,{exact:true}).last().click();
        await page.waitForTimeout(200);
      };
      await page.waitForFunction(()=>document.body.innerText.length>3);
      await snap('before');
      if(name==='calc'){
        for(const t of ['7','+','5','='])await click(t);
        assert.match(await body(),/\b12\b/);
        await snap('after');
        console.log('OK calculator reached 12');
      }else{
        await click('Add copy');await click('Save stop');await snap('after');
        assert.match(await body(),/Copies: 2\s*·\s*\$84/);
        assert.match(await body(),/Stop 180053 saved/);
        await click('Remove');await click('Remove stop');await snap('reset');
        assert.match(await body(),/\$42/);
        assert.doesNotMatch(await body(),/Stop 180053 saved/);
        console.log('OK sample, price, transit and undo');
      }
      await page.close();
    }
    assert.deepEqual(errors,[]);
  }finally{await browser?.close();server.close()}
})
