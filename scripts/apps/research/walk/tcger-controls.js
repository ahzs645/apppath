// SwiftAnywhere exposes the runtime's own flat accessibility snapshot.
// https://github.com/Lxvi101/SwiftAnywhere/blob/70c40d055e85db2cb2459d63764b44d466576cdc/Sources/SwiftUI/Runtime/WebHost.swift#L280-L285
// https://github.com/Lxvi101/SwiftAnywhere/blob/70c40d055e85db2cb2459d63764b44d466576cdc/Sources/SwiftUI/Runtime/Runtime.swift#L382-L454
// Read only. A role alone does not prove the control is enabled, hittable
// or a route to a different screen.
export function readControls(api=globalThis.__sc?.debug){
  if(typeof api?.ax!=='function')return null;
  const rows=JSON.parse(api.ax());
  // The stock SDK exports no identifiers. The local override preserves
  // separate identifiers for an element and its containers. Keep only
  // TCGer's known test namespaces and never collect editable values.
  const testID=s=>typeof s==='string'&&
    /^(?:nav|feature|action|option|status|input|grading|displayCurrency)\.[a-zA-Z][a-zA-Z0-9.]{0,87}$/.test(s)&&
    !/\d{8}/.test(s);
  return Array.isArray(rows)?rows.map(({label,t,f,identifier,identifierPath})=>{
    const data={label,t,f};
    if(testID(identifier))data.identifier=identifier;
    const ancestors=Array.isArray(identifierPath)?
      [...new Set(identifierPath.filter(id=>id!==identifier&&testID(id)))]:[];
    if(ancestors.length)data.ancestorIdentifiers=ancestors;
    return data;
  }):null;
}

const allowedRoles=/^(button|link|toggle|adjustable|search|searchField|textField|tab|tabButton|menu|picker|switch|segmentedControl)$/i;
const safeLabel=s=>typeof s==='string'&&s.length>0&&s.length<=180&&!/@|(?:https?|tcger):|\d{8,}/i.test(s);
const inside=([x,y,w,h],px,py)=>px>=x-1&&px<=x+w+1&&py>=y-1&&py<=y+h+1;
const sameText=(title,text)=>title===text||title.split(', ').includes(text);
export function visibleControls(rows,state,layout){
  if(!Array.isArray(rows))return null;
  const [w,h]=state.device,top=state.sheetY||0,bottom=h-(state.keyboard||0);
  const foreground=(x,y,i)=>i>=(state.front||0)&&x>=0&&x<w&&y>top&&y<bottom;
  const controls=[],seen=new Set(),roles={};
  const frames=layout?.frames&&new Set(layout.frames);
  for(const {label,t=[],f,identifier,ancestorIdentifiers} of rows){
    if(!Array.isArray(t))continue;
    for(const role of t)roles[role]=(roles[role]||0)+1;
    if(!safeLabel(label)||!Array.isArray(f)||f.length!==4||!f.every(Number.isFinite))continue;
    const [x,y,rw,rh]=f;
    if(rw<=0||rh<=0||!foreground(x+rw/2,y+rh/2,state.front||0))continue;
    // MenuPopupNode publishes the entire row as its AX hit area, while
    // tree(true) uses the narrower title frame. Accept only the title
    // actually painted inside that frame on the topmost menu.
    const fullRow=frames&&!frames.has(f.map(Math.round).join(','));
    const title=fullRow&&layout.menuTitles?.find(([l,top,w,h])=>
      w>0&&h>0&&l>=x-1&&l+w<=x+rw+1&&Math.abs(top+h/2-(y+rh/2))<=1);
    if(fullRow&&!title)continue;
    if(t.some(k=>/disabled|notEnabled/i.test(k)))continue;
    const role=t.find(k=>allowedRoles.test(k));
    // Explicit accessibility labels on image buttons sometimes lack
    // traits. Treat these as annotations until the control is reviewed.
    if(!role&&t.length)continue;
    // A scrolling list extends behind a floating tab bar. Match the
    // foreground title and symbol in paint order, not the covered card.
    let line=state.texts.findLast(([str,lx,ly,lw,i])=>safeLabel(str)&&sameText(label,str)&&
      foreground(lx+lw/2,ly-5,i)&&inside(f,lx+lw/2,ly-5)&&(!title||inside(title,lx+lw/2,ly-5)));
    if(title&&!line)continue;
    // The Release accessibility label can contain only the numeric value.
    // Prefer its visible heading only when the button also owns the
    // corresponding symbol. This keeps both Swift builds' traces readable.
    if(role==='button'&&line&&!title&&!state.front&&!state.keyboard&&
      /^(?:(?:US)?\$)?\d[\d,.]*$/.test(line[0])&&
      state.labels?.includes('Dashboard')&&state.labels.includes('Overview')){
      const matches=state.texts.filter(([name,lx,ly,lw,i])=>metrics.has(name)&&
        ly<line[2]&&foreground(lx+lw/2,ly-5,i)&&inside(f,lx+lw/2,ly-5)&&
        state.icons.some(([src,cx,cy,j])=>src==='symbol:'+metrics.get(name)&&
          foreground(cx,cy,j)&&inside(f,cx,cy)&&cx<lx&&lx-cx<=40&&Math.abs(cy-(ly-5))<12));
      if(matches.length===1)line=matches[0];
    }
    // A single AX element can wrap several toolbar children. Do not
    // assign its distant Add symbol to an adjacent Select or Edit title.
    const symbol=state.icons.findLast(([src,cx,cy,i])=>src.startsWith('symbol:')&&
      foreground(cx,cy,i)&&inside(f,cx,cy)&&
      (line?Math.abs(cy-(line[2]-5))<34&&cx>=line[1]-60&&cx<=line[1]+line[3]+40:
        Math.abs(cx-(x+rw/2))<9&&Math.abs(cy-(y+rh/2))<12));
    if(!line&&!symbol)continue;
    const target={label:line?.[0]||label,role:role||'annotation',frame:f.map(Math.round),
      ...(identifier?{identifier}:{}),...(ancestorIdentifiers?.length?{ancestorIdentifiers}:{}),
      ...(line?{text:line[0]}:{}),...(symbol?{icon:symbol[0].slice(7)}:{})};
    const key=JSON.stringify(target);
    if(!seen.has(key))controls.push(target);
    seen.add(key);
  }
  return {rows:rows.length,roles,controls:distinctTargets(controls)};
}

