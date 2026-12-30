import React, {useState} from 'react';
import {createPortal} from 'react-dom';
import {StyleSheet} from 'react-native-web';

// Portals keep the parent's JavaScript realm. Components which measure
// a WebView or draw to a canvas need their own viewport and document.
const WidgetWindow=React.createContext(null);
export function useDOMWindow() {
  return React.useContext(WidgetWindow) || window;
}

// An Expo 'use dom' file normally owns a WebView. Mount its React elements
// into a separate document sized by the caller's DOMProps. In particular,
// document-wide media styles and position:fixed must stay within the widget.
// Only our empty markup goes into srcDoc. Never accept a URL or markup from
// the project's data here. The separate online-document host handles links.
const blank = '<!doctype html><html lang="en"><meta charset="utf-8"><style>html,body,#root{height:100%;width:100%;margin:0}html{font:15px system-ui}*{box-sizing:border-box}</style><body><div id="root"></div></body></html>';
// Chromium shows canvas fallback content in a document whose sandbox
// disables scripting. getImageData() can still return a perfect image there.
// Only trusted, compiled canvas widgets use this fixed document. Permit the
// canvas element and block actual scripts (including inline event handlers)
// with CSP. React and the renderer continue to run in the parent. Never use
// this policy for StoryDOM, a remote document, or user-supplied HTML.
const canvasWidgets=new Set(['TerrainDOM','WheelDOM','FacilityDOM','IndoorDOM','SkiRide','SceneDOM']);
const canvasPage=blank.replace('<style>',`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; base-uri 'none'; form-action 'none'; style-src 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data: blob:"><style>`);

export function isolateWidget(Widget, name, styles) {
  if (PEACH) return Widget;
  const canvas=canvasWidgets.has(name);
  function EmbeddedWidget(props) {
    const [target,setTarget]=useState(null);
    const dom=props.dom || {};
    const css=StyleSheet.flatten(dom.style) || {};
    const onLoad=(event)=>{
      const doc=event.currentTarget.contentDocument;
      if(!doc||doc.URL!=='about:srcdoc')return;
      if(styles&&!doc.querySelector('style[data-widget]')){
        const style=doc.createElement('style');
        style.dataset.widget=name;
        style.textContent=styles;
        doc.head.append(style);
      }
      window.AppPathDevice?.settings?.adopt(doc.defaultView);
      window.AppPathFont?.styleWidget(doc);
      if(dom.scrollEnabled===false)doc.documentElement.style.overflow='hidden';
      setTarget(doc.getElementById('root'));
    };
    return <>
      <iframe title={props.item?.label || name.replace(/DOM$/,'').replace(/([a-z])([A-Z])/g,'$1 $2')}
        data-widget={name} referrerPolicy="no-referrer"
        sandbox={canvas?'allow-same-origin allow-scripts':'allow-same-origin'}
        style={{border:0,display:'block',minWidth:0,minHeight:0,width:'100%',...css}}
        srcDoc={canvas?canvasPage:blank} onLoad={onLoad}/>
      {target && createPortal(<WidgetWindow.Provider value={target.ownerDocument.defaultView}>
        <Widget {...props} />
      </WidgetWindow.Provider>,target)}
    </>;
  }
  EmbeddedWidget.displayName = 'ExpoDOM('+name+')';
  return EmbeddedWidget;
}
