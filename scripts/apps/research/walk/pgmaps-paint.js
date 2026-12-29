// Record the face Chromium actually used for a visible row of text.
// FontFace readiness and a CSS family list alone cannot rule out fallback.
// Only font names and layout metrics are kept, never font data or page text.
export async function inspectTextPaint(page,menu){
  const {selector,...metrics}=await page.evaluate(menu=>{
    const host=menu?'dialog[open].ap-choice-host .ap-choice-list':'body';
    const panel=document.querySelector(host);
    if(!panel)return {unavailable:'No menu is open'};
    const active=document.activeElement;
    const root=menu&&panel.contains(active)?active:panel;
    const texts=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    let el;
    for(let node;node=texts.nextNode();){
      if(!node.data.trim()||node.parentElement.closest('svg,style,script,noscript,canvas,[aria-hidden=true]'))continue;
      if(!menu&&!/[a-z]{3}/i.test(node.data))continue;
      const range=document.createRange();
      range.selectNodeContents(node);
      // Skip clipped rows in the list, the clock, and covered map labels.
      if(![...range.getClientRects()].some(b=>{
        const x=(Math.max(0,b.left)+Math.min(innerWidth,b.right))/2;
        const y=(Math.max(0,b.top)+Math.min(innerHeight,b.bottom))/2;
        if(!b.width||!b.height||x<0||y<0||x>=innerWidth||y>=innerHeight)return false;
        const hit=document.elementFromPoint(x,y);
        return hit&&(node.parentElement.contains(hit)||hit.contains(node.parentElement));
      }))continue;
      el=node.parentElement;
      break;
    }
    if(!el)return {unavailable:'No visible text node'};
    const path=[];
    for(let n=el;n!==panel;n=n.parentElement){
      path.unshift(':nth-child('+([...n.parentElement.children].indexOf(n)+1)+')');
    }
    const style=getComputedStyle(el),glass=menu?getComputedStyle(panel):undefined;
    return {
      selector:[host,...path].join(' > '),
      family:style.fontFamily,size:style.fontSize,weight:style.fontWeight,
      tracking:style.letterSpacing,lineHeight:style.lineHeight,
      ...(glass?{material:panel.dataset.iosMaterial,radius:glass.borderRadius,
        panelPixels:[panel.offsetWidth,panel.offsetHeight],
        backdrop:glass.backdropFilter,sampled:panel.dataset.iosSampled==='true'}:{})
    };
  },menu);
  if(!selector)return metrics;
  const session=await page.context().newCDPSession(page);
  try{
    await session.send('DOM.enable');
    await session.send('CSS.enable');
    const {root}=await session.send('DOM.getDocument',{depth:0});
    const {nodeId}=await session.send('DOM.querySelector',{nodeId:root.nodeId,selector});
    if(!nodeId)return {...metrics,unavailable:'Row changed before font inspection'};
    const {fonts}=await session.send('CSS.getPlatformFontsForNode',{nodeId});
    return {...metrics,fonts:fonts.filter(font=>font.glyphCount>0)};
  }finally{
    await session.detach();
  }
}

// Inspect pixels from the actual phone PNG, independent of whether a
// widget's sandbox lets JavaScript read its own internal canvas.
export async function inspectCanvas(page,bytes,region){
  const frame=await region.boundingBox();
  if(!frame||frame.width<160||frame.height<160)throw Error('No visible canvas frame');
  return page.evaluate(async({image,frame})=>{
    const source=new Image();
    source.src='data:image/png;base64,'+image;
    await source.decode();
    const canvas=document.createElement('canvas');
    canvas.width=source.width;
    canvas.height=source.height;
    const ctx=canvas.getContext('2d');
    ctx.drawImage(source,0,0);
    const {x,y,width,height}=frame;
    if(x<0||y<0||x+width>canvas.width+1||y+height>canvas.height+1)throw Error('Canvas outside screenshot');
    const {data}=ctx.getImageData(x,y,width,height);
    let coloured=0,dominant=0;
    const hues=new Set(),colours=new Map();
    for(let i=0;i<data.length;i+=4){
      const r=data[i],g=data[i+1],b=data[i+2];
      const rgb=(r<<16)+(g<<8)+b;
      const count=(colours.get(rgb)||0)+1;
      colours.set(rgb,count);
      dominant=Math.max(count,dominant);
      const high=Math.max(r,g,b),delta=high-Math.min(r,g,b);
      if(delta<45)continue;
      const hue=high===r?(g-b)/delta:high===g?(b-r)/delta+2:(r-g)/delta+4;
      hues.add(Math.round(hue*2+12)%12);
      coloured++;
    }
    return {rect:[x,y,width,height],fraction:4*coloured/data.length,hueBins:hues.size,
      colours:colours.size,dominant:4*dominant/data.length};
  },{image:bytes.toString('base64'),frame});
}

// SceneView uses opaque blue sky above a shaded WebGL terrain mesh.
// The DOM marker alone can appear over a blank canvas and deceive a
// selector check. Require variation over part of the actual phone PNG.
export function paintedScene({colours,dominant}){
  return colours>=100&&dominant<.95;
}
