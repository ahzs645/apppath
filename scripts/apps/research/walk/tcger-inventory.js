// Lightweight progress while walking. Only tcger-check.js validates PNGs,
// connected event sequences and the compiled launch recipes.
export function complete(s){
  const start=s?.events?.[0]?.from||Object.keys(s?.nodes||{})[0];
  return !!(s?.ok&&!s.blocked?.length&&!s.errors?.length&&!s.pageErrors?.length&&
    s.nodes?.[start]?.titles?.includes('Dashboard')&&s.stops?.length&&
    s.stops.length===s.captures?.length&&s.stops.length===s.rows?.length&&
    !missingBackdrop(s)&&
    (s.discovery||[]).every(hit=>observedLink(s,hit))&&
    (s.metrics||[]).every(item=>observedMetric(s,item))&&
    s.captures.every(c=>Array.isArray(c.absent)&&c.expected?.length&&
      c.expected.every(t=>!/^\/.+\/$/.test(t))&&(!c.sheet||c.sheet.settled)));
}

// Popup rows should keep their titles even when the toolbar that opens
// them deliberately displays icons alone. Flag older icon-only captures for
// another pass on the corrected renderer. Never apply this to the bar itself.
const menuTitles={
  'release-wishlist-tools':'Add one or more sets',
  'release-set-menu':'Track this set in a wishlist',
  'release-scanner-mode':'Binder',
  'project-wishlist-tools':'Add one or more sets',
  'project-codes-options':'Add Codes Manually',
  'project-codes-menu':'Mark As',
  'project-collections-sort':'Last Opened',
};
export const missingMenuLabels=s=>(s?.captures||[]).filter(c=>menuTitles[c.id]&&
    !c.expected?.includes(menuTitles[c.id])).map(c=>c.id);
export const needsRun=s=>!complete(s)||!!s.missing?.length||!!missingMenuLabels(s).length;

// The scanner keeps a sample image behind the options and sharing panels.
// A settings screen or a permission notice alone does not use this surface.
export const sampleCameraSession=(mode,name)=>name==='scanner'||name==='setScanner'||
  mode==='project'&&['scanOptions','scanModes','sharedSession','binderRescan'].includes(name);

// Old traces include the total image count and a de-duplicated list of
// symbols. An equal count proves no camera image was drawn on entry.
// New walks check the actual surface identifier at each capture.
export function missingBackdrop(s){
  const first=s?.captures?.[0];
  if(!first?.id?.startsWith('project-scanner')||first.camera)return false;
  const screen=s.nodes?.[s.events?.[0]?.to];
  return !!(screen?.titles?.includes('No games')&&screen.candidates&&screen.icons===screen.candidates.length);
}

export function observedLink(s,hit){
  return !!(hit.opened&&hit.returned&&s.events?.some(({action:a,changed})=>
    changed&&a.kind==='tap'&&a.label===hit.label&&a.x===hit.x&&a.y===hit.y));
}

// Check both events in a discovered round trip. A changed control
// alone could be a highlight or a transient selection.
export function observedMetric(s,item){
  const events=s.events||[];
  const i=events.findIndex(e=>e.changed&&e.from===item.from&&e.action.kind==='tap'&&
    e.action.label===item.label&&e.action.x===item.x&&e.action.y===item.y);
  if(i<0||!item.returned||events[i].to!==item.to)return false;
  const back=events.slice(i+1).find(e=>e.action.kind==='tap');
  return !!(back?.from===item.to&&back.action.label==='Home'&&back.changed&&back.to===item.from);
}

// A valid trace can have an uncaptured intermediate state. Check that
// every observed overview link has both endpoints in the actual Tap map.
export function linkedMetric(points,mode,item){
  const home=mode+'-dashboard';
  const link=points[home]?.find(p=>p.x===item.x&&p.y===item.y&&p.label===item.label);
  return !!link&&!!points[link.to]?.some(p=>p.to===home&&p.label==='Home');
}

export function inventory(sessions,order){
  const groups=Object.fromEntries(order.map(name=>{
    const s=sessions?.[name];
    const menus=missingMenuLabels(s);
    const status=!s?'pending':!complete(s)?'retry':s.missing?.length?'icons':menus.length?'labels':'ok';
    return [name,{status,stops:s?.stops?.length||0,screens:s?.captures?.map(c=>c.id)||[],
      actions:s?.events?.filter(e=>e.action.kind!=='settle').length||0,
      ...(s?.discovery?.length?{links:s.discovery.filter(h=>observedLink(s,h)).map(h=>h.label)}:{}),
      ...(s?.metrics?.length?{metrics:s.metrics.filter(m=>observedMetric(s,m)).map(m=>m.label)}:{}),
      ...(s?.missing?.length?{missing:s.missing}:{}),
      ...(menus.length?{menus}:{}),
      ...(s?.errors?.length?{error:s.errors[0]}:missingBackdrop(s)?{error:'Missing sample camera surface'}:{})}];
  }));
  const finished=Object.values(groups).filter(g=>g.status==='ok'||g.status==='icons'||g.status==='labels');
  return {completed:finished.length,total:order.length,
    actions:finished.reduce((n,g)=>n+g.actions,0),links:finished.reduce((n,g)=>n+(g.links?.length||0),0),
    metrics:finished.reduce((n,g)=>n+(g.metrics?.length||0),0),
    screens:finished.reduce((n,g)=>n+g.stops,0),missing:[...new Set(finished.flatMap(g=>g.missing||[]))],
    menus:finished.flatMap(g=>g.menus||[]),groups};
}
