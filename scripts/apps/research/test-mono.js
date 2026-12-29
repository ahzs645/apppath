import assert from 'node:assert/strict';
import test from 'node:test';
import {appPathFont} from './mono.js';

function fixture(installed=[]){
 const added=[],requested=[];
 class Face{
  constructor(family,source,desc){ Object.assign(this,{family,source,...desc}); }
  async load(){
   requested.push(this.source);
   if(!this.source.startsWith('url(')&&!installed.some(n=>this.source.includes('local("'+n+'")')))
      throw Error('Local font unavailable');
   return this;
  }
 }
 const doc={fonts:{add:f=>added.push(f)},documentElement:{dataset:{}}};
 const request=(family='SF Mono',style='normal')=>appPathFont(family,'fonts/mono.woff2',
   {style,weight:'100 800',display:'block'},Face,doc);
 return {request,added,requested,meta:doc.documentElement.dataset};
}

test('leave the primary face and its variable weights unchanged',async()=>{
 const {request,requested,meta}=fixture(['SF Mono']);
 const f=await request('SF Pro');
 assert.deepEqual(requested,['url("fonts/mono.woff2")']);
 assert.equal(f.weight,'100 800');
 assert.deepEqual(meta,{});
});
test('local SF Mono loads installed weights independently without fetching a font',async()=>{
 const {request,requested,added,meta}=fixture(['SF Mono','SF Mono Medium','SFMono-Semibold','SFMono-Bold']);
 assert.equal((await request()).weight,'400');
 assert.deepEqual(added.map(f=>f.weight),['500','600','700']);
 assert(requested.every(s=>s.startsWith('local(')));
 assert.equal(meta.monoFace,'SF Mono');
});
test('unavailable local font falls back without confusing italic and upright',async()=>{
 const {request,added,meta}=fixture(['SFMono-Italic','SF Mono Bold Italic']);
 assert.equal((await request()).source,'url("fonts/mono.woff2")');
 assert.equal((await request('SF Mono','italic')).style,'italic');
 assert.deepEqual(added.map(f=>f.weight),['700']);
 assert.deepEqual(meta,{monoFace:'JetBrains Mono',monoItalicFace:'SF Mono'});
});
