'use strict';
let heading=279, elevation=38, field=85, following=false, lastSensor=0;
let skyCache={};
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
function coordinates(item,view){
  if(view){const p=skyPosition(item,view);return [p.azimuth,p.altitude];}
  if(item.hip)return [item.ra*15,item.dec];
  const eq=A.EquatorFromVector(A.GeoVector(item.body,skyTime(),true));
  return [eq.ra*15,eq.dec];
}
function paintSky(ctx,w,h,view){
  const key=[Math.floor(+skyTime()/15000),view?.latitude,view?.longitude].join('/');
  if(skyCache.key!==key)skyCache={key,stars:catalogue.map(item=>({item,angles:coordinates(item,view)}))};
  const bg=ctx.createLinearGradient(0,0,0,h);
  const red=document.body.classList.contains('red');
  bg.addColorStop(0,red?'#100303':'#040918');bg.addColorStop(1,red?'#401919':'#263855');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  const scale=Math.min(w,h)/2/Math.tan(field*degree/2);
  const tilt=elevation*degree;
  function project(lon,lat){
    const angle=(lon-heading)*degree, height=lat*degree;
    const front=Math.cos(height)*Math.cos(angle), up=Math.sin(height);
    const depth=front*Math.cos(tilt)+up*Math.sin(tilt);
    if(depth<=0.01)return null;
    return {x:w/2+scale*Math.cos(height)*Math.sin(angle)/depth,y:h/2-scale*(up*Math.cos(tilt)-front*Math.sin(tilt))/depth};
  }
  if(view && Math.abs(elevation)<89){
    const ground=h/2+scale*Math.tan(tilt);
    ctx.fillStyle='#0a151d';ctx.fillRect(0,ground,w,Math.max(0,h-ground));
    ctx.fillStyle='#b7d3d6';ctx.fillText('True horizon',12,ground-6);
  }
  const indexed=new Map();
  for(const {item,angles} of skyCache.stars){
    if(view && angles[1]<0)continue;
    const p=project(...angles);
    if(!p || p.x<0||p.x>w||p.y<0||p.y>h)continue;
    points.push({...p,item});indexed.set(item.hip,p);
    ctx.fillStyle=red?'#e49488':item.hip?'#e3ecff':'#ffdbab';
    ctx.beginPath();ctx.arc(p.x,p.y,clamp(2-item.mag*.28,.7,3.5),0,2*Math.PI);ctx.fill();
    if(item===selected || (item.name && item.mag<1)){
      ctx.font='13px system-ui';ctx.fillText(nameOf(item),p.x+7,p.y-6);
    }
  }
  if($('lines').getAttribute('aria-pressed')==='true'){
    ctx.strokeStyle='#7798bc88';
    for(const group of lines)for(let i=1;i<group.length;i++){
      const a=indexed.get(group[i-1]),b=indexed.get(group[i]);
      if(a&&b){ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}
    }
  }
}
const skyCanvas=$('sky'), fingers=new Map();
function manual(){following=false;$('follow').textContent='Follow phone';}
function shift(x,y){heading+=x;elevation=clamp(elevation+y,-89,89);draw();}
function zoom(factor){field=clamp(field*factor,5,125);draw();}
$('centre').onclick=()=>{manual();[heading,elevation]=coordinates(selected,frame());draw();};
skyCanvas.style.touchAction='none';
let moved=false;
const span=()=>{const [a,b]=[...fingers.values()];return b?Math.hypot(a.x-b.x,a.y-b.y):0;};
skyCanvas.onpointerdown=e=>{manual();if(!fingers.size)moved=false;skyCanvas.setPointerCapture(e.pointerId);fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});};
skyCanvas.onpointermove=e=>{
  const old=fingers.get(e.pointerId);if(!old)return;
  const before=span(),dx=e.clientX-old.x,dy=e.clientY-old.y;
  if(dx||dy)moved=true;
  fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(before && span())zoom(before/span());else shift(-dx*field/skyCanvas.clientWidth,dy*field/skyCanvas.clientHeight);
};
skyCanvas.onpointerup=skyCanvas.onpointercancel=e=>fingers.delete(e.pointerId);
skyCanvas.addEventListener('click',e=>{if(moved)e.stopImmediatePropagation();},true);
skyCanvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(clamp(e.deltaY,-100,100)*.002));};
skyCanvas.onkeydown=e=>{
  const offsets={ArrowLeft:[-5,0],ArrowRight:[5,0],ArrowUp:[0,5],ArrowDown:[0,-5]};
  if(offsets[e.key]){e.preventDefault();manual();shift(...offsets[e.key]);}
  if(e.key==='+')zoom(.8);if(e.key==='-')zoom(1.25);
};
$('follow').onclick=async()=>{
  if(following){manual();return;}
  if(!frame()){status('Set your location to follow the phone.');return;}
  try{
    if(!window.DeviceOrientationEvent)throw Error();
    if(DeviceOrientationEvent.requestPermission && await DeviceOrientationEvent.requestPermission()!=='granted')throw Error();
    following=true;lastSensor=performance.now();$('follow').textContent='Use touch';status('Waiting for absolute orientation.');
  }catch{status('Phone orientation unavailable. Drag to explore.');}
};
function updateHeading(e){
  if(!following||$('skyView').hidden||!(e.absolute||e.type==='deviceorientationabsolute')||![e.alpha,e.beta,e.gamma].every(Number.isFinite))return;
  const v=SkyCameraMath.orientation(e.alpha,e.beta,e.gamma,screen.orientation?.angle||0)[2];
  lastSensor=performance.now();heading=Math.atan2(v[0],v[1])/degree;elevation=Math.asin(clamp(v[2],-1,1))/degree;
  status('Approximate phone direction');draw();
}
window.addEventListener('deviceorientationabsolute',updateHeading);
window.addEventListener('deviceorientation',updateHeading);
setInterval(()=>{if(following && performance.now()-lastSensor>3500){manual();status('Orientation unavailable. Drag to explore.');}},1000);
function planner(){
  const v=frame(),date=new Date($('planDate').value+'T00:00:00Z');
  if(!v||!Number.isFinite(+date)){$('events').textContent='Set location and date to calculate events.';return;}
  const fmt=t=>t?new Date(t.date).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):'—';
  const rows=['Sun',...planetNames].map(body=>{
    const rise=A.SearchRiseSet(body,v.observer,1,date,1),set=A.SearchRiseSet(body,v.observer,-1,date,1);
    const peak=A.SearchHourAngle(body,v.observer,0,date);
    return body+' · rises '+fmt(rise)+' · sets '+fmt(set)+' · transits '+fmt(peak.time);
  });
  $('events').innerText='Next events from 00:00 UTC, shown in device time.\n\n'+rows.join('\n');
}
$('plannerOpen').onclick=()=>{$('skyMenu').open=false;$('planDate').value=skyTime().toISOString().slice(0,10);planner();$('planner').showModal();};
$('planDate').onchange=planner;
