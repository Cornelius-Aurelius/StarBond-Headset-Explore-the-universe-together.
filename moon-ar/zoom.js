// HYG 4.1 tiles cover 2 hours in RA and 60 degrees in declination.
const zoomStars=new Map(),zoomTiles=new Map();
let zoomTimer,zoomRequest,zoomRegion='';
function decodeStar([hip,name,ra,dec,pmra,pmdec,mag,distanceLy,con,spectrum,rv]){
  return {hip,id:'HIP '+hip,name,ra,dec,pmra,pmdec,mag,distanceLy,con,spectrum,rv};
}
function updateZoom(view){
  if(field>30){
    if(zoomRegion){zoomRegion='';clearTimeout(zoomTimer);zoomRequest?.abort();zoomStars.clear();skyCache={};}
    return;
  }
  let ra=heading,dec=elevation;
  if(view){
    const ray=A.VectorFromHorizon(new A.Spherical(elevation,heading,1),view.date);
    const eq=A.EquatorFromVector(A.RotateVector(A.Rotation_HOR_EQJ(view.date,view.observer),ray));
    ra=eq.ra*15;dec=eq.dec;
  }
  const aspect=Math.max(skyCanvas.clientWidth,skyCanvas.clientHeight)/Math.max(1,Math.min(skyCanvas.clientWidth,skyCanvas.clientHeight));
  const radius=Math.atan(Math.tan(field*degree/2)*Math.hypot(1,aspect))/degree+1;
  const span=Math.abs(dec)+radius>=90?180:Math.asin(Math.min(1,Math.sin(radius*degree)/Math.cos(dec*degree)))/degree;
  const keys=[];
  for(let i=0;i<12;i++)for(let j=0;j<3;j++){
    const delta=Math.abs((((i*30+15-ra+540)%360)+360)%360-180);
    if(delta<=span+15 && Math.abs(j*60-60-dec)<=radius+30)keys.push(i+'-'+j);
  }
  const region=keys.join('/');
  if(region===zoomRegion)return;
  zoomRegion=region;clearTimeout(zoomTimer);zoomRequest?.abort();
  zoomTimer=setTimeout(async()=>{
    const ctl=zoomRequest=new AbortController(),next=new Map();
    try{
      for(const key of keys){
        let tile=zoomTiles.get(key);
        if(!tile){
          const r=await fetch('data/zoom/'+key+'.json',{signal:ctl.signal});if(!r.ok)throw Error();
          tile=(await r.json()).map(decodeStar);zoomTiles.set(key,tile);
          if(zoomTiles.size>12)zoomTiles.delete(zoomTiles.keys().next().value);
        }
        for(const star of tile)next.set(star.id,star);
      }
      if(ctl.signal.aborted)return;
      zoomStars.clear();for(const [id,star] of next)zoomStars.set(id,star);
      skyCache={};draw();
    }catch{if(!ctl.signal.aborted){zoomStars.clear();skyCache={};draw();status('Deeper stars unavailable for this region. The bright catalogue remains available.');}}
  },160);
}
