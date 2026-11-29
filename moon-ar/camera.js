'use strict';
{
  const math = SkyCameraMath;
  const video = $('rearVideo');
  const stage = $('cameraStage');
  const marker = $('moonMarker');
  const arrow = $('moonArrow');
  const embedded = window.top !== window.self || (/Android/.test(navigator.userAgent) && /; wv\)/.test(navigator.userAgent));
  const browserLink = 'https://starbond-moon-camera.cozylemon39.chatgpt.site/';
  $('chromeHelp').hidden = !embedded;
  $('copyCameraLink').onclick = async () => {
    try {
      await navigator.clipboard.writeText(browserLink);
      $('chromeHint').textContent = 'Link copied. Paste it into Chrome.';
    } catch {
      $('chromeHint').textContent = browserLink;
    }
  };
  let stream, sensor, correction, position, observer, lastDrift, calibrationGeometry;
  let locationError = "", locationRequest = 0;
  let motionDenied = false;
  let started = 0, generation = 0, session, calibrationAngle;
  const clock = () => performance.now();
  const screenAngle = () => screen.orientation?.angle ?? window.orientation ?? 0;
  const message = text => {
    if ($('cameraMessage').textContent !== text) $('cameraMessage').textContent = text;
  };

  const checkpoints=['centre','left edge','right edge','top edge','bottom edge','centre after turning away and returning'];
  let drill=null, report=null;
  function lensKey() {
    const t=stream?.getVideoTracks()[0], settings=t?.getSettings()||{};
    return [settings.deviceId,t?.label,settings.zoom,video.videoWidth,video.videoHeight,stage.clientWidth,stage.clientHeight,screenAngle()].join('/');
  }
  function endDrill(reason){
    if(drill){report.outcome=reason;drill=null;}
  }
  $('driftStart').onclick=()=>{
    $('skyMenu').open=false;
    if(!currentBasis()||!position||position.geometricAltitude<0||!geometry())return;
    const settings=stream.getVideoTracks()[0].getSettings();
    correction=undefined;
    report={format:'starbond.pointing-test',version:1,build:'manual-drill-1',browser:navigator.userAgent,
      device:navigator.userAgentData?.mobile?'mobile (model unreported)':'model unreported',
      lens:stream.getVideoTracks()[0].label || 'unreported',zoom:settings.zoom??null,
      video:[video.videoWidth,video.videoHeight],viewport:[stage.clientWidth,stage.clientHeight],screenAngle:screenAngle(),
      nominalLongEdgeFovDegrees:65,outcome:'in progress',samples:[]};
    drill={key:lensKey()};$('driftExport').disabled=false;
  };
  $('driftExport').onclick=()=>{if(report) download(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}),'starbond-pointing.json');$('skyMenu').open=false;};
  function deactivate() {
    endDrill("camera stopped");$('driftStart').disabled=true;
    generation++;
    lastDrift=undefined;
    if (stream) stream.getTracks().forEach(track => track.stop());
    stream = sensor = correction = position = observer = session = undefined;
    locationError = "";
    video.hidden = true;
    video.srcObject = null;
    marker.hidden = arrow.hidden = true;
    $('cameraStart').disabled = false;
    $('cameraStart').hidden = false;
    $('cameraReset').disabled = true;
    $('cameraRecord').disabled = true;
    $('cameraRecord').hidden = true;
    $('cameraLocateInline').hidden = true;
    message('Enable the rear camera to begin.');
  }

  function location() {
    return new Promise((resolve,reject) => {
      if (!navigator.geolocation) { reject(Error('Location unavailable.')); return; }
      navigator.geolocation.getCurrentPosition(({coords}) => resolve(coords),reject,{timeout:12000,maximumAge:30000});
    });
  }

  function setLocation(latitude,longitude,altitude,note) {
    replaySite=undefined;
    locationSource=note.startsWith("Device")?"device location":"user entered";
    observer = new A.Observer(latitude,longitude,altitude);
    position = undefined;
    correction = undefined;
    $('lat').value = latitude;
    $('lon').value = longitude;
    $('locationNote').textContent = note;
    $('cameraRecord').disabled = false;
    $('cameraRecord').hidden = false;
    $('cameraLocateInline').hidden = true;
  }
  async function requestLocation(token) {
    const request = ++locationRequest;
    locationError = "";
    try {
      const coords = await location();
      if (token === generation && request === locationRequest && !observer) {
        setLocation(coords.latitude,coords.longitude,0,'Device location is used for the current view.');
      }
    } catch (error) {
      if (token !== generation || request !== locationRequest || observer) return;
      locationError = ({1:'Location permission denied.',2:'Device location unavailable.',3:'Location request timed out.'})[error.code] || 'Device location unavailable.';
      $('cameraLocateInline').hidden = false;
    }
  }
  $('cameraRetryLocation').onclick = () => {
    $('skyMenu').open = false;
    if (!session) { $('cameraStart').click(); return; }
    observer = undefined;
    position = undefined;
    correction = undefined;
    $('cameraRecord').disabled = true;
    requestLocation(generation);
  };
  const locationForm = $('cameraLocationForm');
  const locationDialog = $('cameraLocationDialog');
  function openCoordinates() {
    $('skyMenu').open = false;
    locationForm.elements.latitude.value = $('lat').value;
    locationForm.elements.longitude.value = $('lon').value;
    locationDialog.showModal();
  }
  $('cameraManualLocation').onclick = openCoordinates;
  $('cameraLocateInline').onclick = openCoordinates;
  $('cameraLocationCancel').onclick = () => locationDialog.close();
  locationForm.onsubmit = event => {
    event.preventDefault();
    setLocation(locationForm.elements.latitude.valueAsNumber,locationForm.elements.longitude.valueAsNumber,0,'Manual observing coordinates.');
    locationDialog.close();
  };

  function onOrientation(event) {
    if ($('cameraView').hidden || !session || !(event.absolute || event.type === 'deviceorientationabsolute')) return;
    if ([event.alpha,event.beta,event.gamma].every(Number.isFinite)) {
      sensor = {alpha:event.alpha,beta:event.beta,gamma:event.gamma,time:clock()};
    }
  }

  function currentBasis() {
    if (!sensor || clock()-sensor.time > 3000) return null;
    return math.orientation(sensor.alpha,sensor.beta,sensor.gamma,screenAngle());
  }

  function geometry() {
    if (!video.videoWidth || !video.videoHeight) return null;
    return math.viewport(stage.clientWidth,stage.clientHeight,video.videoWidth,video.videoHeight);
  }

  function drawCamera(now, token) {
    if (token !== generation || $('cameraView').hidden) return;
    marker.hidden = arrow.hidden = true;
    const date = new Date();
    if (observer && (!position || date-position.date > 1000)) {
      const lunar = A.Equator(A.Body.Moon,date,observer,true,true);
      const apparent = A.Horizon(date,observer,lunar.ra,lunar.dec,'normal');
      const geometric = A.Horizon(date,observer,lunar.ra,lunar.dec);
      position = {...apparent,geometricAltitude:geometric.altitude,date};
    }
    const basis = currentBasis(), view = geometry();
    const geometryKey=lensKey();
    if(drill && (!basis || geometryKey!==drill.key))endDrill('tracking or lens geometry changed');
    $('driftStart').disabled=!basis||!view||!position||position.geometricAltitude<0;
    if (calibrationAngle !== screenAngle() || !basis || geometryKey!==calibrationGeometry) {
      correction=undefined;
      lastDrift=undefined;
    }
    $('cameraReset').disabled = !correction;
    if (!observer) message(locationError ? locationError + ' Camera is on. Set location to enable Moon guidance.' : 'Camera is on. Waiting for device location…');
    else if (position.geometricAltitude < 0) message(`Moon centre below the geometric horizon by ${Math.abs(position.geometricAltitude).toFixed(1)}°.`);
    else if (!view) message('Waiting for the rear camera.');
    else if (!basis) {
      message(motionDenied ? 'Motion permission denied. Use Moon bearings from the menu.' : now-started < 3500 ? 'Waiting for the phone’s orientation sensors.' : 'Absolute orientation is unavailable. Try moving the phone or use Moon map & bearings.');
    } else {
      const target = math.direction(position.azimuth,position.altitude);
      const point = math.project(basis,correction ? correction(target) : target,view);
      const indicator = point.visible ? marker : arrow;
      indicator.style.left = `${point.x}px`;
      indicator.style.top = `${point.y}px`;
      if (!point.visible) indicator.style.transform = `translate(-50%, -50%) rotate(${point.angle}deg)`;
      indicator.hidden = false;
      const mode = correction ? 'Tap aligned · tracking with phone sensors' : 'Approximate · tap the real Moon to align';
      if(drill) message('Drift test · move the real Moon to '+checkpoints[report.samples.length]+' and tap it.');
      else message(`${mode}${lastDrift===undefined?'':' · last tap discrepancy '+lastDrift.toFixed(1)+'°'}${point.visible ? '' : ' · Moon off-screen'}`);
    }
    requestAnimationFrame(now => drawCamera(now,token));
  }

  $('cameraStart').onclick = async () => {
    if ($('cameraStart').disabled) return;
    const token = ++generation;
    motionDenied = false;
    $('cameraStart').disabled = true;
    message('Requesting camera and location access.');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw Error('Camera access requires a supported browser and HTTPS.');
      if (typeof window.DeviceOrientationEvent?.requestPermission === 'function') {
        DeviceOrientationEvent.requestPermission().then(permission => {
          if (token === generation) motionDenied = permission !== 'granted';
        }).catch(() => { if (token === generation) motionDenied = true; });
      }
      session = token;
      const camera = navigator.mediaDevices.getUserMedia({audio:false,video:{
        facingMode:{exact:'environment'},width:{ideal:1280},height:{ideal:720}
      }}).then(media => {
        if (token !== generation) { media.getTracks().forEach(track => track.stop()); return; }
        stream = media;
        for (const track of media.getVideoTracks()) track.addEventListener('ended',() => {
          if (token !== generation) return;
          deactivate();
          message('Rear camera stopped. Enable it again or use Moon map & bearings.');
        });
        video.srcObject = media;
        return video.play().then(() => { if (token === generation) video.hidden = false; },
          () => { throw Error('Camera connected, but video playback failed. Try enabling it again in Chrome.'); });
      });
      if (!observer) requestLocation(token);
      await camera;
      if (token !== generation) return;
      started = clock();
      $('cameraStart').hidden = true;
      requestAnimationFrame(now => drawCamera(now,token));
    } catch (error) {
      if (token !== generation) return;
      deactivate();
      $('chromeHelp').hidden = false;
      viewFamily(false);
      status(error.name === 'OverconstrainedError' ? 'This browser could not select a rear camera. Use Moon map & bearings.' :
        error.name === 'NotReadableError' ? 'Camera could not start. Close other camera apps and try again.' :
        error.name === 'NotFoundError' ? 'No rear camera is available in this browser.' :
        error.name === 'NotAllowedError' ? 'Camera permission was denied. Allow camera access or use Moon map & bearings.' :
        error.message || 'Sky Camera is unavailable. Use Moon map & bearings.');
    }
  };

  $('aimSurface').onclick = event => {
    const basis = currentBasis(), view = geometry();
    if (!basis || !view || !position || position.geometricAltitude < 0) return;
    const rect = stage.getBoundingClientRect();
    const x = event.detail ? event.clientX-rect.left-stage.clientLeft : view.cx;
    const y = event.detail ? event.clientY-rect.top-stage.clientTop : view.cy;
    if (x < view.x || y < view.y || x > view.x+view.w || y > view.y+view.h) return;
    const target=math.direction(position.azimuth,position.altitude), tapped=math.ray(basis,x,y,view);
    if(correction){
      const predicted=correction(target);
      lastDrift=Math.acos(Math.max(-1,Math.min(1,predicted.reduce((sum,v,i)=>sum+v*tapped[i],0))))/degree;
    }else lastDrift=undefined;
    if(drill){
      const sample=report.samples.length;
      report.samples.push({position:checkpoints[sample],xFraction:(x-view.x)/view.w,yFraction:(y-view.y)/view.h,
        estimatedAngularErrorDegrees:sample===0?null:lastDrift,elapsedMs:Math.round(clock()-started)});
      if(sample===checkpoints.length-1)endDrill('completed');
      if(sample>0)return; // Preserve the centre alignment while measuring drift.
    }
    correction = math.alignment(target,tapped);
    calibrationGeometry=lensKey();
    calibrationAngle = screenAngle();
  };
  $('cameraReset').onclick = () => { endDrill('reset'); correction = undefined; $('skyMenu').open = false; };
  async function autoStart() {
    try {
      const permission = await navigator.permissions.query({name:'camera'});
      if (permission.state === 'granted' && !$('cameraView').hidden && !document.hidden && typeof window.DeviceOrientationEvent?.requestPermission !== 'function') $('cameraStart').click();
    } catch { /* The explicit start control remains available. */ }
  }
  $('cameraTab').onclick = () => {
    $('skyMenu').open = false;
    document.body.classList.add('camera-first');
    $('skyView').hidden = $('familyView').hidden = true;
    $('cameraView').hidden = false;
    for (const id of ['live','timeline']) $(id).setAttribute('aria-pressed',false);
    $('cameraTab').setAttribute('aria-pressed',true);
    autoStart();
  };
  function chooseMoon() {
    const moon = itemFor('NAIF 301');
    if (!moon) return false;
    replaySite=undefined;
    live = true;
    $('time').value = '';
    choose(moon);
    return true;
  }
  $('cameraMap').onclick = () => { chooseMoon(); viewFamily(false); };
  $('cameraRecord').onclick = () => { if (chooseMoon()) { $('record').onclick(); if($('capture').open) snapshot.guidance=correction?'manually aligned':currentBasis()?'approximate phone sensors':'camera without tracking'; } };
  $('cameraRecord').disabled = true;
  window.addEventListener('deviceorientationabsolute',onOrientation);
  window.addEventListener('deviceorientation',onOrientation);
  document.addEventListener('starbond:closecamera',deactivate);
  window.addEventListener('pagehide',deactivate);
  document.addEventListener('visibilitychange',() => {
    if (document.hidden && session) deactivate();
    if (!document.hidden) autoStart();
  });
  autoStart();
}
