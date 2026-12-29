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
  // The same scroll exposes the copy expander and the row actions.
  const copies=byId.get('release-binder-middle'),print=byId.get('release-card-print-row');
  if(copies&&print){
    const [left,right]=[copies,print].map(s=>s.events[s.after-1]);
    const expand=edge(copies.id,'out'),swipe=print.events[print.after];
    if(left?.from&&left.from===right?.from&&left.from!==a.state&&
       [left,right].every(e=>e.to===a.state&&e.action?.kind==='scroll'&&e.action.dy===407)&&
       expand?.action.icon==='chevron.down'&&swipe?.from===a.state&&
       swipe.to&&swipe.to!==a.state&&swipe.to!==expand.to&&swipe.action?.kind==='drag'&&
       swipe.action.x2>swipe.action.x&&swipe.action.y2===swipe.action.y)
      return 'Expand copies or swipe Lightning Bolt from the same binder position';
  }
  // A new binder and a populated binder open the same blank search form.
  const first=byId.get('project-binder-first-card'),again=byId.get('project-binder-add-again');
  if(first&&again){
    const empty=edge(first.id,'in'),plus=edge(again.id,'in');
    const query=s=>{
      const tap=edge(s.id,'out'),input=s.events[s.after+1];
      if(tap?.action.label==='Search for cards...'&&input?.from===tap.to&&input.action?.kind==='input')
        return input.action.value;
    };
    if(empty?.action.label==='Add Your First Card'&&plus?.action.x===357&&plus.action.y===84&&
       empty.from!==plus.from&&query(first)==='Lotus'&&query(again)==='NoSuchCard')
      return 'Add the first card or search for another card after adding Black Lotus';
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
