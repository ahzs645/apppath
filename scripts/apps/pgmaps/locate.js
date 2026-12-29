// A one-shot camera command for UNBC. Leave the app-wide Expo location
// service disabled so a fix cannot enter field records or search filters.
import {useLayoutEffect,useRef} from 'react';

export function useCampusLocation(active,revision,centre,alert){
  const locator=useRef(null);
  useLayoutEffect(()=>{
    if(!active)return;
    locator.current=campusLocator(alert);
    return ()=>{
      locator.current.dispose();
      locator.current=null;
    };
  },[active,revision,alert]);
  return ()=>locator.current?.press(centre);
}

export function campusLocator(alert,browser=globalThis){
  const {document,navigator}=browser;
  const activated=()=>!document.hidden&&navigator.userActivation?.isActive!==false;
  let pending,disposed=false;
  // getCurrentPosition cannot be aborted. Invalidate its callbacks if the
  // user hides the page, leaves campus or changes the view before it returns.
  const cancel=()=>{pending=null};
  document.addEventListener('visibilitychange',cancel);

  function press(centre){
    if(disposed||pending||!activated())return;
    const request=pending={};
    const finish=()=>{
      if(pending!==request)return false;
      cancel();
      return !document.hidden;
    };
    const failed=error=>{
      if(finish())alert('Location unavailable',error?.code===1?
        'Location access was denied. You can still explore the campus.' :
        'Could not find your position. Try again outdoors.');
    };
    const apply=position=>{
      const {longitude,latitude}=position?.coords||{};
      if(!Number.isFinite(longitude)||!Number.isFinite(latitude)||
        Math.abs(longitude)>180||Math.abs(latitude)>90)return failed();
      if(finish())centre(longitude,latitude);
    };
    const locate=()=>{
      if(pending!==request||request.started)return;
      if(!activated())return cancel();
      request.started=true;
      try{
        const geo=browser.isSecureContext&&navigator.geolocation;
        if(!geo?.getCurrentPosition){
          if(finish())alert('Location unavailable','Open this map in a secure browser that supports location.');
          return;
        }
        geo.getCurrentPosition(apply,failed,{maximumAge:0,timeout:12000});
      }catch{failed()}
    };
    alert('Centre on me?', 'Use your location once to centre the map. Map providers can see which area you view.',[
      {text:'Cancel',style:'cancel',onPress:finish},
      {text:'Use location',onPress:locate}
    ],{onDismiss:finish});
  }

  return {press,dispose(){
    disposed=true;
    cancel();
    document.removeEventListener('visibilitychange',cancel);
  }};
}
