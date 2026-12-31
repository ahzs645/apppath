import React, { useMemo, useState } from 'react';
import {
  View,
  Text as SystemText,
  ScrollView,
  TextInput,
  Switch,
  Pressable,
  ActivityIndicator,
  Modal,
} from 'react-native-web';
import { SymbolView } from './icons.jsx';
import { MapSheet, SheetPaper, SheetRaised, SheetScale, SheetSearch, SheetSurface, SheetTint } from './controls/sheet.jsx';
import { SimulatorTabs } from './controls/simulator.jsx';
import { MapBar } from './controls/tabs.jsx';
import { BackAction, PageStack, PushedPage } from './controls/navigation.jsx';
import { letterSpacing } from './controls/typography.js';
import { Range, Segments, Toggle } from './controls/form.jsx';
import { AnchoredMenu, ChoiceMenu } from './controls/picker.jsx';

// An older cached Wasm host and the other renderers retain the original controls.
const adaptive = !PEACH && !!window.appPathUIKit?.mapTabs && !!window.appPathUIKit?.detentHeight &&
  new URLSearchParams(location.search).get('controls') !== 'classic';
const darkMode = !PEACH && matchMedia('(prefers-color-scheme: dark)');
const systemThemes = [
  {ink:'#000',note:'#68686d',fill:'#fff',group:'#f2f2f7',placeholder:'#77777e',field:'#7676801f',segment:'#fff',accent:'#007aff'},
  {ink:'#fff',note:'#aeaeb2',fill:'#1c1c1e',group:'#000',placeholder:'#bcbcc3',field:'#76768048',segment:'#636366',accent:'#57aeff'},
];
function listenAppearance(listener) {
  if(!darkMode)return ()=>{};
  darkMode.addEventListener('change',listener);
  return ()=>darkMode.removeEventListener('change',listener);
}
// What lies above the page: iOS lights the greys of a sheet one step.
const raisedTheme={...systemThemes[1],fill:'#2c2c2e',group:'#1c1c1e'};
function usePalette() {
  if(!adaptive)return systemThemes[0];
  const raised=React.useContext(SheetRaised);
  const dark=React.useSyncExternalStore(listenAppearance,()=>document.documentElement.dataset.storeView
    ? document.documentElement.dataset.appearance==='dark' : darkMode.matches);
  return dark && raised ? raisedTheme : systemThemes[Number(dark)];
}
function Text({style,...props}){
  const palette=usePalette();
  const inset=React.useContext(SheetScale)<1;
  const heading=inset && props.dataSet?.iosHeading;
  const bar=React.useContext(ToolbarContext);
  // iOS keeps the text of a bar at its usual size.
  return <SystemText allowFontScaling={bar?false:undefined} {...props} style={adaptive ? [{color:palette.ink,fontSize:17},style,
    heading && {fontSize:17,fontWeight:'500'},inset && bar && {fontWeight:'600'}]:style}/>;
}
const ToolbarContext=React.createContext(false);
// The capsule around the buttons is the glass, so they have none of their own.
const BarGroup=React.createContext(false);
export function Glass({ style, children, tintColor, glassEffectStyle, isInteractive }) {
  return (
    <View
      testID={glassEffectStyle === 'clear' ? 'glass-clear' : 'glass'}
      dataSet={PEACH ? undefined : { iosInteractive: String(!!isInteractive), iosTinted: String(!!tintColor) }}
      style={[{ backgroundColor: tintColor || (PEACH ? 'rgba(250,252,255,.84)' : 'transparent') }, style]}
    >
      {children}
    </View>
  );
}
export function MapTabs(props) {
  if(adaptive && window.localMapTabs)return <SimulatorTabs {...props}/>;
  return adaptive ? <MapBar {...props} fallback={ClassicTabs} /> : <ClassicTabs {...props} />;
}
function ClassicTabs({ tabs, selectedTab, onSelectionChange }) {
  return (
    <View
      testID="glass-tabs"
      style={{
        position: 'absolute',
        bottom: 17,
        left: 14,
        right: 14,
        flexDirection: 'row',
        padding: 5,
        borderRadius: 35,
        backgroundColor: 'rgba(252,253,255,.76)',
      }}
    >
      {tabs.map((t) => (
        <Pressable
          key={t.id}
          accessibilityLabel={t.title}
          accessibilityState={{ selected: selectedTab === t.id }}
          testID={selectedTab === t.id ? 'current-' + t.id : 'tab-' + t.id}
          accessibilityRole="button"
          onPress={() => onSelectionChange({ nativeEvent: { tab: t.id } })}
          style={{
            alignItems: 'center',
            padding: 7,
            flex: 1,
            borderRadius: 30,
            backgroundColor: selectedTab === t.id ? '#1677ed22' : 'transparent',
          }}
        >
          <SymbolView name={t.ios} size={21} tintColor={selectedTab === t.id ? '#0674fa' : '#26303b'} />
          <Text
            style={{ fontSize: 12, color: selectedTab === t.id ? '#056ada' : '#26303b', fontWeight: '600' }}
          >
            {t.title}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
// A native state handle keeps its identity across edits. PGMaps puts these
// handles in effect dependency arrays, including the effect that clears search.
function useNativeState(initial) {
  const [value, set] = useState(initial);
  const handle = useMemo(() => ({ get: () => handle.value, set, setValue: set }), []);
  handle.value = value;
  return handle;
}
const mod = (mods, name) => mods?.find((m) => m?.name === name)?.args[0];
const labelOf = (p) => p.accessibilityLabel || mod(p.modifiers, 'accessibilityLabel');
const inactive = (p) => p.disabled || mod(p.modifiers, 'disabled');
const PopoverPart=React.createContext(null);
const part = (p) => (typeof p === 'string' || typeof p === 'number' ? <Text>{p}</Text> : p);
// SwiftUI places the counter and navigation arrows at their ideal widths
// before proposing the remaining space to a flexible title. A plain RN
// row with an intrinsic-width button instead pushes the next arrow offscreen.
function frameStyle(modifiers,{stretch=false}={}) {
  if (!adaptive || !modifiers) return;
  const frame=mod(modifiers,'frame') || {};
  const padding=mod(modifiers,'padding') || {};
  const style={};
  for (const dimension of ['height','width','minWidth','minHeight','maxWidth','maxHeight']){
    if(Number.isFinite(frame[dimension]))style[dimension]=frame[dimension];
  }
  if (Number.isFinite(padding.horizontal))style.paddingHorizontal=padding.horizontal;
  if (Number.isFinite(padding.vertical))style.paddingVertical=padding.vertical;
  // A negative inset moves a native list under its bar. The web layout has no such gap.
  if (padding.top>0)style.paddingTop=padding.top;
  if (padding.bottom>0)style.paddingBottom=padding.bottom;
  if (frame.maxWidth===Infinity && stretch)Object.assign(style,{flexGrow:1,flexShrink:1,minWidth:0});
  if (mod(modifiers,'fixedSize')?.horizontal)style.flexShrink=0;
  return style;
}
function fontStyle(modifiers) {
  if (!adaptive) return;
  const font=mod(modifiers,'font');
  if (!font || typeof font!=='object')return;
  const weights={regular:'400',medium:'500',semibold:'600',bold:'700',heavy:'800'};
  const pointSizes={caption2:11,caption:12,footnote:13,subheadline:15,callout:16,body:17,
    headline:17,title3:20,title2:22,title:28,largeTitle:34};
  return {fontSize:font.size ?? pointSizes[font.textStyle],fontWeight:weights[font.weight] ?? (font.textStyle==='headline'?'600':undefined)};
}
const group = ({ children, style, spacing, alignment, modifiers,hostRef }) => (
  <View ref={hostRef} dataSet={adaptive && mod(modifiers,'listRowBackground')==='#00000000'?{iosBare:'true'}:undefined} style={[{ gap: spacing ?? 3, alignItems: alignment === 'center' ? 'center' : adaptive && alignment==='end' ? 'flex-end' : undefined }, frameStyle(modifiers),style]}>
    {React.Children.map(children, part)}
  </View>
);
const row = (p) =>{
  const background=adaptive && p.modifiers?.find(m=>m?.name==='background')?.args;
  const capsule=background?.[1]?.name==='capsule';
  return group({ ...p, style: [{ flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
    capsule && {borderRadius:256,backgroundColor:background[0]},p.style] });
};
function SystemImage({systemName,size,modifiers}){
  const colors=React.useContext(Appearance);
  const palette=usePalette();
  const secondary=adaptive && mod(modifiers,'foregroundStyle')==='secondary';
  const color=mod(modifiers,'foregroundStyle');
  const tint=adaptive && typeof color==='string' && CSS.supports('color',color)?color:colors?.ink ?? palette.ink;
  return <SymbolView name={systemName} size={adaptive?size ?? mod(modifiers,'font')?.size:undefined} tintColor={secondary?palette.note:tint}/>;
}
// Expo's SwiftUI hosts have their own color scheme. An authored reader
// can override the surrounding app (and the OS) in either direction.
const Appearance = React.createContext(null);
function Host({colorScheme,seedColor,...props}) {
  if (!adaptive || !colorScheme) return group(props);
  const dark=colorScheme==='dark';
  const colors={
    ink: dark ? '#f4f4ee' : '#152f35',
    accent: seedColor || (dark ? '#77bcff' : '#0069d9'),
    paper: dark ? '#101719' : '#fff',
  };
  return <Appearance.Provider value={colors}>{group(props)}</Appearance.Provider>;
}
function StyledText({textStyle,style,children,...props}) {
  const colors=React.useContext(Appearance);
  const popup=React.useContext(PopoverPart);
  const inPopup=popup?.content;
  const heading=mod(props.modifiers,'accessibilityAddTraits')?.includes('isHeader');
  const palette=usePalette();
  const foreground=mod(props.modifiers,'foregroundStyle');
  const color=inPopup&&foreground==='secondary'?palette.note:(colors||inPopup) && typeof foreground==='string' && CSS.supports('color',foreground)
    ? foreground : colors?.ink;
  return (
    <Text testID={props.testID} accessibilityLabel={props.accessibilityLabel}
      style={[{flexShrink:1},color && {color},frameStyle(props.modifiers),fontStyle(props.modifiers),textStyle,
      popup?.floor && (heading
        ? {fontSize:15,fontWeight:'600',lineHeight:32,color:palette.ink==='#000'?'rgba(60,60,67,.56)':palette.note}
        : {fontSize:17}),
      adaptive && mod(props.modifiers,'multilineTextAlignment')==='center' && {textAlign:'center'},style]}
      numberOfLines={props.numberOfLines ?? mod(props.modifiers,'lineLimit')}>
      {children}
    </Text>
  );
}
function HostScroll({axes,modifiers,...props}) {
  const popup=React.useContext(PopoverPart);
  const ref=React.useRef(null);
  const position=mod(modifiers,'scrollPosition')?.get?.();
  const horizontal=adaptive && axes==='horizontal';
  const center=React.useCallback(()=>{
    const outer=ref.current?.getScrollableNode?.() || ref.current;
    if(!horizontal || !outer || position==null)return;
    const target=Array.from(outer.querySelectorAll('[data-scroll-id]'))
      .find(el=>el.dataset.scrollId===String(position));
    if(!target)return;
    const box=outer.getBoundingClientRect(), item=target.getBoundingClientRect();
    outer.scrollLeft += item.x+item.width/2-(box.x+box.width/2);
  },[position,horizontal]);
  React.useLayoutEffect(()=>{ if(horizontal)center() },[center,horizontal]);
  if(!horizontal && popup?.content){
    return <ScrollView {...props} dataSet={popup.floor?{iosFloorList:'true'}:props.dataSet}
      style={[{flexGrow:0,flexShrink:0},frameStyle(modifiers),props.style]}/>;
  }
  if(!horizontal)return <ScrollView {...props}/>;
  return <ScrollView {...props} ref={ref} horizontal showsHorizontalScrollIndicator={false}
    style={[{flexGrow:1,flexShrink:1,minWidth:0},frameStyle(modifiers),props.style]}
    onContentSizeChange={center} onLayout={center} />;
}
// Expo's own Button asks SwiftUI for one of three styles by name.
const buttonStyles={filled:'borderedProminent',outlined:'bordered',text:'plain'};
function button(props) {
  const { label, title, children, onPress, systemImage, modifiers, role, testID, variant } = props;
  const bar=React.useContext(ToolbarContext);
  const joined=React.useContext(BarGroup);
  const popover=React.useContext(PopoverPart);
  const inPopup=popover?.content;
  // The floor and scale supply their own hit areas in a fitted RNHostView.
  // A plain SwiftUI trigger wraps that view without another button inset.
  const fittedTrigger=popover?.id && mod(modifiers,'buttonStyle')==='plain' &&
    children?.type===ui.RNHostView && children.props.matchContents;
  const selected=mod(modifiers,'accessibilityAddTraits')?.includes('isSelected');
  const palette=usePalette();
  const dismiss=bar && role==='close';
  const inset=React.useContext(SheetScale)<1;
  const inSheet=React.useContext(SheetRaised);
  const sheetTint=React.useContext(SheetTint);
  const accent=sheetTint ?? (inset && palette.ink==='#000' ? '#2062b9' : palette.accent);
  const iconOnly = dismiss || (mod(modifiers, 'labelStyle') === 'iconOnly' && systemImage);
  const dimensions=frameStyle(modifiers,{stretch:true});
  const colors = React.useContext(Appearance);
  const target = adaptive ? mod(modifiers,'id') : undefined;
  const current = target != null && mod(modifiers,'buttonStyle')==='borderedProminent';
  // A plain button has the colour and the space of its label alone. The two
  // others are capsules, in the sheet's tint or in the system's blue.
  const look = adaptive && !bar && !inPopup && target==null ? mod(modifiers,'buttonStyle') ?? buttonStyles[variant] : undefined;
  const plain = look==='plain';
  const capsule = look==='borderedProminent' || (variant && look==='bordered');
  const blue = sheetTint ?? colors?.accent ?? (palette.ink==='#000'?'#0088ff':'#0091ff');
  const own = plain && mod(modifiers,'foregroundStyle');
  const tint = capsule ? (look==='bordered'?blue:'#fff') :
    plain ? (own==='secondary'?palette.note:typeof own==='string' && CSS.supports('color',own)?own:colors?.ink ?? palette.ink) :
    bar ? (bar==='confirmationAction'||dismiss||inSheet?accent:palette.ink) : current ? colors?.paper || '#fff' :
    adaptive && mod(modifiers,'foregroundStyle')==='secondary'?palette.note:colors?.accent;
  const caption = children ?? label ?? title ?? (role === 'close' ? 'Done' : '');
  return (
    <Pressable
      accessibilityRole="button"
      dataSet={bar ? {iosMaterial:joined?undefined:'regular',iosInteractive:joined?undefined:'true',barItem:bar} : target!=null?{scrollId:String(target)}:undefined}
      accessibilityState={target!=null?{selected:current}:undefined}
      aria-pressed={inPopup?!!selected:undefined}
      aria-haspopup={popover?.id?'dialog':undefined}
      aria-expanded={popover?.id?popover.open:undefined}
      aria-controls={popover?.open?popover.id:undefined}
      accessibilityLabel={labelOf(props) || label || (role === 'close' ? 'Close' : undefined)}
      testID={testID}
      disabled={inactive(props)}
      onPress={onPress}
      onLongPress={adaptive && typeof mod(modifiers,'onLongPressGesture')==='function'
        ?mod(modifiers,'onLongPressGesture'):undefined}
      style={{
        minHeight: inPopup?44:38,
        padding: inPopup || fittedTrigger || plain ? 0 : 8,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        opacity: inactive(props) ? 0.45 : 1,
        ...(bar ? {minHeight:44,minWidth:44,borderRadius:22,paddingHorizontal:iconOnly?8:15,justifyContent:'center'} : {}),
        ...(dimensions?.width || dimensions?.flexGrow ? {justifyContent:'center'} : {}),
        ...(target!=null ? {
          flexShrink:0,justifyContent:'center',borderRadius:20,
          backgroundColor:current ? colors?.accent || '#0069d9':'rgba(125,135,145,0.12)',
        } : {}),
        ...(plain && variant ? {minHeight:34} : {}),
        ...(capsule ? {minHeight:34*(inset?.96:1),paddingVertical:0,paddingHorizontal:12,borderRadius:22,justifyContent:'center',
          backgroundColor:look==='bordered'?blue+(/^#[\da-f]{6}$/i.test(blue)?'2e':''):blue} : {}),
        ...dimensions,
      }}
    >
      {(systemImage||dismiss) && <SymbolView name={dismiss?'xmark':systemImage} tintColor={tint} size={bar?inSheet && !dismiss?inset?23:24:20:19}/>}
      {!iconOnly &&
        (typeof caption === 'string' ? (
          <Text numberOfLines={adaptive ? mod(modifiers,'lineLimit') : undefined}
            style={[{color:tint || palette.accent,fontSize:adaptive?17:16,fontWeight:bar?'500':'400',flexShrink:1},fontStyle(modifiers)]}>{caption}</Text>
        ) : (
          React.Children.map(caption, part)
        ))}
    </Pressable>
  );
}
function ListItem(props) {
  const { leading, trailing, children, supportingText, onPress, onLongPress, testID } = props;
  const clickable = !!(onPress || onLongPress);
  const Item = clickable ? Pressable : View;
  const disabled = inactive(props);
  return (
    <Item
      testID={testID}
      dataSet={adaptive?{iosRow:'true',iosSubtitle:supportingText?'true':undefined,iosLeading:leading?'true':undefined}:undefined}
      accessibilityRole={clickable ? 'button' : undefined}
      accessibilityLabel={labelOf(props)}
      {...(clickable ? { onPress, onLongPress, disabled } : {})}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: adaptive ? 44:40,
        paddingVertical: 5,
        gap: 10,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      {part(leading)}
      <View style={{ flex: 1, gap: 3 }}>
        {typeof children === 'string' ? (
          <Text style={{ fontSize: adaptive?17:16 }}>{children}</Text>
        ) : (
          React.Children.map(children, part)
        )}
        {part(supportingText)}
      </View>
      {part(trailing)}
    </Item>
  );
}
// The OpenPeach RN renderer cannot consume the Modal host object as a
// React child. A screen-sized presenter keeps the same controls and events.
const Presenter = PEACH
  ? ({ children }) => (
      <View style={{ position: 'absolute', top: 0, left: 0, width: 402, height: 874, zIndex: 1000 }}>
        {children}
      </View>
    )
  : Modal;
function Sheet({ isPresented, onIsPresentedChange, onDismiss, children }) {
  const shown = React.useRef(false);
  const group = React.Children.toArray(children)[0];
  const nativeSheet = !!(adaptive && mod(group?.props?.modifiers, 'presentationDetents')?.length);
  // PGMaps retains the presenting controller until onDismiss. Keep the
  // last visible contents and detent through the exit, including tables
  // whose data source is already switching to a new selection.
  const retained = React.useRef(group);
  const [mounted, setMounted] = React.useState(isPresented && nativeSheet);
  const exiting = !isPresented && mounted;
  React.useLayoutEffect(() => {
    if (isPresented) {
      retained.current = group;
      setMounted(nativeSheet);
    } else if (!mounted) {
      retained.current = null;
    }
  }, [group, isPresented, nativeSheet, mounted]);
  React.useEffect(() => {
    if (exiting) return;
    if (!isPresented && shown.current) onDismiss?.();
    shown.current = !!isPresented;
  }, [isPresented, exiting]);
  if (exiting) return <MapSheet group={retained.current} closing onExit={() => setMounted(false)} />;
  if (!isPresented) return null;
  const close = () => {
    onIsPresentedChange?.(false);
  };
  if (nativeSheet)
    return <MapSheet group={group} close={close} />;
  return (
    <Presenter visible transparent onRequestClose={close}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable onPress={close} style={{ flex: 1 }} />
        <Glass
          style={{
            maxHeight: '90%',
            borderTopLeftRadius: 27,
            borderTopRightRadius: 27,
            paddingTop: 4,
            backgroundColor: '#f4f7faf5',
          }}
        >
          <Pressable accessibilityRole="button" accessibilityLabel="Dismiss sheet" onPress={close}>
            <Text style={{ alignSelf: 'center', fontSize: 24 }}>━</Text>
          </Pressable>
          <ScrollView contentContainerStyle={{ paddingBottom: 18 }}>{children}</ScrollView>
        </Glass>
      </View>
    </Presenter>
  );
}
const field = React.forwardRef((props, ref) => {
  const {
    value,
    text,
    placeholder,
    onValueChange,
    onChangeText,
    onTextChange,
    onFocusChange,
    testID,
    autoFocus,
  } = props;
  const input = React.useRef(null);
  const palette=usePalette();
  const plain=adaptive && mod(props.modifiers,'textFieldStyle')==='plain';
  const unboxed=plain || props.searchField;
  const size=fontStyle(props.modifiers)?.fontSize ?? (adaptive?17:16);
  React.useImperativeHandle(
    ref,
    () => ({
      focus: async () => input.current?.focus(),
      blur: async () => input.current?.blur(),
      clear: async () => input.current?.clear(),
    }),
    [],
  );
  return (
    <TextInput
      ref={input}
      testID={testID}
      autoFocus={autoFocus}
      onFocus={() => onFocusChange?.(true)}
      onBlur={() => onFocusChange?.(false)}
      accessibilityLabel={labelOf(props) || placeholder}
      placeholderTextColor={palette.placeholder}
      returnKeyType={unboxed ? 'search' : undefined}
      onSubmitEditing={props.onSubmit}
      style={{
        minHeight: mod(props.modifiers,'frame')?.minHeight ?? (adaptive?44:40),
        flexGrow: 1,
        flexShrink: 1,
        minWidth: 0,
        fontSize: size,
        letterSpacing:adaptive?letterSpacing(size):0,
        padding: unboxed?0:9,
        paddingHorizontal:unboxed?0:12,
        color:palette.ink,
        backgroundColor:unboxed?'transparent':adaptive?palette.field:'#e7e9ee',
        borderRadius: unboxed?0:12,
      }}
      value={value?.value ?? text?.value ?? value ?? text}
      placeholder={placeholder}
      maxLength={props.maxLength}
      multiline={props.multiline}
      editable={!inactive(props)}
      onChangeText={(s) => {
        value?.set?.(s);
        text?.set?.(s);
        onValueChange?.(s);
        onChangeText?.(s);
        onTextChange?.(s);
      }}
    />
  );
});
function Popover({ children, isPresented, onIsPresentedChange }) {
  const [trigger, content] = React.Children.toArray(children);
  const anchor=React.useRef(null);
  const id=React.useId();
  // Expo UI explicitly asks UIKit for a popover even in compact size
  // classes. Keep the trigger mounted and size the content by its frame.
  if(adaptive && trigger && content && typeof globalThis.HTMLDialogElement?.prototype?.showModal==='function'){
    const control=React.Children.toArray(trigger.props.children)[0];
    const label=labelOf(control?.props||{})||'Options';
    const floor=control?.props?.testID==='indoor-floor';
    const padding=mod(content.props.children?.props?.modifiers,'padding')?.all;
    return <>
      <PopoverPart.Provider value={{id,open:!!isPresented}}>
        {React.cloneElement(trigger,{hostRef:anchor})}
      </PopoverPart.Provider>
      {isPresented&&<AnchoredMenu popover floor={floor} anchor={anchor} id={id} label={label}
        close={()=>onIsPresentedChange?.(false)}>
        <ToolbarContext.Provider value={false}>
          <PopoverPart.Provider value={{content:true,floor}}>
            {padding?<div style={{padding}}>{content}</div>:content}
          </PopoverPart.Provider>
        </ToolbarContext.Provider>
      </AnchoredMenu>}
    </>;
  }
  return (
    <>
      {trigger}
      <Sheet isPresented={isPresented} onIsPresentedChange={onIsPresentedChange}>
        {content}
      </Sheet>
    </>
  );
}
function Menu({
  children,
  label,
  title,
  systemImage,
  onPrimaryAction,
  testID,
  modifiers,
  accessibilityLabel,
}) {
  const [open, set] = useState(false);
  const anchor=React.useRef(null);
  const menuId=React.useId();
  const caption=accessibilityLabel || mod(modifiers,'accessibilityLabel')
    || (typeof label==='string'?label:undefined) || title;
  const items=React.Children.toArray(children);
  const actions=adaptive && typeof globalThis.HTMLDialogElement?.prototype?.showModal==='function'
    && items.length>0 && items.every(row=>typeof row.props?.label==='string' && row.props?.onPress);
  const show=()=>set(true);
  const colors=React.useContext(Appearance);
  const bar=React.useContext(ToolbarContext);
  const joined=React.useContext(BarGroup);
  const palette=usePalette();
  const tint=React.useContext(SheetTint) ?? palette.ink;
  return (
    <>
      <Pressable
        ref={anchor}
        testID={testID}
        dataSet={bar ? {iosMaterial:joined?undefined:'regular',iosInteractive:joined?undefined:'true',barItem:bar}:undefined}
        accessibilityRole="button"
        accessibilityLabel={caption}
        aria-haspopup={actions?'menu':undefined}
        aria-expanded={actions?open:undefined}
        aria-controls={open&&actions?menuId:undefined}
        onKeyDown={actions?e=>{
          if(['ArrowDown','ArrowUp','ContextMenu'].includes(e.key)||(e.shiftKey&&e.key==='F10')){
            e.preventDefault();
            show();
          }
        }:undefined}
        onContextMenu={actions?e=>{e.preventDefault();show()}:undefined}
        style={{
          minHeight: 36,
          justifyContent: 'center',
          paddingHorizontal: typeof label === 'string' ? 7 : 0,
          flexShrink: 1,
          ...(React.isValidElement(label) && frameStyle(label.props.modifiers,{stretch:true})?.flexGrow ? {flexGrow:1} : {}),
          ...(bar ? {width:44,height:44,borderRadius:22,alignItems:'center'} : {}),
        }}
        onLongPress={show}
        onPress={onPrimaryAction || show}
      >
        {systemImage && mod(modifiers, 'labelStyle') === 'iconOnly' ? (
          <SymbolView name={systemImage} tintColor={bar?tint:colors?.accent} size={bar?20:19} />
        ) : label ? (
          part(label)
        ) : systemImage ? (
          <SymbolView name={systemImage} tintColor={colors?.accent} />
        ) : (
          part(title || '•••')
        )}
      </Pressable>
      {actions ? open&&<AnchoredMenu actions anchor={anchor} label={caption||'Options'}
        id={menuId} close={()=>set(false)}>
        {items.map(({key,props})=>{
          const {role,systemImage,label,onPress,testID}=props;
          const destructive=role==='destructive';
          return <button type="button" key={key} role="menuitem" data-testid={testID}
            disabled={inactive(props)} className={destructive?'destructive':undefined}
            onClick={()=>{set(false);onPress()}}>
            <span>{label}</span>
            {systemImage&&<SymbolView name={systemImage} size={19} tintColor={destructive?'#ff3b30':palette.ink}/>}
          </button>;
        })}
      </AnchoredMenu> :
      <ToolbarContext.Provider value={false}><Appearance.Provider value={null}><Sheet isPresented={open} onIsPresentedChange={set}>
        <Pressable onPress={() => set(false)}>
          {React.Children.map(children, (c) =>
            c?.props?.onPress
              ? React.cloneElement(c, {
                  onPress: () => {
                    set(false);
                    c.props.onPress();
                  },
                })
              : c,
          )}
        </Pressable>
      </Sheet></Appearance.Provider></ToolbarContext.Provider>}
    </>
  );
}
function Picker(props) {
  const palette=usePalette();
  const { children, selectedValue, selection, onSelectionChange, onValueChange, modifiers, testID } = props;
  const choices = React.Children.toArray(children).map((c) => ({
    value: c.props.value ?? mod(c.props.modifiers, 'tag'),
    label: c.props.label ?? c.props.children,
    disabled: inactive(c.props),
  }));
  const selected = selection ?? selectedValue;
  const pick = onSelectionChange ?? onValueChange;
  if(adaptive && mod(modifiers,'pickerStyle')==='segmented')
    return <Segments choices={choices} selected={selected} pick={pick} disabled={inactive(props)}
      label={labelOf(props)} testID={testID} ink={palette.ink}/>;
  if (mod(modifiers, 'pickerStyle') === 'segmented')
    return (
      <View
        testID={testID}
        style={{ flexDirection: 'row', padding: 3, borderRadius: adaptive?18:11, backgroundColor:adaptive?palette.field:'#e5e7eb' }}
      >
        {choices.map((o) => (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            accessibilityState={{ selected: selected === o.value }}
            disabled={inactive(props)}
            onPress={() => pick(o.value)}
            style={{
              flex: 1,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: adaptive?16:8,
              paddingVertical: 8,
              backgroundColor: selected === o.value ? palette.segment : 'transparent',
            }}
          >
            {part(o.label)}
          </Pressable>
        ))}
      </View>
    );
  const caption=choices.find(c=>c.value===selected)?.label??labelOf(props);
  if(adaptive && choices.length && caption!=null && choices.every(c=>['string','number'].includes(typeof c.label)) &&
     typeof globalThis.HTMLDialogElement?.prototype?.showModal==='function')
    return <ChoiceMenu choices={choices} selected={selected} pick={pick} disabled={inactive(props)}
      testID={testID} label={labelOf(props)} caption={caption}/>;
  return (
    <Menu
      testID={testID}
      accessibilityLabel={labelOf(props)}
      label={caption}
    >
      {choices.map((o) => (
        <ui.Button key={o.value} label={o.label} onPress={() => pick?.(o.value)} />
      ))}
    </Menu>
  );
}
function Stepper({ label, testID, value, min = 0, max = 100, step = 1, onValueChange, ...props }) {
  const palette=usePalette();
  return (
    <View testID={testID} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
      <Text style={{ flex: 1 }}>{label || value}</Text>
      {[-1, 1].map((direction) => {
        const next = Math.max(min, Math.min(max, value + direction * step));
        return (
          <Pressable
            key={direction}
            accessibilityRole="button"
            disabled={inactive(props) || next === value}
            accessibilityLabel={(direction < 0 ? 'Decrease ' : 'Increase ') + (label || 'value')}
            onPress={() => onValueChange(next)}
            style={{
              backgroundColor: adaptive?palette.field:'#e7e9ee',
              padding: 10,
              borderRadius: 10,
              opacity: next === value ? 0.4 : 1,
            }}
          >
            <Text style={{ fontSize: 18 }}>{direction < 0 ? '−' : '+'}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
function Collapsible({label,isOpen,onOpenChange,defaultOpen=false,children,testID,...props}) {
  const [local,setLocal]=useState(defaultOpen);
  const open=isOpen ?? local;
  const palette=usePalette();
  const inset=React.useContext(SheetScale)<1;
  const toggle=()=>{
    if(isOpen==null)setLocal(!open);
    onOpenChange?.(!open);
  };
  return <View>
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={labelOf(props) ?? label}
      accessibilityState={{expanded:open}} disabled={inactive(props)} onPress={toggle}
      style={{minHeight:40,flexDirection:'row',alignItems:'center',gap:8}}>
      <View style={{flex:1}}>{part(label)}</View>
      <SymbolView name={open?'chevron.down':'chevron.right'} size={16} tintColor={inset?palette.ink:palette.note}/>
    </Pressable>
    {open && <View style={{gap:10,paddingBottom:12}}>{React.Children.map(children,part)}</View>}
  </View>;
}
function Slider(props) {
  const { min = 0, max = 1, step = 'any', testID, value, onValueChange } = props;
  const label = labelOf(props) || testID?.replaceAll('-', ' ') || 'Value';
  if(adaptive)return <Range min={min} max={max} step={step} value={value} label={label}
    disabled={inactive(props)} testID={testID} onValueChange={onValueChange}/>;
  if (PEACH)
    return (
      <Stepper {...props} label={label + ' ' + value} step={step === 'any' ? (max - min) / 100 : step} />
    );
  return (
    <input
      type="range"
      data-testid={testID}
      aria-label={label}
      min={min}
      max={max}
      step={step}
      value={value}
      disabled={inactive(props)}
      onChange={(e) => onValueChange(e.target.valueAsNumber)}
      style={{ width: '100%', margin: 0, height: 36, accentColor: '#007aff' }}
    />
  );
}
function NavigationStack({ path = [], onPathChange, children }) {
  const parts = React.Children.toArray(children);
  const previousDepth = React.useRef(path.length);
  React.useLayoutEffect(() => { previousDepth.current = path.length; }, [path.length]);
  if (adaptive) {
    const base = parts.filter(p=>p.type!==ui.NavigationDestination);
    const item = name=>parts.find(p=>p.type===ui.NavigationDestination && p.props.value===name)?.props.children;
    return <PageStack depth={path.length}>{!path.length ?
      <BackAction.Provider value={null}><View style={{flex:1}}>{base}</View></BackAction.Provider> :
      <PushedPage key={path.join('/')} enter={path.length>=previousDepth.current} onBack={()=>onPathChange(path.slice(0,-1))}
      underneath={path.length>1?item(path.at(-2)):base}>
      {item(path.at(-1))}
    </PushedPage>}</PageStack>;
  }
  if (!path.length)
    return <View style={{ flex: 1 }}>{parts.filter((p) => p.type !== ui.NavigationDestination)}</View>;
  const dest = parts.find((p) => p.props.value === path.at(-1));
  return (
    <View style={{ flex: 1 }}>
      <Pressable
        accessibilityRole="button"
        onPress={() => onPathChange(path.slice(0, -1))}
        style={{ padding: 12 }}
      >
        <Text style={{ color: '#007aff', fontSize: 17 }}>‹ Back</Text>
      </Pressable>
      {dest?.props.children}
    </View>
  );
}
function DrawerSearch({search,active,onActive,low}) {
  const palette=usePalette();
  const [value,options]=search;
  const ref=React.useRef(null);
  const text=value?.value ?? value ?? '';
  return (
    <View dataSet={{iosSearch:low?undefined:'true',iosSearchLow:low?'true':undefined,active:active?'true':undefined}}
      style={{flexDirection:'row',alignItems:'center',gap:low?9:11,minHeight:44,...(low?{}:{marginHorizontal:16,marginVertical:8})}}>
      <View dataSet={{iosSearchField:'true',iosMaterial:low?'regular':undefined}} style={{flexDirection:'row',flex:1,minWidth:0,alignSelf:'stretch',alignItems:'center',
        backgroundColor:active||low?undefined:palette.field,borderRadius:low?25:22,paddingLeft:14,paddingRight:10,gap:low?9:7}}>
        <SymbolView name="magnifyingglass" size={low?20:18} tintColor={active||low?palette.ink:palette.note}/>
        <ui.TextField text={value} ref={ref} placeholder={options.prompt} searchField onTextChange={options.onChange}
          onFocusChange={on=>on && onActive(true)}/>
        {!!text && <Pressable accessibilityRole="button" accessibilityLabel="Clear search"
          style={{width:32,height:40,alignItems:'center',justifyContent:'center'}}
          onPress={()=>{value?.set?.('');options.onChange?.('');ref.current?.focus()}}>
          <SymbolView name="xmark.circle.fill" size={18} tintColor={active?palette.ink:palette.note}/>
        </Pressable>}
      </View>
      {active && <Pressable accessibilityRole="button" accessibilityLabel="Close search"
        dataSet={{iosMaterial:'regular',iosInteractive:'true',barItem:'cancelSearch'}}
        style={{width:low?50:44,height:low?50:44,borderRadius:low?25:22,alignItems:'center',justifyContent:'center'}}
        onPress={()=>{value?.set?.('');options.onChange?.('');ref.current?.blur();onActive(false)}}>
        <SymbolView name="xmark" size={20} tintColor={palette.ink}/>
      </Pressable>}
    </View>
  );
}
function InlineNavigation({controls,name}) {
  const back=React.useContext(BackAction);
  const inset=React.useContext(SheetScale)<1;
  const palette=usePalette();
  const items=React.Children.toArray(controls?.props.children);
  const principal=items.find(item=>item.props?.placement==='principal');
  const onLeft=item=>['cancellationAction','topBarLeading'].includes(item.props?.placement);
  const sides=[items.filter(item=>item!==principal && onLeft(item)),items.filter(item=>item!==principal && !onLeft(item))];
  // iOS puts neighbouring actions at the trailing edge into one capsule, the
  // last one of the source first. A confirming action stays on its own.
  const joined=sides[1].length>1 && sides[1].every(item=>item.props?.placement==='topBarTrailing');
  const inlineWidth=Math.max(44,(sides[0].length+Number(!!back))*49-5,joined?sides[1].length*54-8:sides[1].length*49-5);
  const side=(left)=>{
    const group=sides[left?0:1];
    if(!left && joined)return <View style={{minWidth:inlineWidth,flexShrink:0,alignItems:'flex-end'}}>
      <View dataSet={{iosMaterial:'regular',barGroup:'true'}}
        style={{flexDirection:'row',gap:10,paddingHorizontal:1,height:44,borderRadius:22,alignItems:'center'}}>
        <BarGroup.Provider value={true}>
          {group.toReversed().map((item,index)=><ToolbarContext.Provider key={index} value={item.props.placement}>
            {item}
          </ToolbarContext.Provider>)}
        </BarGroup.Provider>
      </View>
    </View>;
    return <View style={{minWidth:inlineWidth,flexDirection:'row',gap:5,flexShrink:0,alignItems:'center',justifyContent:left?'flex-start':'flex-end'}}>
      {left && !!back && <Pressable accessibilityRole="button" accessibilityLabel="Back"
        testID="navigation-back" onPress={back} dataSet={{iosMaterial:'regular',iosInteractive:'true',barItem:'back'}}
        style={{width:44,height:44,borderRadius:22,alignItems:'center',justifyContent:'center'}}>
        <SymbolView name="chevron.left" size={22} tintColor={palette.ink}/>
      </Pressable>}
      {group.map((item,index)=><ToolbarContext.Provider key={index} value={item.props.placement ?? 'bar'}>
        {item}
      </ToolbarContext.Provider>)}
    </View>;
  };
  return (
    <View dataSet={{iosNavigation:'true'}} style={{flexDirection:'row',alignItems:'center',gap:6,
      minHeight:44,marginHorizontal:16,marginBottom:2}}>
      {side(true)}
      <View style={{flex:1,minWidth:0,alignItems:'center',justifyContent:'center'}}>
        {principal || (!!name && <Text numberOfLines={1} allowFontScaling={false} style={{fontSize:17,fontWeight:'600',textAlign:'center',letterSpacing:inset||!letterSpacing(17)?undefined:-.52}}>{name}</Text>)}
      </View>
      {side(false)}
    </View>
  );
}
function Toolbar({ children }) {
  const palette=usePalette();
  const enlarge=React.useContext(SheetSearch);
  const inSheet=React.useContext(SheetRaised);
  const low=React.useContext(SheetPaper);
  const [searching,setSearching]=useState(false);
  const parts = React.Children.toArray(children);
  const body = parts.find((p) => p.type !== ui.Toolbar.Content);
  const controls = parts.find((p) => p.type === ui.Toolbar.Content);
  // The Form can be inside a VStack when search is open.
  const forms = [body, ...React.Children.toArray(body?.props?.children)].filter(React.isValidElement);
  const form = forms.find((c) => mod(c.props.modifiers, 'navigationTitle'));
  const name = mod(form?.props.modifiers, 'navigationTitle');
  const search = form?.props.modifiers?.find((m) => m?.name === 'searchable')?.args;
  const fills = React.useContext(SheetSurface) && body === form && body?.type === ui.VStack;
  const custom = React.Children.toArray(controls?.props.children).some(
    (p) => p.props?.placement === 'principal',
  );
  if(adaptive && mod(form?.props.modifiers,'navigationBarTitleDisplayMode')==='inline') {
    const drawer = search && <DrawerSearch search={search} active={searching} low={low}
      onActive={on=>{setSearching(on);enlarge?.(on)}}/>;
    return <View dataSet={{iosToolbar:'true',iosCatalogue:name==='Maps'?'true':undefined,iosPage:!inSheet&&name!=='Maps'?'true':undefined}} style={{'--app-tint':mod(form?.props.modifiers,'tint'),flex:1,backgroundColor:fills?undefined:palette.group}}>
      {!(search && searching) && <InlineNavigation controls={controls} name={name}/>}
      {fills ? React.cloneElement(body,{style:{flex:1,minHeight:0,paddingBottom:window.appPathSafeArea?.bottom ?? 0}}) : <>
      {search && !low && drawer}
      <ScrollView dataSet={{iosList:'true'}} tabIndex={0} accessibilityLabel={name + ' list'}
        contentContainerStyle={{paddingHorizontal:16,paddingBottom:115}}>
        {body}
      </ScrollView>
      {search && low && drawer}
      </>}
    </View>;
  }
  return (
    <View dataSet={PEACH ? undefined : { iosToolbar: 'true' }} style={{ flex: 1, paddingTop: PEACH ? 52 : 9, backgroundColor: '#f3f4f8' }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 12,
          gap: 6,
          justifyContent: 'space-between',
        }}
      >
        {!!name && !custom && <Text style={{ fontSize: 22, fontWeight: '700', flexShrink: 1 }}>{name}</Text>}
        {controls}
      </View>
      {search && (
        <View style={{ paddingHorizontal: 14, paddingVertical: 6 }}>
          <ui.TextField text={search[0]} placeholder={search[1].prompt} onTextChange={search[1].onChange} />
        </View>
      )}
      <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 115 }}>{body}</ScrollView>
    </View>
  );
}
// A Form in a table sheet scrolls by itself under the pinned section control.
function FieldGroup(props){
  const palette=usePalette();
  if(!React.useContext(SheetSurface))return group(props);
  return <ScrollView dataSet={{iosList:'true'}} tabIndex={0} accessibilityLabel="Table options"
    style={{flex:1,minHeight:0,backgroundColor:palette.group}} contentContainerStyle={{paddingHorizontal:16,paddingBottom:34}}>
    {group(props)}
  </ScrollView>;
}
function SectionFooter({children}){
  const palette=usePalette();
  return <View dataSet={{iosFooter:'true'}} style={{marginHorizontal:20,gap:2}}>
    {React.Children.map(children,c=>{
      const style={fontSize:13,fontWeight:'400',color:palette.note};
      if(c?.type===StyledText)return React.cloneElement(c,{style:[style,c.props.style]});
      return typeof c==='string'?<Text style={style}>{c}</Text>:c;
    })}
  </View>
}
function Section({ children, title, header, footer }) {
  const palette=usePalette();
  if(adaptive){
    const parts=React.Children.toArray(children);
    const detail=(value,heading)=>typeof value==='string' ?
      <Text dataSet={heading?{iosHeading:'true'}:undefined} style={{color:palette.note,fontSize:13,fontWeight:'500',marginHorizontal:14,marginVertical:2}}>{value}</Text> : part(value);
    return <View dataSet={{iosSection:'true'}} style={{marginVertical:7,gap:5}}>
      {detail(header??title,true)}
      <View dataSet={{iosGroup:'true'}} style={{backgroundColor:palette.fill,borderRadius:22,paddingHorizontal:16,paddingVertical:5,gap:1}}>
        {parts.filter(c=>c.type!==SectionFooter).map(part)}
      </View>
      {parts.filter(c=>c.type===SectionFooter)}
      {detail(footer)}
    </View>;
  }
  return (
    <View style={{ marginVertical: 6, gap: 5 }}>
      {part(header ?? title)}
      <View style={{ backgroundColor: 'white', borderRadius: 18, padding: 12, gap: 9 }}>
        {React.Children.map(children, part)}
      </View>
      {part(footer)}
    </View>
  );
}
function ProgressView(props) {
  const palette=usePalette();
  const colors=React.useContext(Appearance);
  const {value,total=1,modifiers,style}=props;
  const tint=mod(modifiers,'tint')||colors?.accent||palette.accent;
  const label=labelOf(props);
  const mini=mod(modifiers,'controlSize')==='mini';
  if(!Number.isFinite(value)||!Number.isFinite(total)||total<=0)
    return <ActivityIndicator accessibilityLabel={label} size={mini?'mini':'small'} color={tint} style={style}/>;
  // 0 is a real reading (e.g. the remaining water in Cloudburst).
  // A spinner is only appropriate while the fraction is unknown.
  const fraction=Math.max(0,Math.min(1,value/total));
  return <View style={[{alignSelf:'stretch',justifyContent:'center',minWidth:0,flexShrink:1,
    height:mini?4:6},frameStyle(modifiers,{stretch:true}),style]}>
    <div role="progressbar" data-ios-progress="linear" aria-label={label}
      aria-valuenow={Math.round(fraction*100)} aria-valuemin={0} aria-valuemax={100}
      style={{width:'100%',height:mini?3:4,backgroundColor:'rgba(120,120,128,.20)',borderRadius:3,overflow:'hidden'}}>
      <div style={{width:(100*fraction)+'%',height:'100%',borderRadius:3,backgroundColor:tint}}/>
    </div>
  </View>;
}
// A story measures its host and makes its chapters as high as that. The list
// of a side panel has no end, so there the host takes what the panel leaves.
function useSidePanelRoom(host, active) {
  const [room, setRoom] = React.useState(null);
  React.useLayoutEffect(() => {
    const node = active && host.current;
    const panel = node && node.closest('[data-testid=map-side-panel]');
    if (!panel) return;
    const read = () => {
      const list = node.closest('[data-ios-list]');
      const above = node.getBoundingClientRect().top - (list ?? panel).getBoundingClientRect().top;
      const top = (list ?? panel).getBoundingClientRect().top + above + (list?.scrollTop ?? 0);
      setRoom(Math.max(160, Math.round(panel.getBoundingClientRect().bottom - top)));
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(panel);
    return () => observer.disconnect();
  }, [active]);
  return room;
}
const slot = (extras = {}) => Object.assign((p) => group(p), extras);
export const ui = {
  Column: props=>group({...props,style:[adaptive && {minWidth:0,flexShrink:Number.isFinite(props.style?.width)?0:1},props.style]}),
  FieldGroup: Object.assign(FieldGroup, { Section, SectionFooter: adaptive?SectionFooter:group, Title: Text }),
  Row: row,
  Text: StyledText,
  TextInput: field,
  Switch: ({ label, ...props }) => {
    const palette=usePalette();
    if(adaptive) return <Toggle {...props} label={label} accessibilityLabel={labelOf(props)}
      disabled={inactive(props)} ink={palette.ink}/>;
    return label ? (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 42 }}>
        <Text style={{ fontSize: 16, flex: 1 }}>{label}</Text>
        <Switch accessibilityLabel={label} {...props} />
      </View>
    ) : (
      <Switch {...props} />
    );
  },
  ScrollView: adaptive ? HostScroll : ScrollView,
  Host: adaptive ? Host : group,
  Spacer: () => <View style={{ flex: 1 }} />,
  // A native grid waits for a nonzero host measurement before mounting its
  // virtualized rows. A nested ScrollView has no intrinsic height to offer.
  RNHostView: ({ children, matchContents, onLayout, style }) => {
    const fills=React.useContext(SheetSurface);
    const host=React.useRef(null);
    const room=useSidePanelRoom(host,!matchContents && !onLayout);
    return <View ref={host} onLayout={onLayout} dataSet={PEACH ? undefined : {expoHostSize: matchContents ? "fit" : "fill"}}
      style={[!matchContents && onLayout && (fills ? { flex:1,minHeight:0 } : { height: 460 }), room && { height: room }, style]}>
      {children}
    </View>;
  },
  Button: button,
  BottomSheet: Sheet,
  Group: group,
  Form: slot({ Section }),
  VStack: group,
  HStack: row,
  ListItem: Object.assign(ListItem, { Title: Text, Subtitle: Text, Leading: group, Trailing: group }),
  TabView: slot({ Tab: group }),
  Toolbar: Object.assign(Toolbar, {
    Content: (p) => row({ ...p, style: { justifyContent: 'flex-end', flexWrap: 'wrap', flexShrink: 1 } }),
  }),
  ToolbarItem: group,
  NavigationStack,
  NavigationDestination: ({ isPresented, children }) => (isPresented ? children : null),
  Menu,
  Popover: Object.assign(Popover, { Trigger: group, Content: group }),
  Collapsible: adaptive?Collapsible:group,
  TextField: field,
  Image: SystemImage,
  Divider: () => {
    const floor=React.useContext(PopoverPart)?.floor;
    const hairline=1/Math.max(1,globalThis.devicePixelRatio||1);
    return floor ? <View style={{height:1,marginBottom:-1,transform:[{scaleY:hairline}],transformOrigin:'top',backgroundColor:'rgba(60,60,67,0.13)'}}/>
      : <View style={{height:1,backgroundColor:'#ddd'}}/>;
  },
  Picker: Object.assign(Picker, { Item: button }),
  ProgressView,
  Slider,
  Stepper,
  useNativeState,
};
const factory = new Proxy(
  {},
  {
    get:
      (_, name) =>
      (...args) => ({ name, args }),
  },
);
export const modifiers = new Proxy(
  { Animation: factory, shapes: factory },
  { get: (o, k) => o[k] ?? factory[k] },
);
