// node --test test/map-locate.test.js
import assert from 'node:assert/strict';
import test from 'node:test';
import {campusLocator} from '../scripts/apps/pgmaps/locate.js';

function fixture(){
  const document=new EventTarget();
  const dialogs=[],calls=[],moves=[];
  const geo={getCurrentPosition:(ok,error,options)=>calls.push({ok,error,options})};
  let reads=0;
  const navigator={userActivation:{isActive:true},get geolocation(){reads++;return geo}};
  const browser={navigator,document,isSecureContext:true};
  const alert=(title,message,buttons,options)=>dialogs.push({title,message,buttons,options});
  const locator=campusLocator(alert,browser);
  const press=()=>locator.press((...args)=>moves.push(args));
  const choose=(name='Use location')=>dialogs.at(-1).buttons.find(b=>b.text===name).onPress();
  const hide=()=>{
    document.hidden=true;
    document.dispatchEvent(new Event('visibilitychange'));
    document.hidden=false;
  };
  return {dialogs,calls,moves,browser,geo,press,choose,hide,dispose:locator.dispose,reads:()=>reads};
}

test('opening, cancelling and dismissing never access the geolocation API',()=>{
  const f=fixture();
  assert.equal(f.dialogs.length,0);
  f.press();
  f.press();
  assert.equal(f.dialogs.length,1);
  assert.match(f.dialogs[0].message,/once.*providers/);
  f.choose('Cancel');
  f.press();
  f.dialogs.at(-1).options.onDismiss();
  f.choose(); // late confirmation after dismissal
  assert.equal(f.reads(),0);
  assert.equal(f.calls.length,0);
  assert.deepEqual(f.moves,[]);
});

test('background or inactive gestures cannot start a request',()=>{
  const f=fixture();
  f.browser.document.hidden=true;
  f.press();
  f.browser.document.hidden=false;
  f.browser.navigator.userActivation.isActive=false;
  f.press();
  assert.equal(f.dialogs.length,0);
  f.browser.navigator.userActivation.isActive=true;
  f.press();
  f.browser.navigator.userActivation.isActive=false;
  f.choose();
  assert.equal(f.reads(),0);
  assert.equal(f.calls.length,0);
});

test('one confirmation requests one fresh position and moves the camera once',()=>{
  const f=fixture();
  f.press();
  f.choose();
  f.choose();
  f.press();
  assert.equal(f.calls.length,1);
  assert.deepEqual(f.calls[0].options,{maximumAge:0,timeout:12000});
  const position={coords:{longitude:-12,latitude:34,accuracy:7}};
  f.calls[0].ok(position);
  f.calls[0].ok(position);
  f.calls[0].error({code:2});
  assert.deepEqual(f.moves,[[-12,34]]);
  assert.equal(f.dialogs.length,1);
  f.press();
  assert.equal(f.dialogs.length,2);
  assert.equal(f.calls.length,1);
});

test('denials and timeouts leave the map untouched, omit provider details and allow retry',()=>{
  for(const code of [1,2,3]){
    const f=fixture();
    f.press();
    f.choose();
    f.calls[0].error({code,message:'private provider diagnostic'});
    assert.deepEqual(f.moves,[]);
    assert.equal(f.dialogs.at(-1).title,'Location unavailable');
    assert.doesNotMatch(f.dialogs.at(-1).message,/private/);
    if(code===1)assert.match(f.dialogs.at(-1).message,/denied/);
    f.press();
    f.choose();
    assert.equal(f.calls.length,2);
  }
});

test('insecure, missing, or blocked geolocation fails locally',()=>{
  for(const setup of [
    f=>{f.browser.isSecureContext=false},
    f=>{delete f.browser.navigator.geolocation},
    f=>{Object.defineProperty(f.browser.navigator,'geolocation',{get(){throw Error('sensitive')}})},
    f=>{f.geo.getCurrentPosition=()=>{throw Error('sensitive')}}
  ]){
    const f=fixture();
    setup(f);
    f.press();
    f.choose();
    if(!f.browser.isSecureContext)assert.equal(f.reads(),0);
    assert.equal(f.calls.length,0);
    assert.deepEqual(f.moves,[]);
    assert.equal(f.dialogs.at(-1).title,'Location unavailable');
    assert.doesNotMatch(f.dialogs.at(-1).message,/sensitive/);
  }
});

test('missing, non-finite and out-of-range fixes never move the camera',()=>{
  for(const coords of [null,{},...[[NaN,1],[1,Infinity],[181,0],[0,-91],['2',3]]
    .map(([longitude,latitude])=>({longitude,latitude}))]){
    const f=fixture();
    f.press();
    f.choose();
    f.calls[0].ok({coords});
    assert.deepEqual(f.moves,[]);
    assert.equal(f.dialogs.at(-1).title,'Location unavailable');
  }
});

test('hiding or leaving the map invalidates both pending consent and in-flight callbacks',()=>{
  for(const end of ['hide','dispose']){
    const before=fixture();
    before.press();
    before[end]();
    before.choose();
    assert.equal(before.calls.length,0);
    const after=fixture();
    after.press();
    after.choose();
    after[end]();
    after.calls[0].ok({coords:{longitude:0,latitude:0}});
    after.calls[0].error({code:1});
    assert.deepEqual(after.moves,[]);
    assert.equal(after.dialogs.length,1);
    after.press();
    assert.equal(after.dialogs.length,end==='hide'?2:1);
  }
});
