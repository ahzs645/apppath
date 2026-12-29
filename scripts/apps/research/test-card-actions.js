// Drive the compiled iOS app through SwiftAnywhere's canvas. Verify changes
// through the rendered labels, including the counts after closing each sheet.
// Pass --all-matches --empty-search to cover bulk add, no matches and Cancel.
import assert from "node:assert/strict";
import { createReadStream, mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { chromium } from "playwright-core";
import { chromePath } from "../../../src/runtimes/web.js";

const file = process.env.APP_FILE || "dist/TCGer-local.html";
const out = process.env.FULL_OUT || "dist/new/card-actions";
const bulk = process.argv.includes("--all-matches");
const emptySearch = process.argv.includes("--empty-search");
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
const capture = async (id,expected,absent=[],pairs=[])=>{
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
  assert(clip && clip.width>225 && clip.height>465);
  // When several bindings share the same presentation state, SwiftAnywhere
  // paints duplicate sheets and sends Cancel to the wrong binding.
  for(const title of ["Add Card to Binder","Add Card","Search Cards","New Wishlist"]){
    assert(labels.filter(t=>t===title).length<=1,id+" duplicate "+title);
  }
  for(const [name,count] of pairs){
    const i=labels.indexOf(name);
    assert(i>=0,id+" missing "+name);
    assert.equal(labels[i+1],count,id+" "+name);
  }
  await page.screenshot({clip,path:out+"/"+id+".png"});
  states.push({id,expected,absent,pairs,missing});
  console.log("OK",id,missing.join(" "));
};
const tap=async(x,y,ms=740)=>{
  const box=await phone.boundingBox();
  await page.touchscreen.tap(box.x+box.width*x/402,box.y+box.height*y/874);
  await page.waitForTimeout(ms);
};
const field=async(x,y,value,key="Escape")=>{
  await tap(x,y,380);
  await page.keyboard.insertText(value);
  await page.waitForTimeout(200);
  await page.keyboard.press(key);
  await page.waitForTimeout(570);
};
const ready=async()=>{
  await page.waitForFunction(()=>document.querySelector("#loading")?.hidden,undefined,{timeout:65000});
  await page.waitForTimeout(1800);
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
  await page.goto(url,opts);
  await ready();
  const font=await page.evaluate(()=>document.documentElement.dataset.appFont);
  const updated=[["BINDERS","3"],["TOTAL COPIES","13"]];
  await capture("home",["Dashboard"],["Card Show"],[["BINDERS","2"],["TOTAL COPIES","12"]]);
  await tap(130,824);
  await tap(38,84);
  await tap(93,96,2500);
  await capture("new-binder",["New Binder","Create","Binder Name"]);
  await field(104,198,"Card Show");
  await field(110,314,"Deck box");
  await tap(343,100,1800);
  await capture("created",["Search binders"],["Create"],[["Card Show","0 cards"]]);
  await tap(55,822);
  await tap(100,465,1100);
  await capture("empty",["Card Show","Deck box","Add Your First Card"],[],[["CARDS","0"]]);
  await tap(190,515,1200);
  await capture("picker",["Add Card to Binder","Search for cards...","Search"]);
  await field(105,237,"Lotus","Enter");
  await capture("result",["Add Card to Binder","Lotus","Black Lotus","#233"],["Add a Card"]);
  await tap(83,381,1000);
  await capture("choose-binder",["Add Card","Quantity: 1","Card Show"]);
  await tap(352,98,1400);
  await capture("added",["Add Card to Binder","Black Lotus"],["Add Card"],[["CARDS","1"]]);
  await tap(55,97,1100);
  await capture("inside",["Card Show","Black Lotus"],["Add Card to Binder","Add Your First Card"],[["CARDS","1"]]);
  await tap(37,84,1250);
  await capture("more-copies",["Dashboard","Card Show"],["Black Lotus"],updated);

  await tap(201,824);
  await tap(363,84,1200);
  await capture("new-wishlist",["New Wishlist","Wishlist Name"]);
  await field(141,548,"Card Expo");
  await tap(341,450,1600);
  await capture("wishlist-created",["Want List"],["New Wishlist"],[["Card Expo","0 cards"]]);
  await tap(88,200,1100);
  await capture("wishlist-empty",["Card Expo","Add Cards","No cards in this wishlist"]);
  await tap(200,349,1100);
  await capture("wishlist-picker",["Search Cards","Search All Cards","Search"]);
  await field(95,149,"Lotus");
  await tap(358,149);
  await capture("wishlist-query",["Search Cards","Black Lotus","Add All Matches"]);
  await tap(91,366,1100);
  await capture("wishlist-success",["Success","Added Black Lotus to wishlist","OK"],["Add Card"]);
  await tap(198,486);
  if (bulk) {
    await tap(90,151,500);
    await page.keyboard.press("Control+a");
    await page.keyboard.insertText("Charizard");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(440);
    await tap(355,151);
    await capture("bulk-query",["Charizard","Charizard ex","Add All"],["Success"]);
    await tap(354,243); // Keep Wishlist Updated off for this one-time addition.
    await tap(344,200,1500);
    await capture("bulk-result",['Added 1 card for "Charizard".'],["Success"]);
  }
  await tap(57,99,1250);
  const wish=["Card Expo","Black Lotus","x2",...(bulk?["2 of 2 owned","Charizard ex"]:["1 of 1 owned"])];
  await capture("wishlist-added",wish,["Search Cards","Success"]);
  await tap(37,84,1200);
  await capture("wishlists",["Card Expo",bulk?"2/2 owned":"1/1 owned","Want List"],["Search Cards"]);
  await tap(83,208,1000);
  await capture("wishlist-reopened",wish);
  await tap(56,820,1100);
  await capture("unchanged-copies",["Dashboard","Card Show"],[],updated);
  await tap(130,824);
  await tap(110,397,1100);
  await capture("binder-reopened",["Card Show","Deck box","Black Lotus"],[],[["CARDS","1"]]);
  if (emptySearch) {
    await tap(357,84,1050);
    await capture("repeat",["Add Card to Binder","Search for cards..."]);
    await field(106,236,"ZZZNoSuchCard");
    await tap(352,235,1200);
    await capture("missing",["ZZZNoSuchCard","No Cards Found"],["Add a Card"]);
    await tap(53,99,1100);
    await capture("canceled",["Card Show","Black Lotus"],["Add Card to Binder","No Cards Found"],[["CARDS","1"]]);
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(network,[]);
  assert.deepEqual([...new Set(states.flatMap(s=>s.missing))],[]);
  writeFileSync(out+"/tests.json",JSON.stringify({font,states,network,errors},null,2)+"\n");
  console.log("Passed",states.length,"states with local data.");
} catch(error) {
  const {labels,phase,missing}=await view();
  console.error(phase,labels.slice(-28).join("|"),missing,errors,network);
  await page.screenshot({path:out+"/failure.png"});
  throw error;
} finally {
  await browser.close();
  server.close();
}