// The sheet toolbar may cover a tab at nearly the same point. In older
// snapshots that tab's title and the toolbar icon could be conflated.
// Suppress the larger icon-only frame when a tighter control owns it.
function distinctTargets(controls){
  return controls.filter(c=>{
    if(c.text||!c.icon)return true;
    const [x,y,w,h]=c.frame;
    return !controls.some(d=>{
      if(c===d||d.icon!==c.icon)return false;
      const [a,b,r,s]=d.frame;
      return r*s<w*h&&a<x+w&&a+r>x&&b<y+h&&b+s>y;
    });
  });
}

// Match only a recorded action from the same observed state, preserving
// the difference between candidate labels, taps and changed displays.
export function controlAudit(controls,events){
  const outcome=trials=>!trials.length?'untried':trials.some(e=>e.changed)?'changed':'unchanged';
  return distinctTargets(controls).map(target=>{
    const hits=events.filter(({action:a})=>a.kind==='tap'&&inside(target.frame,a.x,a.y)&&
      (!a.label||a.label===target.text)&&(!a.icon||a.icon===target.icon));
    // Long presses and ordinary taps can open different presentations
    // at the very same point. Keep the old status field for taps only.
    const status=outcome(hits.filter(e=>!e.action.hold));
    const longPress=outcome(hits.filter(e=>e.action.hold>0));
    return {...target,status,longPress};
  });
}

// The SDK's Figcraft export uses debug.typeNames(true) and tree(true).
// https://github.com/Lxvi101/SwiftAnywhere/blob/70c40d055e85db2cb2459d63764b44d466576cdc/Tools/sc/web/figcraft-extract.js#L490-L501
// Leave navigation and state alone. Observe ordinary user-driven frames
// between captures. A mounted view may still be behind another sheet.
export function beginNames(){
  const api=globalThis.__sc?.debug;
  if(typeof api?.typeNames!=='function'||typeof api.tree!=='function')return false;
  api.typeNames(true);
  api.frame?.(false);
  return true;
}
export function readLayout(root){
  if(!root){
    const api=globalThis.__sc?.debug;
    if(typeof api?.tree!=='function')return null;
    root=JSON.parse(api.tree(true));
  }
  if(!root)return null;
  // Runtime.swift places content first and hosted overlays afterwards.
  // Only a frame belonging to the last layout can corroborate an AX row.
  const overlays=root.k==='_SCRootNode'&&root.c?.length>1?root.c.length-1:0;
  const mounted=new Set(),front=new Set(),frames=new Set(),menuTitles=[];
  const last=overlays?root.c.at(-1):root;
  const walk=(node,active)=>{
    if(!node)return;
    active=active||node===last;
    if(node.t&&/^[A-Za-z][A-Za-z0-9_]{0,90}$/.test(node.t)){
      mounted.add(node.t);
      if(active)front.add(node.t);
    }
    if(overlays&&active&&node.f?.length===4)frames.add(node.f.map(Math.round).join(','));
    if(overlays&&active&&node.k==='MenuPopupNode'){
      for(const title of node.c||[])if(title.k==='_SCAXWrapperNode'&&title.f?.length===4)
        menuTitles.push(title.f);
    }
    node.c?.forEach(child=>walk(child,active));
  };
  walk(root,false);
  return {overlays,mounted:[...mounted].sort(),front:[...front].sort(),
    frames:overlays?[...frames]:null,menuTitles};
}

