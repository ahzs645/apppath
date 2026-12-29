// Independent live views for two sample screens visible in the owner's
// captures. All text uses the same UIKitWeb renderer and input handling as
// PGMaps. The image reference is never drawn into the live viewport.
import React,{useRef,useState,useLayoutEffect} from 'react';
import { createRoot } from 'react-dom/client';
import {Text,Pressable} from '../../uikit.jsx';

const paths={
  info:<><circle cx="12" cy="12" r="10"/><path d="M10 11h2v6m-2.5 0h5M12 6.5v.1"/></>,
  compose:<><path d="M13 4H5q-2 0-2 2v13q0 2 2 2h13q2 0 2-2v-8M10 14 21 3" /></>,
  search:<><circle cx="10" cy="10" r="7.7"/><path d="m16 16 6 6"/></>,
  back:<path d="m16 4-8 8 8 8"/>,
  check:<path d="m4 12 5 5L20 6"/>,
  close:<path d="m5 5 14 14M19 5 5 19"/>,
  minus:<path d="M5 12h14"/>,
};
function Icon({shape,size=22,color='currentColor',weight=1.8}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color}
    strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[shape]}</svg>;
}
function Label({children,size=17,weight=400,color='#000',style,id}) {
  return <Text testID={id} numberOfLines={1} style={[{fontSize:size,fontWeight:String(weight),color,flexShrink:1},style]}>
    {children}
  </Text>;
}
function Tool({label,children,onPress,blue=false,glass=true,width=44,style}) {
  return <Pressable accessibilityLabel={label} accessibilityRole="button"
    dataSet={glass?{iosMaterial:'regular',iosInteractive:'true',refAction:blue?'primary':'normal'}:undefined}
    onPress={onPress} style={[{height:44,width,borderRadius:22,alignItems:'center',justifyContent:'center'},style]}>
    {children}
  </Pressable>;
}
function Groceries(){
  const [rows,setRows]=useState(['Oat milk','Coffee beans','Peaches'].map((title,id)=>({title,id})));
  const [text,setText]=useState('');
  const [info,setInfo]=useState(false);
  const input=useRef(null);
  const count=useRef(3);
  function add(){
    const title=text.trim();
    if(!title)return input.current?.focus();
    const item={title,id:count.current++};
    setRows([...rows,item]);
    setText('');
    requestAnimationFrame(()=>{
      if(!input.current?.isConnected)return;
      input.current.focus({preventScroll:true});
      window.appPathKeyboard?.show(input.current,title);
    });
  }
  useLayoutEffect(()=>{
    input.current.focus({preventScroll:true});
    window.appPathKeyboard?.show(input.current,'Peaches');
  },[]);
  return <div className="groceries">
    <header>
      <Label id="nav-title" weight={600} style={{letterSpacing:-.49}}>Groceries</Label>
      <div className="info-tool">
        <Tool glass={false} label="About this list" onPress={()=>setInfo(true)}><Icon shape="info" size={23}/></Tool>
      </div>
    </header>
    <div className="grocery-list">
      <Label size={28} weight={700} id="heading">Groceries</Label>
      <Label size={15} color="#696969" id="subtotal" style={{marginTop:4}}>{rows.length+' '+(rows.length===1?'item':'items')}</Label>
      <div className="grocery-entry">
        <input ref={input} inputMode="none" autoComplete="off" aria-label="Add an item" placeholder="Add an item" value={text}
          onPointerDown={e=>{e.currentTarget.dataset.editing='true'}}
          onChange={event=>setText(event.target.value)} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();add()}}}/>
        <Tool label="Add" width={68} glass={false} onPress={add} style={{backgroundColor:'#2f6fed',borderRadius:10}}>
          <Label weight={600} color="#fff">Add</Label>
        </Tool>
      </div>
      <div className="grocery-rows">
        {rows.map(item=><div className="grocery-row" key={item.id}>
          <Pressable accessibilityRole="checkbox" accessibilityLabel={item.title} accessibilityState={{checked:!!item.done}}
            onPress={()=>setRows(rows.map(row=>row===item?{...row,done:!row.done}:row))}
            style={{height:44,flex:1,alignItems:'center',flexDirection:'row',gap:8}}>
            {item.done && <Icon shape="check" color="#2f6fed" size={20}/>}
            <Label id={'item-'+item.id} color={item.done?'#777':'#000'}>{item.title}</Label>
          </Pressable>
          {item.done && <Tool label={'Remove '+item.title} glass={false} onPress={()=>setRows(rows.filter(row=>row!==item))}>
            <Icon shape="close" size={18} color="#777"/>
          </Tool>}
        </div>)}
      </div>
    </div>
    {info && <div className="ref-shade">
      <section role="dialog" data-ios-material="sheet" aria-label="List details">
        <Label weight={600} size={20}>Groceries</Label>
        <p>Tap an item to mark it done. Tap its × to remove it.</p>
        <Tool label="Close" width={116} onPress={()=>setInfo(false)}><Label weight={600}>Done</Label></Tool>
      </section>
    </div>}
  </div>;
}

