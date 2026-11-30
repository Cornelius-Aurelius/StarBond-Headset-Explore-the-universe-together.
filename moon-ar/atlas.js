'use strict';
let heading=279, elevation=38, field=85, following=false, lastSensor=0;
let skyCache={};
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
function coordinates(item,view){
  if(view){const p=skyPosition(item,view);return [p.azimuth,p.altitude];}
  if(item.hip || item.deep)return [item.ra*15,item.dec];
  const eq=A.EquatorFromVector(A.GeoVector(item.body,skyTime(),true));
  return [eq.ra*15,eq.dec];
}
function paintSky(ctx,w,h,view){
  updateZoom(view);
  const key=[Math.floor(+skyTime()/15000),view?.latitude,view?.longitude].join('/');
  if(skyCache.key!==key)skyCache={key,stars:[...catalogue,...zoomStars.values()].map(item=>({item,angles:coordinates(item,view)}))};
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
  const indexed=new Map(),labels=[];
  for(const {item,angles} of skyCache.stars){
    if(view && angles[1]<0)continue;
    const p=project(...angles);
    if(!p || p.x<0||p.x>w||p.y<0||p.y>h)continue;
    points.push({...p,item});indexed.set(item.hip,p);
    ctx.fillStyle=red?'#e49488':item.hip?'#e3ecff':'#ffdbab';
    ctx.beginPath();ctx.arc(p.x,p.y,clamp(2-item.mag*.28,.7,3.5),0,2*Math.PI);ctx.fill();
    if(item===selected || (item.name && item.mag<1)){
      labels.push({item,x:p.x+7,y:p.y-6});
    }
  }
  ctx.font='13px system-ui';ctx.fillStyle=red?'#e49488':'#e3ecff';
  const occupied=[];
  for(const l of labels.sort((a,b)=>Number(b.item===selected)-Number(a.item===selected)||a.item.mag-b.item.mag)){
    const span=ctx.measureText(nameOf(l.item)).width;
    l.x=clamp(l.x,2,Math.max(2,w-span-2));l.y=clamp(l.y,14,h-2);
    if(occupied.some(o=>Math.abs(o.y-l.y)<17 && l.x<o.end+4 && l.x+span+4>o.x))continue;
    ctx.fillText(nameOf(l.item),l.x,l.y);occupied.push({x:l.x,y:l.y,end:l.x+span});
  }
  if($('lines').getAttribute('aria-pressed')==='true'){
    ctx.strokeStyle='#7798bc88';
    for(const group of lines)for(let i=1;i<group.length;i++){
      const a=indexed.get(group[i-1]),b=indexed.get(group[i]);
      if(a&&b){ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}
    }
  }
  const angles=coordinates(selected,view);
  $('survey').hidden=!selected.deep;
  $('surveyView').hidden=!selected.deep;
  if(selected.deep)$('survey').href='https://aladin.cds.unistra.fr/AladinLite/?target='+encodeURIComponent(selected.ra*15+' '+selected.dec);
  if($('art').getAttribute('aria-pressed')==='true'){
    const lyre=indexed.get(91262);
    if(lyre){ctx.save();ctx.globalAlpha=.5;ctx.strokeStyle='#d7b3fe';ctx.translate(lyre.x,lyre.y);
      ctx.beginPath();ctx.moveTo(-15,4);ctx.bezierCurveTo(-23,32,23,32,15,4);ctx.moveTo(-15,7);ctx.lineTo(15,7);
      for(let x=-9;x<=9;x+=6){ctx.moveTo(x,7);ctx.lineTo(x,20);}
      ctx.stroke();ctx.restore();}
  }
  $('closeup').hidden=!['Jupiter','Moon'].includes(selected.body);
  $('closeup').textContent=selected.body==='Moon'?'Explore lunar phase':'Explore Jupiter’s moons';
  if(!$('guidance').hidden){
    const offset=((angles[0]-heading+540)%360+360)%360-180;
    const vertical=angles[1]-elevation;
    const separation=Math.acos(clamp(Math.sin(angles[1]*degree)*Math.sin(tilt)+Math.cos(angles[1]*degree)*Math.cos(tilt)*Math.cos(offset*degree),-1,1))/degree;
    const turn=separation<2?'Centred':(separation>90?'Behind you · ':'')+
      (Math.abs(offset)>2?(offset>=0?'turn right ':'turn left ')+number(Math.abs(offset))+'°':'')+
      (Math.abs(vertical)>2?(vertical>=0?' · tilt up ':' · tilt down ')+number(Math.abs(vertical))+'°':'');
    $('guidance').textContent=(following?'Approximate phone pointing · ':'Touch map · ')+nameOf(selected)+' · '+number(separation)+'° from centre · '+turn+(view && angles[1]<0?' · '+nextRise(selected,view):'');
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
$('guide').onclick=()=>{
  $('guidance').hidden=!$('guidance').hidden;
  $('guide').setAttribute('aria-pressed',!$('guidance').hidden);
  draw();
};
const localDate=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const zone=()=> $('zone').value.trim();
const formatTime=d=>d.toLocaleTimeString('en-GB',{timeZone:zone(),hour:'2-digit',minute:'2-digit',timeZoneName:'shortOffset'});
function planner(){
  const v=frame(),out=$('events');out.replaceChildren();$('passes').textContent='';
  if(!v || !$('planDate').value){out.textContent='Set location and date to calculate events.';return;}
  let start,end;try{[start,end]=Planning.night($('planDate').value,zone());}catch{out.textContent='Enter a valid observing-site time zone, such as Australia/Sydney.';return;}
  const text=(tag,value)=>{const el=document.createElement(tag);el.textContent=value;out.append(el);return el;};
  text('p',$('planDate').value+' · '+zone()+' · observer '+number(v.latitude)+'°, '+number(v.longitude)+'°');
  const fmt=t=>t && t.date<end?formatTime(t.date):'—';
  const event=(body,direction)=>A.SearchRiseSet(body,v.observer,direction,start,(end-start)/86400000);
  const twilight=d=>A.SearchAltitude('Sun',v.observer,d,start,(end-start)/86400000,-18);
  text('p','Sunset '+fmt(event('Sun',-1))+' · astronomical dusk '+fmt(twilight(-1))+' · dawn '+fmt(twilight(1))+' · sunrise '+fmt(event('Sun',1)));
  text('p','Noon to noon · violet = above horizon after astronomical dusk; blue = above horizon in brighter sky. Weather and obstructions excluded.');
  const altitude=(body,date)=>{const eq=A.Equator(body,date,v.observer,true,true);return A.Horizon(date,v.observer,eq.ra,eq.dec).altitude;};
  const times=Array.from({length:48},(_,i)=>new Date(+start+(i+.5)*(end-start)/48));
  const solar=times.map(t=>altitude('Sun',t)), dark=solar.map(h=>h<-18);
  if(solar.every(h=>h>0))text('p','Midnight Sun · daylight throughout this observing date.');
  else if(solar.every(h=>h<0))text('p','Polar night · Sun below the horizon throughout this observing date.');
  const slot=10*60000,windows=[];
  let open,above=false,dayOnly=true;
  for(let t=+start;t<+end;t+=slot){
    const date=new Date(t+slot/2),height=skyPosition(selected,{...v,date,rotation:A.Rotation_EQJ_EQD(date)}).altitude,sun=altitude('Sun',date);
    if(height>0){above=true;if(sun<0)dayOnly=false;}
    if(height>=20 && sun<=-18){if(open===undefined)open=t;}
    else if(open!==undefined){windows.push([open,t]);open=undefined;}
  }
  if(open!==undefined)windows.push([open,+end]);
  text('p',nameOf(selected)+' · '+(windows.length?windows.map(([a,b])=>formatTime(new Date(a))+'–'+formatTime(new Date(b))+' ('+Math.round((b-a)/60000)+' min)').join(', '):!above?'Below the horizon all night and day.':dayOnly?'Above the horizon only in daylight.':'No qualifying window.')+' Target at least 20° high, Sun at least 18° below horizon. Ten-minute estimates.');
  for(const body of planetNames){
    text('strong',body);
    const bar=text('div','');bar.className='visibilityBar';
    times.forEach((t,i)=>{const block=document.createElement('i');block.style.background=altitude(body,t)<0?'#161b2d':dark[i]?'#bea8ff':'#627fa8';bar.append(block);});
    const peak=A.SearchHourAngle(body,v.observer,0,start);
    text('small','Rise '+fmt(event(body,1))+' · highest '+fmt(peak.time)+(peak.time.date<end?' ('+Math.round(peak.hor.altitude)+'°)':'')+' · set '+fmt(event(body,-1)));
  }
}
$('zone').value=Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';
for(const name of (Intl.supportedValuesOf?.('timeZone')||['Europe/London','Australia/Sydney','UTC'])){
  const opt=document.createElement('option');opt.value=name;$('zones').append(opt);
}
$('zone').onchange=planner;
$('plannerOpen').onclick=()=>{
  $('skyMenu').open=false;
  let p;try{p=Planning.localParts(skyTime(),zone());}catch{p=Planning.localParts(skyTime(),'UTC');}
  const day=new Date(Date.UTC(+p.year,+p.month-1,+p.day-(+p.hour<12?1:0)));
  $('planDate').value=day.toISOString().slice(0,10);planner();$('planner').showModal();
};
$('planDate').onchange=planner;
$('passBtn').onclick=async()=>{
  const v=frame(),out=$('passes');if(!v){out.textContent='Enter your observing coordinates first.';return;}
  const select=$('satelliteChoice'),id=select.value,name=select.selectedOptions[0].textContent;
  out.textContent='Loading '+name+' orbital elements…';
  try{
    const response=await fetch('https://celestrak.org/NORAD/elements/gp.php?CATNR='+id+'&FORMAT=TLE',{signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw Error();
    const rows=(await response.text()).trim().split(/\r?\n/);
    const orbit=satellite.twoline2satrec(rows.find(l=>l.startsWith('1 '+id)),rows.find(l=>l.startsWith('2 '+id)));
    const epoch=(orbit.jdsatepoch-2440587.5)*86400000;
    const [start,end]=Planning.night($('planDate').value,zone());
    if(!Number.isFinite(epoch)||Math.abs(+start-epoch)>6*86400000){out.textContent='Current elements are outside the seven-day prediction window for this night.';return;}
    const site={latitude:v.latitude*degree,longitude:v.longitude*degree,height:0},passes=[];
    let active;
    for(let n=0;n<=(end-start)/60000;n++){
      const date=new Date(+start+n*60000),state=satellite.propagate(orbit,date);
      if(!state.position)throw Error();
      const look=satellite.ecfToLookAngles(site,satellite.eciToEcf(state.position,satellite.gstime(date)));
      const alt=look.elevation/degree;
      if(alt>0){if(!active)active={start:date,peak:alt,from:Math.round(look.azimuth/degree)};active.peak=Math.max(active.peak,alt);active.end=date;active.to=Math.round(look.azimuth/degree);}
      else if(active){passes.push(active);active=null;}
    }
    if(active)passes.push(active);
    out.textContent=name+' · CelesTrak epoch '+new Date(epoch).toISOString().slice(0,16)+' UTC. Geometric passes, one-minute samples; illumination unverified. '+passes.map(p=>formatTime(p.start)+'–'+formatTime(p.end)+' ('+Math.round(p.peak)+'° peak, azimuth '+p.from+'° to '+p.to+'°)').join(' · ');
  }catch{out.textContent=name+' orbital data unavailable or site date invalid.';}
};

let riseCache={};
function nextRise(item,v){
  const key=[item.id,v.latitude,v.longitude,Math.floor(+v.date/60000)].join('/');
  if(riseCache.key===key)return riseCache.label;
  let rise;
  if(item.body)rise=A.SearchRiseSet(item.body,v.observer,1,v.date,2)?.date;
  else {
    for(let step=1;step<=96;step++){
      const date=new Date(+v.date+step*900000);
      if(skyPosition(item,{...v,date,rotation:A.Rotation_EQJ_EQD(date)}).altitude>=0){rise=date;break;}
    }
  }
  const label=rise?'below horizon · next above horizon by '+rise.toLocaleString():'below horizon · no rise in search window';
  riseCache={key,label};return label;
}
$('art').onclick=()=>{$('art').setAttribute('aria-pressed',$('art').getAttribute('aria-pressed')!=='true');draw();};
$('closeup').onclick=()=>{
  const date=skyTime();
  if(selected.body==='Moon'){
    const light=A.Illumination('Moon',date),angle=A.MoonPhase(date);
    $('systemTitle').textContent='Moon · phase illustration';
    $('systemNote').textContent='North-up schematic at the selected time. Apparent rotation in your sky depends on your location.';
    const canvas=document.createElement('canvas');canvas.width=canvas.height=160;
    canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Lunar phase illumination diagram');
    const ctx=canvas.getContext('2d'),img=ctx.createImageData(160,160);
    for(let y=0;y<160;y++)for(let x=0;x<160;x++){
      const dx=(x-79.5)/76,dy=(y-79.5)/76,z=1-dx*dx-dy*dy;if(z<0)continue;
      const lit=dx*Math.sin(angle*degree)-Math.sqrt(z)*Math.cos(angle*degree)>0;
      const colour=lit?212:42,at=4*(160*y+x);img.data.set([colour,colour,colour,255],at);
    }
    ctx.putImageData(img,0,0);const note=document.createElement('p');note.textContent=(light.phase_fraction*100).toFixed(1)+'% illuminated · '+(angle<180?'waxing':'waning');
    $('moonSystem').replaceChildren(canvas,note);$('systemDialog').showModal();return;
  }
  $('systemTitle').textContent='Jupiter and its moons';$('systemNote').textContent='East–west projection at the selected time. Each row is centred on Jupiter.';
  const moons=A.JupiterMoons(date);
  const earth=A.GeoVector(A.Body.Jupiter,date,true);
  const ra=Math.atan2(earth.y,earth.x);
  const scale=149597870.7/71492;
  const names=['io','europa','ganymede','callisto'];
  $('moonSystem').replaceChildren();
  names.forEach(name=>{
    const p=moons[name],offset=(-Math.sin(ra)*p.x+Math.cos(ra)*p.y)*scale;
    const row=document.createElement('div');
    row.textContent=name[0].toUpperCase()+name.slice(1)+' · '+Math.abs(offset).toFixed(1)+' Jupiter radii '+(offset<0?'west':'east');
    const track=document.createElement('div');track.className='moonTrack';
    const spot=document.createElement('b');spot.textContent='●';spot.style.left=clamp(50+offset*1.7,2,98)+'%';track.append(spot);row.append(track);$('moonSystem').append(row);
  });$('systemDialog').showModal();
};

let surveyFrame;
function renderSurvey(){
  const {ra,dec,fov}=surveyFrame;
  const query=new URLSearchParams({hips:'CDS/P/DSS2/color',width:'512',height:'512',ra,dec,fov,projection:'TAN',format:'jpg'});
  const image=$('surveyImage');image.hidden=true;
  $('surveyLoading').textContent='Loading survey image…';
  image.onload=()=>{image.hidden=false;$('surveyLoading').textContent='J2000 RA '+ra.toFixed(2)+'°, Dec '+dec.toFixed(2)+'° · field '+fov+'°';};
  image.onerror=()=>{$('surveyLoading').textContent='Survey unavailable. Close to continue with the rendered sky.';};
  image.alt='DSS2 photographic survey at the displayed coordinates';
  image.src='https://alasky.cds.unistra.fr/hips-image-services/hips2fits?'+query;
}
function centreSurvey(){surveyFrame={ra:selected.ra*15,dec:selected.dec,fov:1};renderSurvey();}
$('surveyView').onclick=()=>{$('surveyTitle').textContent=nameOf(selected)+' · survey';centreSurvey();$('surveyDialog').showModal();};
$('surveyHome').onclick=centreSurvey;
for(const [id,dx,dy,factor] of [['East',1,0,1],['West',-1,0,1],['North',0,1,1],['South',0,-1,1],['In',0,0,.5],['Out',0,0,2]]){
  $('survey'+id).onclick=()=>{
    const f=surveyFrame;f.ra=(360+f.ra+dx*f.fov*.5/Math.max(.1,Math.cos(f.dec*degree)))%360;
    f.dec=clamp(f.dec+dy*f.fov*.5,-90,90);f.fov=clamp(f.fov*factor,.125,8);renderSurvey();
  };
}