// On screens that host UIKit, keep only the classes of drawn views.
// Neither user text nor raw view paths are needed for this inventory.
export function readUIKitNames(){
  const api=globalThis.__sc?.debug;
  if(typeof api?.uikit!=='function')return null;
  const rows=JSON.parse(api.uikit());
  if(!Array.isArray(rows))return null;
  return [...new Set(rows.filter(r=>!r.h&&r.f?.[2]>0&&r.f[3]>0&&
    /^[A-Za-z][A-Za-z0-9_]{0,90}$/.test(r.c)).map(r=>r.c))].sort();
}

// The display list requests text weights. SwiftAnywhere remaps those
// weights before it reaches Canvas. Re-run the same text layout code with
// a detached context and a receiver of our own, leaving the live renderer,
// DOM and navigation untouched. Sample only known Dashboard headings.
// https://github.com/Lxvi101/SwiftAnywhere/blob/70c40d055e85db2cb2459d63764b44d466576cdc/Runtime/web/renderer.js#L496-L565
export function dashboardTypography(host=globalThis.__scHost,doc=globalThis.document){
  const {renderer}=host||{};
  if(typeof renderer?._textOp!=='function')return null;
  const ops=renderer._backdropList?.ops||host.list?.ops||[];
  const names=new Set(['Dashboard','Overview','BINDERS','UNIQUE CARDS','TOTAL COPIES',
    'EST. VALUE','Recent Binders','Favorites Binder','Trade Binder','Collections']);
  const ctx=doc.createElement('canvas').getContext('2d');
  if(!ctx)return null;
  const samples=[],probe=Object.create(renderer);
  for(const op of ops){
    if(op.op!=='text'||op.lines?.length!==1||op.runs?.length||!names.has(op.lines[0].s))continue;
    const line=op.lines[0];
    probe._fillSnapped=(c,text,x,y,font,tracking)=>{
      if(text!==line.s||!Number.isFinite(line.w))return;
      const css=c.font.split(',')[0],spacing=c.letterSpacing;
      const measured=c.measureText(text).width;
      c.save();
      c.font=css.replace(/["']SF Pro["']/,'sans-serif');
      const generic=c.measureText(text).width;
      c.restore();
      const rounded=n=>Math.round(n*1000)/1000;
      samples.push({title:text,requested:op.font,css,spacing,tracking,
        measured:rounded(measured),layout:line.w,generic:rounded(generic),
        layoutError:rounded(Math.abs(measured-line.w))});
    };
    probe._textOp(ctx,op);
  }
  const loaded=[...doc.fonts].filter(f=>f.status==='loaded'&&f.family.replace(/['"]/g,'')==='SF Pro')
    .map(f=>({weight:f.weight,style:f.style}));
  return {loaded,samples};
}

// The four stats use the same onOpenCollections callback in both pinned
// DashboardView.swift revisions. Discover which ones exist in this sample
// and their actual geometry. No other AX row gains tap permission here.
const metrics=new Map([
  ['BINDERS','folder.fill'],
  ['UNIQUE CARDS','rectangle.stack.fill'],
  ['TOTAL COPIES','square.on.square'],
  ['EST. VALUE','dollarsign.circle.fill'],
]);
export function dashboardTargets(snapshot,state){
  if(!state.labels.includes('Dashboard')||!state.labels.includes('Overview')||state.front||state.keyboard)return [];
  return (snapshot?.controls||[]).flatMap(item=>{
    if(!item.text||item.role!=='button'||metrics.get(item.text.toUpperCase())!==item.icon||!item.icon)return [];
    const line=state.texts.find(([str,x,y,w])=>str===item.text&&inside(item.frame,x+w/2,y-5));
    if(!line)return [];
    return [{label:item.text,icon:item.icon,x:Math.round(line[1]+line[3]/2),y:line[2]-5}];
  });
}

export async function visitMetrics({snapshot,ready,signature,tap,textTap,anchor,captureTarget}){
  const visited=[];
  // Re-read the current tree after every return. Never reuse a stale point
  // from a previous frame, and never infer a destination solely from a role.
  for(let i=0;i<metrics.size;i++){
    const {state,controls}=await snapshot();
    if(signature(state)!==anchor)throw Error('Dashboard changed before metric discovery');
    const next=dashboardTargets(controls,state).find(c=>!visited.some(t=>t.label===c.label));
    if(!next)break;
    const {label,x,y}=next;
    await tap(x,y,1100,{label,n:0,offsetX:0,offsetY:-5});
    const opened=await ready(['Binders','Search binders','Favorites Binder','Trade Binder'],['Dashboard']);
    const target=signature(opened);
    if(target===anchor)throw Error('Dashboard metric did not open Collections');
    // All four buttons normally open the same Binders list. One witnessed
    // destination is sufficient for the Tap map, even across sessions.
    if(captureTarget&&!visited.some(t=>t.to===target))await captureTarget(next,target,visited);
    await textTap('Home');
    const returned=await ready(['Dashboard','Overview','Favorites Binder','Trade Binder'],['Search binders']);
    if(signature(returned)!==anchor)throw Error('Home did not restore the original Dashboard');
    visited.push({...next,from:anchor,to:target,returned:true});
  }
  if(!visited.length)throw Error('No visible Dashboard metric buttons');
  return visited;
}
