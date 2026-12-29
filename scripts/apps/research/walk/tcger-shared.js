// Keep route evidence for a reused screen. Only a reviewed fork or return
// with its exact state and the expected actions may share a body image.
export function sharedRoute(a,b){
  if(!a?.state||a.state!==b?.state||a.id===b.id)return;
  const byId=new Map([a,b].map(stop=>[stop.id,stop]));
  const edge=(id,direction)=>{
    const stop=byId.get(id);
    if(!stop)return;
    const {events,after,state}=stop;
    const e=direction==='in'?events[after-1]:events[after];
    if(e?.action?.kind==='tap'&&e.from!==e.to&&
       (direction==='in'?e.to:e.from)===state)return e;
  };
  const filters=edge('release-search','out'),magic=edge('release-search-start','out');
  if(filters?.action.label==='Filters'&&magic?.action.label==='Magic'&&filters.to!==magic.to){
    const f=edge('release-search','in'),m=edge('release-search-start','in');
    if(f&&m&&f.from===m.from&&f.action.x===m.action.x&&f.action.y===m.action.y)
      return 'Filters and Magic from Home search';
  }
  const returns=id=>{
    const stop=byId.get(id);
    if(!stop)return;
    const before=edge(id,'in'),done=edge(id,'out');
    if(before?.action.label!=='Card Details'||done?.action.label!=='Done')return;
    const hold=stop.events[stop.after-2];
    if(hold?.action?.kind!=='tap'||hold.action.hold!==750||
       hold.to!==before.from||hold.from!==done.to)return;
    return done.to;
  };
  const owned=returns('project-owned-details'),catalog=returns('project-catalog-details');
  if(owned&&catalog&&owned!==catalog)return 'Done restores the originating search list';
}
