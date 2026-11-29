'use strict';
const $ = id => document.getElementById(id);
const A = Astronomy;
const degree = Math.PI / 180;
const planetNames = ['Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune'];
const lines = [[91262,91971,92420,93194,92791,91971],[102098,100453,95947],[102098,97165],[97649,97278],[97649,98036]];
const number = value => Math.round(value * 10) / 10;
let catalogue = [], selected, points = [], memories = [], snapshot, live = true;
let locationSource="user entered";
let database, historicalTime, replaySite;
const status = message => { $('status').textContent = message; };
const nameOf = item => item.name || item.id;
const itemFor = id => catalogue.find(item => item.id === id) || zoomStars.get(id);
const stamp = date => date.toISOString().slice(0,16);
const skyTime = () => live ? new Date() : historicalTime || new Date($('time').value + ':00Z');
const frame = () => {
  const date = skyTime();
  const latitude = replaySite ? replaySite.latitude : $('lat').valueAsNumber;
  const longitude = replaySite ? replaySite.longitude : $('lon').valueAsNumber;
  if (!Number.isFinite(+date) || date.getUTCFullYear() < 1700 || date.getUTCFullYear() > 2600 ||
      !Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
      !Number.isFinite(longitude) || Math.abs(longitude) > 180) return null;
  return { date, latitude, longitude, observer: new A.Observer(latitude, longitude, 0), rotation: A.Rotation_EQJ_EQD(date) };
};

function skyPosition(item, view) {
  let ra, dec, distanceLy = item.distanceLy;
  if (item.hip || item.deep) {
    const alpha = item.ra * 15 * degree, delta = item.dec * degree;
    const years = (+view.date - Date.UTC(2000,0,1,12)) / (365.25 * 86400000);
    const a = item.pmra * degree / 3600000 * years;
    const d = item.pmdec * degree / 3600000 * years;
    const radial = distanceLy ? item.rv * 31557600 * years / (distanceLy * 9.46073047258e12) : 0;
    const radius = 1 + radial;
    const x = radius * Math.cos(delta)*Math.cos(alpha) - a*Math.sin(alpha) - d*Math.sin(delta)*Math.cos(alpha);
    const y = radius * Math.cos(delta)*Math.sin(alpha) + a*Math.cos(alpha) - d*Math.sin(delta)*Math.sin(alpha);
    const z = radius * Math.sin(delta) + d*Math.cos(delta);
    const direction = A.EquatorFromVector(A.RotateVector(view.rotation, new A.Vector(x,y,z,A.MakeTime(view.date))));
    ({ra,dec} = direction);
  } else {
    const eq = A.Equator(item.body, view.date, view.observer, true, true);
    ({ra,dec} = eq);
    const geocentric = A.GeoVector(item.body, view.date, true);
    distanceLy = Math.hypot(geocentric.x, geocentric.y, geocentric.z) * 149597870.7 / 9.46073047258e12;
  }
  const horizon = A.Horizon(view.date, view.observer, ra, dec);
  return { ra, dec, distanceLy, altitude: horizon.altitude, azimuth: horizon.azimuth };
}

function draw() {
  if (!selected || $('skyView').hidden) return;
  const view = frame();
  const canvas = $('sky');
  const width = canvas.clientWidth, height = canvas.clientHeight;
  const density = Math.min(2, devicePixelRatio);
  canvas.width = width * density;
  canvas.height = height * density;
  const ctx = canvas.getContext('2d');
  ctx.scale(density,density);
  points = [];
  paintSky(ctx,width,height,view);
  $('record').disabled = !view;
  if (!view) {
    $('direction').textContent = 'Set location for local bearings.';
    $('skyLabel').textContent = 'Celestial atlas · equatorial coordinates';
    return;
  }
  const where = skyPosition(selected,view);
  const direction = ['N','NE','E','SE','S','SW','W','NW'][Math.round(where.azimuth/45)%8];
  $('direction').textContent = where.altitude < 0
    ? `Below horizon by ${number(-where.altitude)}° · ${direction} ${number(where.azimuth)}°`
    : `Look ${direction} ${number(where.azimuth)}° · ${number(where.altitude)}° above horizon`;
  $('skyLabel').textContent = `${live?'Live sky':'Simulated sky'} · ${stamp(view.date).replace('T',' ')} UTC · rendered sky`;
}

