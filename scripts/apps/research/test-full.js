// Drive the compiled iOS app through SwiftAnywhere's canvas. Read the same
// display list as the painter, never the app's model or a mock HTTP server.
import assert from "node:assert/strict";
import { createReadStream, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { chromium } from "playwright-core";
import { chromePath } from "../../../src/runtimes/web.js";

const file = process.env.APP_FILE || "dist/TCGer-local.html";
const opaque = process.argv.includes("--opaque");
const checkGlass = process.argv.includes("--glass");
const out = process.env.FULL_OUT || "dist/new/full-" + (opaque ? "opaque" : "final");
mkdirSync(out, { recursive: true });
const server = createServer((req,res) => {
  if (req.url !== "/") { res.writeHead(404); return res.end(); }
  res.writeHead(200, {"Content-Type":"text/html; charset=utf-8"});
  createReadStream(file).pipe(res);
});
const browser = await chromium.launch({executablePath:chromePath(),
  args:["--enable-unsafe-swiftshader","--disable-dev-shm-usage"]});
const page = await browser.newPage({ viewport:{width:1180,height:1000},hasTouch:true });
const phone = page.locator(".sc-screen");
const errors = [], network = [], states = [];
const view = async () => page.evaluate(()=>({
  phase:window.__scBoot?.phase,
  errors:window.__scBoot?.errors || [],
  missing:[...(window.__scMissingIcons || [])],
  labels:(window.__scHost?.list?.ops || []).flatMap(op => op.lines?.map(l=>l.s) || []),
}));
const capture = async (id,expected,absent=[])=>{
  // Transitions take several frames in the CPU painter. Wait until the
  // expected text and the outgoing view's removal are both observable.
  await page.waitForFunction(([yes,no])=>{
    const lines=(window.__scHost?.list?.ops || []).flatMap(op=>op.lines?.map(l=>l.s)||[]);
    return yes.every(s=>lines.includes(s)) && !no.some(s=>lines.includes(s));
  },[expected,absent],{timeout:12000});
  await page.waitForTimeout(420);
  const {phase,missing,errors:failed,labels}=await view();
  assert.equal(phase,"running");
  assert.deepEqual(failed,[]);
  for (const t of expected) assert(labels.includes(t),id+" missing "+t);
  for (const t of absent) assert(!labels.includes(t),id+" unexpectedly shows "+t);
  const clip=await phone.boundingBox();
  if(id.startsWith("narrow-")){
    const frame=await page.locator(".sc-phone").boundingBox();
    const toolbar=await page.locator(".sc-toolbar").boundingBox();
    assert(clip && clip.width>210 && clip.height>380);
    assert(frame.y>=toolbar.y+toolbar.height && frame.y+frame.height<=page.viewportSize().height);
  }else assert(clip && clip.width>225 && clip.height>465);
  await page.screenshot({clip,path:out+"/"+id+".png"});
  states.push({id,expected,absent,missing});
  console.log("OK",id,missing.join(" "));
};
const tap=async(x,y,ms=740,touch=false)=>{
  const box=await phone.boundingBox();
  const args=[box.x+box.width*x/402,box.y+box.height*y/874];
  if(touch) await page.touchscreen.tap(...args); else await page.mouse.click(...args);
  await page.waitForTimeout(ms);
};
const type=async(value,select=false)=>{
  if(select) await page.keyboard.press("Control+a");
  await page.keyboard.type(value,{delay:65});
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
};
const ready=async()=>{
  await page.waitForFunction(()=>document.querySelector("#loading")?.hidden,undefined,{timeout:65000});
  await page.waitForTimeout(1800);
};
const pageShot=(id)=>page.screenshot({path:out+"/"+id+".png",fullPage:true});
// The renderer retains the last painted list for backdrop caching. Read it
// separately from Swift's list to check positions, tint and canvas pixels.
const glass=[];
const measureGlass=async(id,selected,dragX=null)=>{
  await page.waitForFunction(([selected,dragX])=>{
    const h=window.__scHost, ops=h.renderer._backdropList.ops;
    const i=ops.findLastIndex(op=>op.op==="glass" && op.rect[3]===64);
    if(i<0)return false;
    const lens=dragX==null?ops[i+1]?.path?.capsule:ops[i+2]?.rect;
    const target=dragX??20+(selected+.5)*(h.device.width-40)/5;
    return lens && Math.abs(lens[0]+lens[2]/2-target)<1;
  },[selected,dragX],{timeout:12000});
  const m=await page.evaluate(()=>{
    const h=window.__scHost, ops=h.renderer._backdropList.ops;
    const i=ops.findLastIndex(op=>op.op==="glass" && op.rect[3]===64);
    const plate=ops[i].rect, lens=ops[i+1].path?.capsule||ops[i+2].rect;
    const labels=ops.slice(i).filter(op=>op.op==="text");
    const k=h.renderer.scale, ctx=h.canvas.getContext("2d");
    const sample=x=>Array.from(ctx.getImageData(x*k,(plate[1]+26)*k,1,1).data).slice(0,3);
    return {plate,lens,width:h.device.width,height:h.device.height,
      titles:labels.map(op=>op.lines[0].s),ink:labels.map(op=>op.paint),
      highlight:sample(lens[0]+lens[2]*.82),surface:sample(20+(plate[2]-8)*.6)};
  });
  const slot=(m.width-40)/5;
  assert.deepEqual(m.plate,[16,m.height-84,m.width-32,64]);
  assert.deepEqual(m.titles,["Home","Collections","Wishlists","Scan","Settings"]);
  assert.equal(m.ink.filter(c=>c===m.ink[selected]).length,1,id+" active color");
  if(dragX==null){
    assert.equal(m.lens[1],m.plate[1]+4);
    assert.equal(m.lens[2],slot);
    assert.equal(m.lens[3],56);
  }else assert(m.lens[2]>slot && m.lens[3]>64);
  glass.push({id,...m});
  return m;
};
const dragTab=async(x,y)=>{
  const b=await phone.boundingBox();
  await page.mouse.move(b.x+56*b.width/402,b.y+822*b.height/874);
  await page.mouse.down();
  await page.mouse.move(b.x+x*b.width/402,b.y+y*b.height/874,{steps:3});
};
try {
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const url="http://127.0.0.1:"+server.address().port+"/";
  page.on("pageerror",e=>errors.push(e.message.slice(0,230)));
  await page.route("**/*",r=>{
    const target=r.request().url();
    if(target===url || /^(blob:|data:)/.test(target))return r.continue();
    network.push(new URL(target).origin);
    return r.abort();
  });
  const opts={waitUntil:"domcontentloaded",timeout:120000};
  if(opaque) await page.setContent(readFileSync(file,"utf8"),opts);
  else await page.goto(url,opts);
  await ready();
  const fresh=["Dashboard","Favorites Binder","Trade Binder","9","12","Overview","Home","Collections","Wishlists","Scan","Settings"];
  await capture("home",fresh);
  await pageShot("full");
  if(checkGlass){
    const home=await measureGlass("home",0);
    assert(home.highlight.every(c=>c>=220 && c<=240));
    assert(home.surface.every(c=>c>=245));
  }
  await tap(122,481,900,true);
  await capture("favorites",["Favorites Binder","Collector","Grid","List","Black Lotus"]);
  if(checkGlass){
    const cards=await measureGlass("favorites",0);
    assert(cards.surface.some((c,i)=>glass[0].surface[i]-c>12),"live card backdrop");
    await dragTab(232,822);
    await measureGlass("drag",2,232);
    await capture("drag",["Favorites Binder","Grid","List","Black Lotus"]);
    const b=await phone.boundingBox();
    await page.mouse.move(b.x+232*b.width/402,b.y+680*b.height/874);
    await page.mouse.up();
    await measureGlass("cancel",0);
  }
  await tap(111,559);
  await capture("list",["Condition: NM","Page 1 · Pocket 5","Black Lotus"]);
  await tap(304,83);
  await capture("editor",["Name","Description","Color","Save","Delete Binder"]);
  await tap(284,574,340);
  await tap(165,182);
  if(checkGlass){
    await page.waitForFunction(()=>window.__scHost.keyboard?.shownHeight()>250);
    const before=await page.evaluate(()=>document.activeElement.value);
    await tap(201,797,500,true); // software space bar overlaps the Wishlists tab
    await capture("keyboard",["Save","Delete Binder"],["Want List"]);
    assert(await page.evaluate(value=>window.__scHost.keyboard?.visible &&
      document.activeElement.value!==value,before));
  }
  await type("Local trades",true);
  await tap(350,84);
  await capture("renamed",["Local trades","Collector"],["Save"]);
  await tap(36,84);
  await capture("back",["Dashboard","Local trades"],["Favorites Binder"]);
  if(checkGlass){
    await dragTab(130,820);
    await page.mouse.up();
    await measureGlass("move-to-collections",1);
  }else await tap(130,820);
  await capture("binders",["Binders","Local trades","Search binders"]);
  await tap(38,84);
  await capture("add",["New Binder","New Smart Folder"]);
  await tap(93,96,2700);
  await capture("new",["Name","Color","New Binder","Create"]);
  await tap(338,536,450);
  await tap(87,198);
  await type("Lab picks");
  await tap(343,100,1850);
  await capture("created",["Lab picks","0 cards","Search binders"],["Create"]);
  await tap(93,613);
  await capture("empty",["Lab picks","No cards in this binder yet","Add Your First Card"]);
  await tap(36,84);
  await tap(201,824);
  await capture("wishes",["Want List","Grails","3/3 owned"]);
  await tap(81,206);
  await capture("want",["Cards I'm looking for","3 of 3 owned","Black Lotus","Blue-Eyes White Dragon","Charizard ex"]);
  await tap(270,823);
  await capture("scan",["Card scanning requires a device with a camera."]);
  await tap(341,820);
  await capture("settings",["Customize Tab Bar","Accent Color"]);
  if(checkGlass){
    await page.setViewportSize({width:320,height:606});
    await page.locator("select.sc-device").selectOption("iphonese");
    await page.locator(".sc-scheme").click();
    await capture("narrow-dark",["Customize Tab Bar","Accent Color"]);
    await pageShot("narrow-frame");
    const se=await measureGlass("narrow-dark",4);
    assert.equal(se.width,375);
    assert(se.surface.every(c=>c<70));
    await page.locator(".sc-scheme").click();
    await tap(55,805,750,true);
    await measureGlass("narrow-home",0);
    await capture("narrow-home",["Dashboard","Local trades"]);
    await page.locator("select.sc-device").selectOption("iphone17pro");
    await page.setViewportSize({width:1180,height:1000});
    await measureGlass("restored",0);
  }
  if(!opaque) {
    await Promise.all([page.waitForEvent("domcontentloaded"),page.locator("#reload").click()]);
    await ready();
    await capture("reset",fresh,["Local trades","Lab picks"]);
  }else await tap(64,824);
  await tap(363,84,2400);
  await capture("search",["Search Cards","All Cards","My Collection"]);
  await tap(286,194);
  await tap(76,150);
  await type("Lotus");
  await tap(363,154);
  await capture("query",["Black Lotus","Lotus","Rare","#233"],["Blue-Eyes White Dragon","Charizard ex"]);
  await tap(97,359,2250);
  await capture("card",["Black Lotus","Collector","List","Grid","Pages"]);
  await page.locator("#info").click();
  await page.getByRole("dialog").waitFor();
  await page.locator("#close").click();
  for (const [width,height] of [[390,844],[320,606]]) {
    await page.setViewportSize({width,height});
    await page.waitForTimeout(600);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    await pageShot("phone-"+width);
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(network,[]);
  assert.deepEqual([...new Set(states.flatMap(s=>s.missing))],[]);
  if(checkGlass)writeFileSync(out+"/glass.json",JSON.stringify(glass,null,2)+"\n");
  writeFileSync(out+"/tests.json",JSON.stringify({opaque,states,network,errors},null,2)+"\n");
  console.log("Passed",states.length,"states and two mobile widths. No external requests.");
} catch(error) {
  const {labels,phase,missing}=await view();
  console.error(phase,labels.slice(-28).join("|"),missing,errors,network);
  await pageShot("failure");
  throw error;
} finally {
  await browser.close();
  server.close();
}