const chats=[
 ['Maya Chen','See you at the coffee shop!','#e1a2f2','#d66aee'],
 ['Jordan Lee','The tickets are in my bag.','#ff8860','#fe516b'],
 ['Sofia Rivera','Can we try Sunday?','#fece69','#fea85d'],
 ['Priya Shah','I found the book you wanted.','#82b1fe','#665fff'],
 ['Sam Brooks','I’ll bring something to share.','#a1de7f','#54cb67'],
 ['Mina Park','Thanks for checking!','#01fcfe','#4bcccd'],
 ['Drew Bennett','That works for me.','#71d6fd','#2a9df1'],
 ['Iris Wong','Just got back from the park.','#e1a2f2','#d66aee'],
 ['Chris Jones','See you at lunch.','#ff8860','#fe516b'],
 ['Olivia Harris','Yes, thanks!','#fece69','#fea85d'],
 ['Alex Blake','I’ll be there.','#becff3','#6274c8'],
 ['Jess Martin','Tomorrow is perfect.','#b2e6de','#479e94'],
];
const tabs=[
  {id:'contacts',title:'Contacts',badge:'!'},
  {id:'calls',title:'Calls'},
  {id:'chats',title:'Chats'},
  {id:'settings',title:'Settings',badge:'!'}
];
function Avatar({item}){
  return <div className="avatar" data-ios-gradient={item[2]+' '+item[3]} style={{background:'linear-gradient('+item[2]+','+item[3]+')'}}>
    <Label size={25.875} weight={660} color="rgba(255,255,255,0.91)" style={{letterSpacing:.34}}>{item[0].split(' ').map(w=>w[0]).join('').slice(0,2)}</Label>
  </div>;
}
function Chats(){
  const [tab,setTab]=useState('chats');
  const [items,setItems]=useState(chats);
  const [filter,setFilter]=useState('');
  const [edit,setEdit]=useState(false);
  const [detail,open]=useState(null);
  const [compact,setCompact]=useState(false);
  const [badges,setBadges]=useState(true);
  const [text,setText]=useState('');
  const [to,setTo]=useState('');
  const bar=useRef(null);
  const title=detail?(detail==='new'?'New message':detail[0]):tabs.find(t=>t.id===tab).title;
  function select(id){setTab(id);setFilter('');open(null);setEdit(false);setText('');}
  useLayoutEffect(()=>{
    bar.current=window.AppPathDevice.tabBar(tabs.map(t=>badges?t:{...t,badge:null}),select,'Chats');
    document.body.append(bar.current.root);
    return ()=>bar.current.root.remove();
  },[badges]);
  useLayoutEffect(()=>bar.current.update(tab,!!detail),[tab,detail,badges]);
  const list=items.filter(([name,message])=>(name+' '+message).toLowerCase().includes(filter.toLowerCase()));
  if(tab==='contacts')list.sort((a,b)=>a[0].localeCompare(b[0]));
  function send(){
    if(!(text.trim() && (detail!=='new'||to.trim())))return;
    const item=detail==='new'?[to.trim(),text.trim(),'#a8d9ff','#588bdf']:[detail[0],text.trim(),...detail.slice(2)];
    setItems([item,...items.filter(i=>i!==detail)]);
    open(item);setText('');setTo('');
  }
  function toggleRow(item) {
    if(edit)setItems(items.filter(i=>i!==item));
    else {open(item);setText('');}
  }
  return <div className="chat-demo">
    <header>
      <div className="chat-leading">{detail?
        <Tool label="Back" onPress={()=>open(null)}><Icon shape="back"/></Tool>:
        tab!=='settings' && <Tool label={edit?'Done':'Edit'} width={56} onPress={()=>setEdit(!edit)}>
          <Label weight={550}>{edit?'Done':'Edit'}</Label></Tool>}</div>
      <Label weight={600} id="chat-heading">{title}</Label>
      <div className="chat-trailing">{!detail&&tab!=='settings'&&<Tool label="Compose" blue onPress={()=>{open('new');setTo('');setText('')}}>
        <Icon shape="compose" color="white" size={23} weight={1.6}/>
      </Tool>}</div>
    </header>
    {detail ? <div className="chat-message">
      {detail==='new'?<input inputMode="none" aria-label="Recipient" placeholder="To" value={to} onChange={e=>setTo(e.target.value)}/>:
        <><Avatar item={detail}/><p>{detail[1]}</p></>}
      <form onSubmit={e=>{e.preventDefault();send()}}>
        <input inputMode="none" aria-label="Message" placeholder="Message" value={text}
          onChange={e=>setText(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();send()}}}/>
        <Tool blue width={76} label="Send" onPress={send}><Label color="white" weight={600}>Send</Label></Tool>
      </form>
    </div>: tab==='settings'?<div className="chat-prefs">
      <label>Tab badges <input type="checkbox" checked={badges} onChange={()=>setBadges(!badges)}/></label>
      <label>Compact rows <input type="checkbox" checked={compact} onChange={()=>setCompact(!compact)}/></label>
      <Tool label="Restore sample" width={170} onPress={()=>{setItems(chats);setCompact(false);setBadges(true);select('chats')}}><Label>Restore sample</Label></Tool>
    </div>:<>
      <label className="chat-search" data-empty={!filter}>
        {!filter && <span><Icon shape="search" size={18} color="#777" weight={1.45}/><Label size={17} color="#838383">Search</Label></span>}
        <input inputMode="none" type="search" aria-label="Search" value={filter} onChange={e=>setFilter(e.target.value)}/>
      </label>
      <div className="chat-list">
        {!list.length && <p>No results</p>}
        {list.map((chat,i)=>
         <Pressable key={chat[0]+i} onPress={()=>toggleRow(chat)} accessibilityLabel={(edit?'Delete ':'')+chat[0]}
           accessibilityRole="button" style={{flexDirection:'row',flexShrink:0,height:compact?64:76,paddingHorizontal:16,
             alignItems:'center',gap:10}}>
           {edit && <span className="delete-chat"><Icon color="white" shape="minus" size={19}/></span>}
           <Avatar item={chat}/>
           <div className="chat-copy">
             <div><Label size={16} weight={600} style={{letterSpacing:-.35}} id={'name-'+i}>{chat[0]}</Label>
               {tab!=='contacts'&&<Label size={14} weight={415} color="#98989d" style={{letterSpacing:-.18}}>11/20</Label>}</div>
             {tab!=='contacts'&&<Label size={15} color="#838383" style={{lineHeight:18.5}} id={'message-'+i}>{tab==='calls'?'Incoming call':chat[1]}</Label>}
           </div>
         </Pressable>)}
      </div>
    </>}
  </div>;
}

window.renderReference=(root,scene)=>{
  document.documentElement.dataset.scene=scene;
  createRoot(root).render(scene==='chats'?<Chats/>:<Groceries/>);
};
