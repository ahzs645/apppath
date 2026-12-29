// node --test scripts/apps/research/walk/pg-coverage.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sourceSites, nativeGestures, compareSites } from './pg-coverage.js';

test('a nested sheet does not attribute its controls to the parent modal',()=>{
  const {panels,gestures}=sourceSites(`// <Modal><Button testID="decoy" /></Modal>
    const content=<Modal>
      <View testID="globe" onResponderMove={pan} onAccessibilityAction={zoom}/>
      <Sheet title={panel==='map'?'Map settings':'Gallery'}>
        <Button testID={'item-'+i}/>
        <Button testID="gallery-filter" modifiers={[onLongPressGesture(toggle)]}/>
      </Sheet>
    </Modal>`,'Modal.tsx');
  assert.equal(panels.length,2);
  assert.deepEqual(panels[0].ids,['globe']);
  assert.equal(panels[1].owner,panels[0].line);
  assert.deepEqual(panels[1].titles,['Gallery','Map settings']);
  assert.deepEqual(panels[1].ids,['gallery-filter']);
  assert.deepEqual(gestures.map(g=>g.events),[['onResponderMove','onAccessibilityAction'],['onLongPressGesture']]);
});

test('Maestro commands count declarations once and ignore comments and portrait restores',()=>{
  const commands=nativeGestures(`appId: demo
---
# - swipe:
- repeat:
    times: 3
    commands:
      - longPressOn:
          id: "map-scale"
- swipe:
    start: 25%,50%
    end: 75%,50%
- setOrientation: LANDSCAPE_LEFT
- setOrientation: PORTRAIT
- doubleTapOn:
    point: 50%,41%
`);
  assert.deepEqual(commands,[
    {line:7,command:'longPressOn',id:'map-scale'},
    {line:9,command:'swipe',start:'25%,50%',end:'75%,50%'},
    {line:12,command:'setOrientation',orientation:'LANDSCAPE_LEFT'},
    {line:14,command:'doubleTapOn',point:'50%,41%'}
  ]);
});

test('ignore stale captures, tolerate older logs and scope keyboard alternatives to the linked flow',()=>{
  const file='ios-scale-options.yaml';
  const declarations={
    panels:[{component:'Modal',ids:['globe']},{component:'Sheet',ids:['map-scale']}],
    gestures:[],commands:[{file,command:'longPressOn',id:'map-scale'},{file,command:'swipe'}]
  };
  const frame=(id,...controls)=>({screen:{id},controls,viewport:[402,874],sheet:['medium']});
  const walks={
    scale:{captures:[frame('a','map-scale')],events:[{action:'press',id:'map-scale',key:'ArrowDown'}]},
    other:{captures:[frame('b')],events:[{action:'tap',id:'map-scale'},{action:'pan'}]},
    legacy:{captures:[frame('c')]},
    failed:{error:{message:'timeout'},captures:[frame('old','globe')],events:[{action:'pan'}]}
  };
  const {summary,sites,native}=compareSites(declarations,walks,[{file,relatedFlows:['scale','failed']}]);
  assert.equal(summary.completed,3);
  assert.deepEqual(summary.withoutEventLog,['legacy']);
  assert.deepEqual(summary.detents,{medium:3});
  assert.deepEqual(sites.map(site=>site.possibleImages),[[],['a']]);
  assert.deepEqual(native.map(s=>s.alternatives),[['scale ArrowDown'],[]]);
  assert.deepEqual(native[0].related,['scale']);
});
