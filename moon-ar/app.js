'use strict';
const $ = id => document.getElementById(id);
const A = Astronomy;
const degree = Math.PI / 180;
const planetNames = ['Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune'];
const lines = [[91262,91971,92420,93194,92791,91971],[102098,100453,95947],[102098,97165],[97649,97278],[97649,98036]];
const number = value => Math.round(value * 10) / 10;
let catalogue = [], selected, points = [], memories = [], snapshot, live = true;
let database, historicalTime;
const status = message => { $('status').textContent = message; };
const nameOf = item => item.name || item.id;
const itemFor = id => catalogue.find(item => item.id === id);
const stamp = date => date.toISOString().slice(0,16);
const skyTime = () => live ? new Date() : historicalTime || new Date($('time').value + ':00Z');
const frame = () => {
  const date = skyTime();
  const latitude = $('lat').valueAsNumber;
  const longitude = $('lon').valueAsNumber;
  if (!Number.isFinite(+date) || date.getUTCFullYear() < 1700 || date.getUTCFullYear() > 2600 ||
      !Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
      !Number.isFinite(longitude) || Math.abs(longitude) > 180) return null;
  return { date, latitude, longitude, observer: new A.Observer(latitude, longitude, 0), rotation: A.Rotation_EQJ_EQD(date) };
};

