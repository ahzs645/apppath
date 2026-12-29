// Equal labels are common in two scroll positions or in forms with
// a disabled submit button. Keep those states distinct during replay.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {decode} from 'fast-png';

const pairs=[['home','recent'],['samples','samples-scroll'],['all-samples','samples-end'],
  ['expanded-preview','preview-counter']];
export const counterpart=new Map(pairs.flatMap(([a,b])=>[
  ['uikit-'+a,'uikit-'+b],['uikit-'+b,'uikit-'+a]]));

export function checkControls(state,desired){
  const tree=desired.tree||'';
  if(typeof desired.query==='string')assert.equal(state.query,desired.query,'Unexpected search query');
  if(desired.selected==='Settings'){
    const pricing=desired.route?.at(-1)?.pricing??tree.includes('switch "Show pricing" [checked]');
    assert.equal(state.pricing,String(pricing),'Unexpected pricing');
  }
  if(tree.includes('button "Create"')){
    assert.equal(state.disabled,tree.includes('button "Create" [disabled]'),'Unexpected Create state');
    const values=Object.fromEntries([...tree.matchAll(/- textbox "(Binder Name|Description \(optional\))"(?:: (.*))?$/gm)]
      .map(([,name,value])=>[name,value||'']));
    // ariaSnapshot collapses whitespace. The original duplicate-name test
    // deliberately types extra spaces. Keep raw comparisons for new traces.
    const compact=fields=>Object.fromEntries(Object.entries(fields)
      .map(([key,value])=>[key,value.trim().replace(/\s+/g,' ')]));
    if(desired.fields)assert.deepEqual(state.fields,desired.fields,'Unexpected raw binder field values');
    assert.deepEqual(compact(state.fields),compact(values),'Unexpected binder field values');
  }
}

function distance(image,target){
  assert.equal(image.width,target.width);
  assert.equal(image.height,target.height);
  let changed=0,count=0;
  // Ignore the status bar's live clock. Allow a small tonal change across
  // engines. Decide by the closest real capture, not an exact RGB match.
  for(let y=60;y<image.height-25;y+=2)for(let x=0;x<image.width;x+=2){
    const i=(y*image.width+x)*image.channels,j=(y*image.width+x)*target.channels;
    const error=Math.max(...[0,1,2].map(k=>Math.abs(image.data[i+k]-target.data[j+k])));
    if(error>32)changed++;
    count++;
  }
  return +(changed/count).toFixed(5);
}
export function checkPosition(data,id,visits,folder){
  const image=decode(data);
  const other=counterpart.get(id);
  const compare=key=>{
    const ref=readFileSync(resolve(folder,'uikit',key+'.png'));
    assert.equal(createHash('sha256').update(ref).digest('hex'),visits.get(key).digest);
    return distance(image,decode(ref));
  };
  const correct=compare(id),alternate=compare(other);
  assert(correct<alternate,'Closer to '+other+' than '+id+' ('+alternate+' vs '+correct+')');
  return {correct,alternate,other};
}
