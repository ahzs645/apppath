import React from 'react';
import { createRoot } from 'react-dom/client';
import { WASI, File, OpenFile, ConsoleStdout } from '@bjorn3/browser_wasi_shim';
import {
  Sun,Zap,Leaf,Droplet,Flame,Star,Moon,Cloud,Settings,House,Folder,Layers,
  ChevronRight,Copy,DollarSign,CircleHelp,
} from 'lucide-react';
import css from './rune.css';

// A small HTML presenter for the SwiftUILinux scene protocol. The source
// defines label text, layout, initial state, IDs and all model mutations.
// No card names, quantities or test sequence are embedded in this presenter.
const symbols={
  'sun.max.fill':Sun,'bolt.fill':Zap,'leaf.fill':Leaf,'drop.fill':Droplet,
  'flame.fill':Flame,'star.fill':Star,'moon.fill':Moon,'cloud.fill':Cloud,
  'house.fill':House,'folder.fill':Folder,'gearshape.fill':Settings,
  'chevron.right':ChevronRight,'rectangle.stack.fill':Layers,
  'square.on.square':Copy,'dollarsign.circle.fill':DollarSign,
};
const color=c=>c && 'rgba('+[c.r,c.g,c.b].map(n=>Math.round(n*255)).join(',')+','+c.a+')';
const align={leading:'flex-start',center:'center',trailing:'flex-end',top:'flex-start',bottom:'flex-end'};
const frame=n=>n.mods.find(m=>m.type==='frame')||{};
function flexible(n){
  return frame(n).maxWidth>=100000 ||
    ((n.kind==='button'||n.kind==='hstack')&&n.children.some(flexible));
}
const edge={leading:'Left',trailing:'Right',top:'Top',bottom:'Bottom'};

function drawNode(node,parent,send,omitted){
  const {kind,id,props:p,mods,children}=node;
  const attrs={key:id,'data-view':kind};
  const style=attrs.style={};
  const classes=[kind];
  const box=frame(node);
  const foreground=mods.findLast(m=>m.type==='foreground')?.color;
  const labels=mods.filter(m=>m.type==='accessibilityLabel').map(m=>m.label);
  if(labels.length)attrs['aria-label']=labels[0];
  if(labels.length>1)attrs['aria-description']=labels.slice(1).join('. ');
  if(flexible(node))classes.push('flexible');
  if(foreground)style.color=color(foreground);
  for(const m of mods){
    switch(m.type){
      case 'frame':
        for(const key of ['height','width','minHeight','minWidth','maxHeight','maxWidth'])
          if(m[key]>0 && m[key]<100000)style[key]=m[key];
        if(m.alignment==='leading' && kind==='text')style.textAlign='left';
        break;
      case 'padding':
        for(const side of m.edges)
          style[(kind==='shape'?'margin':'padding')+edge[side]]=m.amount;
        break;
      case 'shadow': style.boxShadow=[m.x+'px',m.y+'px',m.blur+'px',color(m.color)].join(' ');break;
      case 'clipShape': case 'cornerRadius': style.borderRadius=m.radius;break;
      case 'border': style.border=m.width+'px solid '+color(m.color);break;
      case 'background': style.background=color(m.color);break;
      // Forwarded via the role, props or ancestor.
      case 'navigationTitle': case 'accessibilityLabel':case 'disabled':case 'foreground':break;
      default: omitted.add('modifier '+m.type);
    }
  }
  const elements=children.map(c=>drawNode(c,node,send,omitted));
  let tag='span';
  switch(kind){
    case 'navstack':
      style.backgroundColor=color(p.fill);
      if(p.title)elements.unshift(<h1 key="title" style={{color:color(p.color)}}>{p.title}</h1>);
      break;
    case 'text':
      style.fontWeight=p.fontWeight;
      style.fontSize=p.fontSize;
      style.color=color(foreground||p.color);
      if(p.monospacedDigit)style.fontVariantNumeric='tabular-nums';
      if(p.lineLimit===1)Object.assign(style,{whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'});
      if(box.maxWidth>=100000 && box.alignment!=='leading')style.textAlign='center';
      elements.push(p.text);
      break;
    case 'scroll':
      // The scene doesn't serialize the axis. A bounded horizontal strip
      // has a height and a single row, unlike the full-height lists.
      classes.push(box.height && children.length===1 && children[0].kind==='hstack'?'lateral':'vertical');
      break;
    case 'vstack': case 'hstack':
      style.gap=p.spacing;
      style.alignItems=align[p.alignment]||'center';
      if(kind==='hstack'&&children.some(n=>n.kind==='spacer'))style.width='100%';
      break;
    case 'symbol': {
      const Icon=symbols[p.systemName] || CircleHelp;
      if(!symbols[p.systemName])omitted.add('symbol '+p.systemName);
      const size=parent?.kind==='zstack' ? (frame(parent).height>=56?25:15) :
        p.systemName==='chevron.right'?15:22;
      attrs['aria-hidden']='true';
      elements.push(<Icon key="glyph" size={size} strokeWidth={2.1}/>);
      break;
    }
    case 'button':
      tag='button';
      attrs.type='button';
      attrs.disabled=p.disabled;
      attrs.onClick=()=>send({type:'tap',id});
      classes.push(p.buttonStyle);
      if(p.buttonStyle!=='plain')style.color=color(p.tint);
      break;
    case 'toggle':
      tag='button';attrs.type='button';attrs.role='switch';
      attrs.disabled=p.disabled;
      attrs['aria-checked']=p.isOn;
      attrs.onClick=()=>send({type:'setBool',id,value:!p.isOn});
      elements.push(p.text,<span key="switch" className="track" aria-hidden="true"/>);
      break;
    case 'shape':
      style.backgroundColor=color(p.fill);
      style.borderRadius=p.cornerRadius;
      attrs['aria-hidden']='true';
      break;
    case 'divider':
      if(p.color)style.backgroundColor=color(p.color);
      attrs['aria-hidden']='true';
      break;
    case 'zstack': case 'group': case 'spacer':break;
    default:omitted.add('node '+kind);
  }
  attrs.className=classes.join(' ');
  return React.createElement(tag,attrs,elements);
}

window.mountScene=async(host,route,bytes)=>{
  const styles=document.createElement('style');
  styles.textContent=css;
  document.head.append(styles);
  host.className='scene';
  const root=createRoot(host);
  const wasi=new WASI(['SceneLab'],[],[
    new OpenFile(new File([])),ConsoleStdout.lineBuffered(s=>console.debug(s)),ConsoleStdout.lineBuffered(s=>console.warn(s))
  ],{debug:false});
  const {instance}=await WebAssembly.instantiate(bytes,{wasi_snapshot_preview1:wasi.wasiImport});
  wasi.initialize(instance);
  const api=instance.exports;
  const decoder=new TextDecoder(),encoder=new TextEncoder();
  function send(event){
    const message=encoder.encode(JSON.stringify(event));
    if(message.length>8192)throw Error('Preview event too large');
    // Allocate before reading the buffer. WASM memory can grow inside Swift.
    const dst=api.sceneInput();
    new Uint8Array(api.memory.buffer,dst,message.length).set(message);
    display(api.sceneEvent(message.length));
  }
  function display(length){
    const start=api.sceneBytes();
    if(!length||!start)throw Error('No Swift scene');
    const scene=JSON.parse(decoder.decode(new Uint8Array(api.memory.buffer,start,length)));
    const omitted=new Set();
    root.render(drawNode(scene,null,send,omitted));
    host.dataset.omitted=Array.from(omitted).join(', ');
  }
  display(api.sceneStart(route==='cards'?1:0));
};