function skyPosition(item, view) {
  let ra, dec, distanceLy = item.distanceLy;
  if (item.hip) {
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
  if (!view) {
    $('direction').textContent = 'Enter a valid location and UTC date.';
    $('record').disabled = true;
    return;
  }
  $('record').disabled = false;
  const red = document.body.classList.contains('red');
  const cx = width/2, cy = height/2, radius = Math.max(20,Math.min(width,height)*0.40);
  const background = ctx.createRadialGradient(cx,cy,10,cx,cy,radius*1.35);
  background.addColorStop(0,red?'#27090b':'#192043');
  background.addColorStop(1,red?'#100303':'#060915');
  ctx.fillStyle = background;
  ctx.fillRect(0,0,width,height);
  ctx.strokeStyle = red?'#693239':'#414a72';
  for (const fraction of [1,2/3,1/3]) {
    ctx.beginPath(); ctx.arc(cx,cy,radius*fraction,0,Math.PI*2); ctx.stroke();
  }
  ctx.fillStyle = red?'#ff9a90':'#bdc7ea';
  ctx.font = '13px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText('N',cx,cy-radius-9); ctx.fillText('S',cx,cy+radius+16);
  ctx.fillText('E',cx+radius+14,cy+4); ctx.fillText('W',cx-radius-14,cy+4);
  const positions = new Map();
  for (const item of catalogue) {
    const position = skyPosition(item,view);
    if (position.altitude < 0) continue;
    const r = radius * (90-position.altitude)/90;
    const az = position.azimuth * degree;
    const point = {item,x:cx+r*Math.sin(az),y:cy-r*Math.cos(az)};
    positions.set(item.id,point);
    points.push(point);
  }
  if ($('lines').getAttribute('aria-pressed') === 'true') {
    ctx.strokeStyle = red?'#a64b49':'#727eba';
    for (const group of lines) {
      for (let i=1;i<group.length;i++) {
        const from = positions.get('HIP '+group[i-1]), to = positions.get('HIP '+group[i]);
        if (!from || !to) continue;
        ctx.beginPath();ctx.moveTo(from.x,from.y);ctx.lineTo(to.x,to.y);ctx.stroke();
      }
    }
  }
  for (const {item,x,y} of points) {
    const active = selected === item;
    const size = active ? 4 : Math.max(.65, 2.2-item.mag*.35);
    ctx.fillStyle = red?'#ff9a90':item.hip?'#e0e8ff':'#ffcf98';
    ctx.beginPath();ctx.arc(x,y,size,0,Math.PI*2);ctx.fill();
    if (active) {
      ctx.strokeStyle = red?'#ff9a90':'#b9a7ff';
      ctx.strokeRect(x-10,y-10,20,20);
    }
    if (active || (item.name && item.mag <= 1.1)) ctx.fillText(nameOf(item),x,y-12);
  }
  const where = skyPosition(selected,view);
  const direction = ['N','NE','E','SE','S','SW','W','NW'][Math.round(where.azimuth/45)%8];
  $('direction').textContent = where.altitude < 0
    ? `Below horizon by ${number(-where.altitude)}° · ${direction} ${number(where.azimuth)}°`
    : `Look ${direction} ${number(where.azimuth)}° · ${number(where.altitude)}° above horizon`;
  $('skyLabel').textContent = `${live?'Live sky':'Selected sky'} · ${stamp(view.date).replace('T',' ')} UTC · zenith at centre`;
}

function choose(item) {
  selected = item;
  $('target').value = nameOf(item);
  $('object').textContent = nameOf(item);
  $('source').textContent = item.hip ? `${item.id} · HYG 4.1` : `Solar system · ${item.id}`;
  $('info').textContent = item.hip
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
function readRecords() {
  return new Promise((resolve,reject) => {
    const request = database.transaction('observations').objectStore('observations').getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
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
function revisit(record,historical) {
  const item = itemFor(record.object.id);
  if (!item) { status('This catalogue does not contain the saved object. Its identifier is still in your archive.'); return; }
  live = !historical;
  if (historical) {
    $('lat').value = record.latitude;
    $('lon').value = record.longitude;
    historicalTime = new Date(record.observedAt);
    $('time').value = stamp(historicalTime);
  } else $('time').value = '';
  viewFamily(false);
  choose(item);
}
function renderTimeline() {
  const entries = $('entries');
  entries.replaceChildren();
  const query = $('filter').value.trim().toLowerCase();
  const matches = memories.filter(r => [r.observer,r.relationship,r.companions,r.memory,r.object.name,r.object.id].join(' ').toLowerCase().includes(query));
  if (!matches.length) entries.textContent = query ? 'No matching records.' : 'Your saved stargazing experiences will appear here.';
  for (const record of [...matches].sort((a,b) => b.observedAt.localeCompare(a.observedAt))) {
    const entry = document.createElement('article');
    entry.className = 'entry';
    const heading = document.createElement('h2');
    heading.textContent = `${record.object.name} · ${record.observer}`;
    const details = document.createElement('p');
    details.textContent = [new Date(record.observedAt).toLocaleString(),record.relationship,record.companions].filter(Boolean).join(' · ');
    const memory = document.createElement('p');
    memory.textContent = record.memory;
    entry.append(heading,details,memory);
    makeButton(entry,'Find object now',() => revisit(record,false));
    makeButton(entry,'Reopen historical sky',() => revisit(record,true));
    for (const media of record.media) {
      makeButton(entry,'Save '+media.name,() => {
        const bytes = Uint8Array.from(atob(media.base64), character => character.charCodeAt(0));
        download(new Blob([bytes],{type:'application/octet-stream'}),media.name);
      });
    }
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
    shortText(record.observer,120) && record.observer.trim() && shortText(record.relationship,120) &&
    shortText(record.companions,250) && shortText(record.memory,12000) &&
    finite(record.latitude,-90,90) && finite(record.longitude,-180,180) &&
    finite(record.altitude,-90,90) && finite(record.azimuth,0,360) &&
    (record.distanceLy === null || finite(record.distanceLy,0,1e12)) &&
    Array.isArray(record.media) && record.media.length <= 30 && record.media.every(media =>
      media && shortText(media.name,255) && typeof media.type === 'string' && /^(image|video|audio)\//.test(media.type) &&
      typeof media.base64 === 'string' && media.base64.length % 4 === 0 && /^[A-Za-z0-9+/]*={0,2}$/.test(media.base64));
}
$('record').onclick = () => {
  const view = frame();
  if (!selected || !view || !database) { status('Local record storage is unavailable.'); return; }
  const position = skyPosition(selected,view);
  snapshot = {
    object:{id:selected.id,name:nameOf(selected),catalogue:selected.hip?'HYG 4.1 / Hipparcos':'Astronomy Engine 2.1.19'},observedAt:view.date.toISOString(),
    latitude:view.latitude,longitude:view.longitude,altitude:position.altitude,azimuth:position.azimuth,distanceLy:position.distanceLy
  };
  $('snapshot').textContent = `${snapshot.object.name} · ${snapshot.observedAt}${live?'':' · selected sky time'}`;
  $('capture').showModal();
};
$('cancel').onclick = () => $('capture').close();
$('form').onsubmit = async event => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const files = [...event.currentTarget.elements.media.files];
  if (files.length > 30 || files.reduce((size,file) => size+file.size,0) > 20e6 || files.some(file => !/^(image|video|audio)\//.test(file.type))) {
    alert('Choose up to 30 image, video or audio files totalling 20 MB.'); return;
  }
  const submit = event.submitter;
  submit.disabled = true;
  try {
    const observation = {...snapshot,id:crypto.randomUUID(),media:await Promise.all(files.map(async file => ({
      name:file.name,type:file.type,base64:await base64File(file)
    })))};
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
$('export').onclick = async () => {
  try {
    const payload = JSON.stringify({format:'starbond.archive',version:1,records:await readRecords()});
    const archive = {checksum:{algorithm:'SHA-256',hex:await digest(payload)},payload};
    download(new Blob([JSON.stringify(archive)],{type:'application/json'}),'starbond-archive.json');
    status('Archive exported. It contains private locations and memories.');
  } catch { status('Archive export failed.'); }
};
$('import').onclick = () => $('archiveFile').click();
$('archiveFile').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    if (file.size > 100e6) throw Error('This prototype restores archives up to 100 MB.');
    const archive = JSON.parse(await file.text());
    if (typeof archive.payload !== 'string' || archive.checksum?.algorithm !== 'SHA-256' || await digest(archive.payload) !== archive.checksum.hex) throw Error('Archive integrity check failed.');
    const data = JSON.parse(archive.payload);
    if (data.format !== 'starbond.archive' || data.version !== 1 || !Array.isArray(data.records) || !data.records.every(validRecord)) throw Error('Unsupported archive contents.');
    const ids = new Set((await readRecords()).map(record => record.id));
    const incoming = data.records.filter(record => {
      if (ids.has(record.id)) return false;
      ids.add(record.id);
      return true;
    });
    await writeRecords(incoming);
    memories = await readRecords();
    renderTimeline();
    status(`Restored ${incoming.length} records. Existing IDs were skipped.`);
  } catch (error) { status(error.message || 'Restore failed.'); }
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
for (const id of ['lat','lon']) $(id).oninput = draw;
$('time').onchange = () => {historicalTime = undefined; live = !$('time').value; draw();};
$('now').onclick = () => {live = true; $('time').value = ''; draw();};
$('locate').onclick = () => {
  if (!navigator.geolocation) { status('Location services are unavailable. Enter coordinates manually.'); return; }
  navigator.geolocation.getCurrentPosition(({coords}) => {
    $('lat').value = coords.latitude; $('lon').value = coords.longitude;
    $('locationNote').textContent = 'Device location is used for the current view.';
    draw();
  },() => status('Location unavailable. Enter coordinates manually.'),{timeout:10000});
};
$('target').onchange = () => {
  const key = $('target').value.trim().toLowerCase();
  const result = catalogue.find(item => [nameOf(item).toLowerCase(),item.id.toLowerCase()].includes(key));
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
  catalogue = (await response.json()).map(([hip,name,ra,dec,pmra,pmdec,mag,distanceLy,con,spectrum,rv]) => ({
    hip,id:'HIP '+hip,name,ra,dec,pmra,pmdec,mag,distanceLy,con,spectrum,rv
  }));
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
