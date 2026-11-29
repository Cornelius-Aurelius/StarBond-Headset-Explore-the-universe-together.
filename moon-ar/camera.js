'use strict';
{
  const math = SkyCameraMath;
  const video = $('rearVideo');
  const stage = $('cameraStage');
  const marker = $('moonMarker');
  const arrow = $('moonArrow');
  let stream, sensor, correction, position, observer;
  let started = 0, generation = 0, session, calibrationAngle;
  const clock = () => performance.now();
  const screenAngle = () => screen.orientation?.angle ?? window.orientation ?? 0;
  const message = text => {
    if ($('cameraMessage').textContent !== text) $('cameraMessage').textContent = text;
  };

  function deactivate() {
    generation++;
    if (stream) stream.getTracks().forEach(track => track.stop());
    stream = sensor = correction = position = observer = session = undefined;
    video.srcObject = null;
    marker.hidden = arrow.hidden = true;
    $('cameraStart').disabled = false;
    $('cameraStart').hidden = false;
    $('cameraReset').disabled = true;
    $('cameraRecord').disabled = true;
    message('Enable the rear camera to begin.');
  }

  function location() {
    return new Promise((resolve,reject) => {
      if (!navigator.geolocation) { reject(Error('Location unavailable.')); return; }
      navigator.geolocation.getCurrentPosition(({coords}) => resolve(coords),reject,{timeout:12000,maximumAge:30000});
    });
  }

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
    if (calibrationAngle !== screenAngle() || !basis) correction = undefined;
    $('cameraReset').disabled = !correction;
    if (!observer) message('Waiting for location permission. Use the Moon map if location is unavailable.');
    else if (position.geometricAltitude < 0) message(`Moon centre below the geometric horizon by ${Math.abs(position.geometricAltitude).toFixed(1)}°.`);
    else if (!view) message('Waiting for the rear camera.');
    else if (!basis) {
      message(now-started < 3500 ? 'Waiting for the phone’s orientation sensors.' : 'Absolute orientation is unavailable. Try moving the phone or use Moon map & bearings.');
    } else {
      const target = math.direction(position.azimuth,position.altitude);
      const point = math.project(basis,correction ? correction(target) : target,view);
      const indicator = point.visible ? marker : arrow;
      indicator.style.left = `${point.x}px`;
      indicator.style.top = `${point.y}px`;
      if (!point.visible) indicator.style.transform = `translate(-50%, -50%) rotate(${point.angle}deg)`;
      indicator.hidden = false;
      const mode = correction ? 'Tap aligned · tracking with phone sensors' : 'Approximate · tap the real Moon to align';
      message(`${mode}${point.visible ? '' : ' · Moon off-screen'}`);
    }
    requestAnimationFrame(now => drawCamera(now,token));
  }

  $('cameraStart').onclick = async () => {
    const token = ++generation;
    if ($('cameraStart').disabled) return;
    $('cameraStart').disabled = true;
    message('Requesting camera and location access.');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw Error('Camera access requires a supported browser and HTTPS.');
      if (typeof window.DeviceOrientationEvent?.requestPermission === 'function') {
        const permission = await DeviceOrientationEvent.requestPermission().catch(() => 'denied');
        if (permission !== 'granted') message('Orientation permission declined. The Moon map is available.');
      }
      if (token !== generation) return;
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
        return video.play();
      });
      const fix = location().then(coords => {
        if (token !== generation) return;
        observer = new A.Observer(coords.latitude,coords.longitude,coords.altitude ?? 0);
        $('lat').value = coords.latitude;
        $('lon').value = coords.longitude;
        $('locationNote').textContent = 'Device location is used for the current view.';
        $('cameraRecord').disabled = false;
      }).catch(() => { throw Error('Location unavailable. Allow location and try again, or use Moon map & bearings.'); });
      await Promise.all([camera,fix]);
      if (token !== generation) return;
      started = clock();
      $('cameraStart').hidden = true;
      requestAnimationFrame(now => drawCamera(now,token));
    } catch (error) {
      if (token !== generation) return;
      deactivate();
      message(error.name === 'OverconstrainedError' ? 'This browser could not select a rear camera. Use Moon map & bearings.' :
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
    correction = math.alignment(math.direction(position.azimuth,position.altitude),math.ray(basis,x,y,view));
    calibrationAngle = screenAngle();
  };
  $('cameraReset').onclick = () => { correction = undefined; $('skyMenu').open = false; };
  async function autoStart() {
    try {
      const permissions = await Promise.all(['camera','geolocation'].map(name => navigator.permissions.query({name})));
      if (permissions.every(permission => permission.state === 'granted') && !$('cameraView').hidden && !document.hidden && typeof window.DeviceOrientationEvent?.requestPermission !== 'function') $('cameraStart').click();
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
    live = true;
    $('time').value = '';
    choose(moon);
    return true;
  }
  $('cameraMap').onclick = () => { chooseMoon(); viewFamily(false); };
  $('cameraRecord').onclick = () => { if (chooseMoon()) $('record').click(); };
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