function choose(item) {
  selected = item;
  $('target').value = nameOf(item);
  $('object').textContent = nameOf(item);
  $('source').textContent = item.deep ? item.id+' · OpenNGC' : item.hip ? `${item.id} · HYG 4.1` : `Solar system · ${item.id}`;
  $('info').textContent = item.deep ? item.alias+' · '+item.con : item.hip
    ? [item.con, item.spectrum, `Magnitude ${item.mag}`, item.distanceLy && `≈ ${item.distanceLy} light-years`].filter(Boolean).join(' · ')
    : 'Topocentric position from Astronomy Engine';
  const count = memories.filter(record => record.object.id === item.id).length;
  $('ancestral').textContent = count ? `${count} family ${count === 1?'record':'records'} for this object` : 'No family records for this object yet';
  draw();
}
function viewFamily(show) {
  $('cameraView').hidden = true;
  $('skyMenu').open = false;
  document.body.classList.remove('camera-first');
  $('cameraTab').setAttribute('aria-pressed',false);
  document.dispatchEvent(new Event('starbond:closecamera'));
  $('familyView').hidden = !show;
  $('skyView').hidden = show;
  $('timeline').setAttribute('aria-pressed',show);
  $('live').setAttribute('aria-pressed',!show);
  if (show) renderTimeline(); else draw();
}
function openDatabase() {
  return new Promise((resolve,reject) => {
    const request = indexedDB.open('starbond',1);
    request.onupgradeneeded = () => request.result.createObjectStore('observations',{keyPath:'id'});
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
function dbRequest(request) {
  return new Promise((resolve,reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
function normaliseRecord(record) {
  if (!record) return record;
  return {...record,media:record.media.map(m=>m.blob ? m : {
    name:m.name,type:m.type,blob:new Blob([Uint8Array.from(atob(m.base64),c=>c.charCodeAt(0))],{type:m.type})
  })};
}
const savedStore = () => database.transaction('observations').objectStore('observations');
async function getRecord(id) { return normaliseRecord(await dbRequest(savedStore().get(id))); }
async function readRecords() {
  const records=[];
  for(const id of await dbRequest(savedStore().getAllKeys())) {
    const r=await dbRequest(savedStore().get(id));
    if(r) records.push({...r,media:r.media.map(({name,type})=>({name,type}))});
  }
  return records;
}
async function exportRecords() {
  const records=[];
  for(const id of await dbRequest(savedStore().getAllKeys())) {
    const raw=await dbRequest(savedStore().get(id));
    if(!raw) throw Error('Collection changed. Retry export.');
    if(raw.media.some(m=>!m.blob)){
      // Migrate legacy media one observation at a time to disk-backed blobs.
      await new Promise((resolve,reject)=>{
        const tx=database.transaction('observations','readwrite');
        const store=tx.objectStore('observations'), current=store.get(id);
        current.onsuccess=()=>{if(current.result?.media.some(m=>!m.blob))store.put(normaliseRecord(current.result));};
        tx.oncomplete=resolve; tx.onabort=()=>reject(tx.error);
      });
    }
    records.push(await getRecord(id));
  }
  return records;
}
function writeRecords(records) {
  return new Promise((resolve,reject) => {
    const tx = database.transaction('observations','readwrite');
    for (const record of records) tx.objectStore('observations').add(record);
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error || Error('Write aborted'));
  });
}
const makeButton = (parent,label,action) => {
  const button = document.createElement('button');
  button.textContent = label;
  button.onclick = action;
  parent.append(button);
};
function download(blob,name) {
  const anchor = document.createElement('a');
  anchor.href = URL.createObjectURL(blob);
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(anchor.href),1000);
}
function savedStar(record){
  const star=record.object.star;
  if(!star || !Number.isInteger(star.hip) || record.object.id!=='HIP '+star.hip || ![star.ra,star.dec,star.pmra,star.pmdec,star.rv,star.mag].every(Number.isFinite))return null;
  return {...star,id:record.object.id,name:record.object.name,body:undefined,deep:false};
}
function revisit(record,historical) {
  const item = itemFor(record.object.id) || savedStar(record);
  if (!item) { status('This catalogue does not contain the saved object. Its identifier is still in your archive.'); return; }
  live = !historical;
  if (historical) {
    replaySite = {latitude:record.latitude,longitude:record.longitude};
    historicalTime = new Date(record.observedAt);
    $('time').value = stamp(historicalTime);
  } else { replaySite = undefined; $('time').value = ''; }
  viewFamily(false);
  choose(item);
  $('centre').click();
  if(historical && record.locationPrecision==='omitted') status('Historical celestial atlas. The observing site was omitted, so local bearings are unavailable.');
  else if(historical && record.locationPrecision==='approximate') status('Historical reconstruction at the rounded site.');
  else if(!historical && frame() && skyPosition(item,frame()).altitude<0) status(nextRise(item,frame()));
}
function focusEntry(id){
  $('filter').value='';renderTimeline();const entry=$('memory-'+id);entry?.focus();entry?.scrollIntoView({block:'center'});
}
async function updateEntry(id,edit){
  try{
    await new Promise((resolve,reject)=>{
      const tx=database.transaction('observations','readwrite'),store=tx.objectStore('observations'),read=store.get(id);
      read.onsuccess=()=>{if(!read.result)return;const updated=edit(read.result);if(updated)store.put(updated);else store.delete(id);};
      tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
    });
    memories=await readRecords();renderTimeline();
  }catch(e){archiveNote('Change failed. '+e.message);}
}
function renderFamilyMap(){
  const svg=$('familyMap').querySelector('svg');svg.replaceChildren();
  const ns='http://www.w3.org/2000/svg',groups=new Map();
  for(const record of memories){
    const item=itemFor(record.object.id) || savedStar(record);if(!item)continue;
    let ra=item.ra,dec=item.dec;
    if(item.body){const eq=A.EquatorFromVector(A.GeoVector(item.body,new Date(record.observedAt),true));ra=eq.ra;dec=eq.dec;}
    const key=[record.object.id,ra,dec].join('/');if(groups.has(key))continue;groups.set(key,true);
    const dot=document.createElementNS(ns,'circle');dot.setAttribute('cx',360-ra*15);dot.setAttribute('cy',90-dec);
    dot.setAttribute('r',4);dot.setAttribute('fill','#83caff');dot.setAttribute('tabindex','0');dot.setAttribute('role','button');
    dot.setAttribute('aria-label',record.object.name+' · '+record.observer);const title=document.createElementNS(ns,'title');title.textContent=record.object.name;dot.append(title);
    dot.onclick=()=>focusEntry(record.id);dot.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();focusEntry(record.id);}};svg.append(dot);
  }
}
function renderTimeline() {
  const entries = $('entries');
  entries.replaceChildren();
  const query = $('filter').value.trim().toLowerCase();
  renderFamilyMap();
  const matches = memories.filter(r => [r.observer,r.relationship,r.companions,r.memory,r.object.name,r.object.id].join(' ').toLowerCase().includes(query));
  if (!matches.length) entries.textContent = query ? 'No matching records.' : 'Your saved stargazing experiences will appear here.';
  for (const record of [...matches].sort((a,b) => b.observedAt.localeCompare(a.observedAt))) {
    const entry = document.createElement('article');
    entry.className = 'entry'; entry.id='memory-'+record.id; entry.tabIndex=-1;
    const heading = document.createElement('h2');
    heading.textContent = `${record.object.name} · ${record.observer}`;
    const details = document.createElement('p');
    details.textContent = [new Date(record.observedAt).toLocaleString(),record.relationship,record.companions].filter(Boolean).join(' · ');
    const memory = document.createElement('p');
    memory.textContent = record.memory;
    entry.append(heading,details,memory);
    makeButton(entry,'Find it from here',() => revisit(record,false));
    makeButton(entry,'Replay their sky',() => revisit(record,true));
    makeButton(entry,'Add my observation',() => {
      revisit(record,false);
      if (!frame() || selected.id !== record.object.id) {status('Set your observing location before adding an observation.');return;}
      $('record').click();
      if ($('capture').open) snapshot.parentObservationId=record.id;
    });
    if(record.parentObservationId){
      const parent=memories.find(m=>m.id===record.parentObservationId);
      if(parent) makeButton(entry,'Earlier observation · '+parent.observer,()=>focusEntry(parent.id));
      else {const note=document.createElement('p');note.textContent='Earlier observation is outside this collection.';entry.append(note);}
    }
    for(const child of memories.filter(m=>m.parentObservationId===record.id))
      makeButton(entry,'Linked observation · '+child.observer,()=>focusEntry(child.id));
    if(Array.isArray(record.amendments) && record.amendments.length) for(const change of record.amendments){
      const note=document.createElement('p');note.textContent='Correction · '+change.time+' · '+change.note;entry.append(note);
    }
    makeButton(entry,'Add correction',async()=>{
      const note=prompt('Correction to append. The original observation stays in the archive.');
      if(note?.trim()) await updateEntry(record.id,r=>({...r,amendments:[...(r.amendments||[]),{time:new Date().toISOString(),note:note.trim().slice(0,12000)}]}));
    });
    makeButton(entry,'Delete observation',async()=>{
      if(confirm('Delete this observation and its media from this device? Linked observations keep their original reference. Exported copies remain with their owners.')) await updateEntry(record.id,()=>null);
    });
    record.media.forEach((media,index) => {
      makeButton(entry,'Remove '+media.name,async()=>{
        if(confirm('Remove this attachment from the local record?')) await updateEntry(record.id,r=>({...r,media:r.media.filter((_,i)=>i!==index)}));
      });
      makeButton(entry,'Preview '+media.name,async()=>{
        const full=await getRecord(record.id), blob=full.media[index].blob;
        const tag=media.type.startsWith('image/')?'img':media.type.startsWith('audio/')?'audio':'video';
        const dialog=document.createElement('dialog'),player=document.createElement(tag), close=document.createElement('button');
        const url=URL.createObjectURL(blob);player.src=url;player.controls=true;player.alt=media.name;player.style.maxWidth='100%';close.textContent='Close preview';close.onclick=()=>dialog.close();
        dialog.append(player,close);document.body.append(dialog);dialog.onclose=()=>{dialog.remove();URL.revokeObjectURL(url);};dialog.showModal();
      });
      makeButton(entry,'Save '+media.name,async () => {
        const full=await getRecord(record.id);
        download(full.media[index].blob,media.name);
      });
    });
    entries.append(entry);
  }
}
async function digest(value) {
  const hash = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
  return [...new Uint8Array(hash)].map(byte => byte.toString(16).padStart(2,'0')).join('');
}
const base64File = file => new Promise((resolve,reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result.split(',')[1]);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
});
const finite = (value,min,max) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
const shortText = (value,max) => typeof value === 'string' && value.length <= max;
function validRecord(record) {
  return record && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(record.id) &&
    shortText(record.observedAt,24) && /^\d{4}-\d\d-\d\dT/.test(record.observedAt) && finite(Date.parse(record.observedAt),Date.UTC(1700,0,1),Date.UTC(2601,0,1)-1) &&
    record.object && shortText(record.object.id,80) && shortText(record.object.name,120) && shortText(record.object.catalogue,80) &&
    (record.amendments===undefined || Array.isArray(record.amendments) && record.amendments.every(a=>a && shortText(a.time,24) && shortText(a.note,12000))) &&
    shortText(record.observer,120) && record.observer.trim() && shortText(record.relationship,120) &&
    shortText(record.companions,250) && shortText(record.memory,12000) &&
    ((record.locationPrecision==='omitted' && [record.latitude,record.longitude,record.altitude,record.azimuth].every(v=>v===null)) ||
    (finite(record.latitude,-90,90) && finite(record.longitude,-180,180) && finite(record.altitude,-90,90) && finite(record.azimuth,0,360))) &&
    (record.distanceLy === null || finite(record.distanceLy,0,1e12)) &&
    Array.isArray(record.media) && record.media.length <= 30 && record.media.every(media =>
      media && shortText(media.name,255) && typeof media.type === 'string' && /^(image|video|audio)\//.test(media.type) &&
      (media.blob instanceof Blob || typeof media.base64 === 'string' && media.base64.length % 4 === 0 && /^[A-Za-z0-9+/]*={0,2}$/.test(media.base64)));
}
$('record').onclick = () => {
  const view = frame();
  if (!selected || !view || !database) { status('Local record storage is unavailable.'); return; }
  const position = skyPosition(selected,view);
  snapshot = {
    object:{id:selected.id,name:nameOf(selected),catalogue:selected.deep?'OpenNGC / Messier':selected.hip?'HYG 4.1 / Hipparcos':'Astronomy Engine 2.1.19'},observedAt:view.date.toISOString(),
    latitude:view.latitude,longitude:view.longitude,altitude:position.altitude,azimuth:position.azimuth,distanceLy:position.distanceLy
  };
  if(selected.hip && !catalogue.some(item=>item.id===selected.id))snapshot.object.star={...selected};
  $('snapshot').textContent = `${snapshot.object.name} · ${snapshot.observedAt}${live?'':' · selected sky time'}`;
  $('capture').showModal();
};
$('cancel').onclick = () => $('capture').close();
$('form').onsubmit = async event => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const form=event.currentTarget;
  const files = ['media','photo','voice'].flatMap(field=>[...form.elements[field].files]);
  const precision=data.get('precision');
  if(precision!=='exact' && files.length){alert('Remove attachments or select exact location to include original files.');return;}
  if (files.length > 30 || files.reduce((size,file) => size+file.size,0) > 20e6 || files.some(file => !/^(image|video|audio)\//.test(file.type))) {
    alert('Choose up to 30 image, video or audio files totalling 20 MB.'); return;
  }
  const submit = event.submitter;
  submit.disabled = true;
  try {
    const observation = {...snapshot,id:crypto.randomUUID(),media:files.map(file => ({name:file.name,type:file.type,blob:file}))};
    observation.locationPrecision=precision;
    observation.guidance=snapshot.guidance || (following?'approximate phone sensors':'touch navigation');
    observation.provenance={message:'observer entered',time:live?'device clock':'selected simulation time',direction:'calculated',distance:'catalogue or ephemeris estimate',location:precision==='omitted'?'omitted':replaySite?'historical record':locationSource};
    if(precision==='approximate'){
      observation.latitude=Math.round(observation.latitude);observation.longitude=Math.round(observation.longitude);
      const date=new Date(observation.observedAt), v={date,latitude:observation.latitude,longitude:observation.longitude,rotation:A.Rotation_EQJ_EQD(date),observer:new A.Observer(observation.latitude,observation.longitude,0)};
      const pos=skyPosition(selected,v); observation.azimuth=pos.azimuth;observation.altitude=pos.altitude;observation.distanceLy=pos.distanceLy;
    } else if(precision==='omitted'){
      for(const key of ['latitude','longitude','azimuth','altitude','distanceLy']) observation[key]=null;
    }
    for (const field of ['observer','relationship','companions','memory']) observation[field] = data.get(field).trim();
    if (!validRecord(observation)) throw Error('Check the observer name and attachment filenames.');
    await writeRecords([observation]);
    memories = await readRecords();
    $('form').reset();
    $('capture').close();
    choose(selected);
    status('Experience saved in this browser.');
  } catch (error) { alert(error.message || 'The observation could not be saved.'); }
  finally { submit.disabled = false; }
};
const archiveNote = message => { $('archiveNote').textContent=message; };
function archiveBusy(busy) { for(const id of ['export','import','verify']) $(id).disabled=busy; }
$('export').onclick = async () => {
  archiveBusy(true);
  try {
    const file=await StarArchive.pack(await exportRecords(),archiveNote);
    download(file,'starbond-family.sbar');
    archiveNote('Export initiated. Choose Verify downloaded archive to check the saved file.');
  } catch(e) { archiveNote(e.message || 'Export failed. Retry after freeing storage.'); }
  finally { archiveBusy(false); }
};
let verifyOnly=false;
for(const id of ['import','verify']) $(id).onclick=()=>{verifyOnly=id==='verify';$('archiveFile').click();};
$('archiveFile').onchange = async event => {
  const file=event.target.files[0], verify=verifyOnly;
  event.target.value=''; verifyOnly=false;
  if(!file) return;
  archiveBusy(true);
  try {
    let records;
    if(await file.slice(0,6).text()===StarArchive.magic) {
      records=await StarArchive.unpack(file,validRecord,archiveNote);
    } else {
      if(file.size>100e6) throw Error('Large legacy JSON archive. Use the offline reader on a computer to convert it to .sbar, then retry.');
      const archive=JSON.parse(await file.text());
      if(typeof archive.payload!=='string'||archive.checksum?.algorithm!=='SHA-256'||await digest(archive.payload)!==archive.checksum.hex) throw Error('Archive integrity check failed.');
      const data=JSON.parse(archive.payload);
      if(data.format!=='starbond.archive'||data.version!==1||!Array.isArray(data.records)||!data.records.every(validRecord)) throw Error('Unsupported archive contents.');
      records=data.records.map(normaliseRecord);
    }
    if(verify){archiveNote('Archive verified: '+records.length+' observations.');return;}
    const count=await StarArchive.merge(records,{get:getRecord,add:writeRecords,capacity:async()=>navigator.storage?.estimate?.().catch(()=>null)},archiveNote);
    memories=await readRecords();renderTimeline();
    archiveNote('Restored '+count+' records. Archive verified.');
  } catch(e) { archiveNote(e.name==='QuotaExceededError'?'Insufficient storage. Free space and retry the same file.':e.message || 'Restore interrupted. Retry the same file.'); }
  finally { archiveBusy(false); }
};
$('filter').oninput = renderTimeline;
$('live').onclick = () => viewFamily(false);
$('timeline').onclick = () => viewFamily(true);
$('night').onclick = () => $('night').setAttribute('aria-pressed',document.body.classList.toggle('red'));
$('night').addEventListener('click',draw);
$('lines').onclick = () => { $('lines').setAttribute('aria-pressed',$('lines').getAttribute('aria-pressed') !== 'true'); draw(); };
$('full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen(); else await $('sky').parentElement.requestFullscreen();
  } catch { status('Full screen is unavailable in this browser.'); }
};
for (const id of ['lat','lon']) $(id).oninput = () => {locationSource="user entered";replaySite=undefined;draw();};
$('time').onchange = () => {historicalTime = undefined; live = !$('time').value; draw();};
$('now').onclick = () => {replaySite=undefined;live = true; $('time').value = ''; draw();};
$('locate').onclick = () => {
  if (!navigator.geolocation) { status('Location services are unavailable. Enter coordinates manually.'); return; }
  navigator.geolocation.getCurrentPosition(({coords}) => {
    replaySite=undefined;
    locationSource='device location';
    $('lat').value = coords.latitude; $('lon').value = coords.longitude;
    $('locationNote').textContent = 'Device location is used for the current view.';
    draw();
  },() => status('Location unavailable. Enter coordinates manually.'),{timeout:10000});
};
$('target').onchange = () => {
  const key = $('target').value.trim().toLowerCase();
  const [result]=Planning.search([...catalogue,...zoomStars.values()],key);
  if (result) { choose(result); status(''); }
  else status('Object unavailable in this prototype catalogue. Try Vega, Mars or a HIP identifier.');
};
$('sky').onclick = event => {
  const rect = $('sky').getBoundingClientRect();
  const x = event.clientX-rect.left,y = event.clientY-rect.top;
  const closest = points.reduce((best,p) => {
    const distance = Math.hypot(p.x-x,p.y-y);
    return distance < best.distance ? {item:p.item,distance} : best;
  },{distance:14});
  if (closest.item) choose(closest.item);
};
new ResizeObserver(draw).observe($('sky').parentElement);
setInterval(() => { if (live && !document.hidden && !$('skyView').hidden) draw(); },15000);

async function start() {
  const response = await fetch('data/stars.json');
  if (!response.ok) throw Error('Sky catalogue could not load.');
  catalogue = (await response.json()).map(decodeStar);
  catalogue.push(...await (await fetch('data/messier.json')).json());
  planetNames.forEach((name,index) => catalogue.push({name,body:A.Body[name],id:'NAIF '+[301,199,299,499,599,699,799,899][index],mag:0}));
  for (const item of catalogue.filter(item => item.name)) {
    const option = document.createElement('option'); option.value = item.name; $('targets').append(option);
  }
  choose(itemFor('HIP 91262'));
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(error => console.info('Offline caching unavailable:',error.message));
  database = await openDatabase();
  memories = await readRecords();
  choose(selected);
}
start().catch(error => status(error.message || 'StarBond could not start.'));
