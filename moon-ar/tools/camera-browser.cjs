const {chromium} = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  try {
    const context = await browser.newContext({viewport:{width:390,height:844},geolocation:{latitude:51.5074,longitude:-0.1278},permissions:['camera','geolocation']});
    const page = await context.newPage();
    await page.clock.setFixedTime(new Date('2026-11-29T01:00:00Z'));
    await page.addInitScript(() => {
      const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = constraints => {
        window.usedRearConstraint = constraints.video.facingMode.exact;
        return original({audio:false,video:true});
      };
    });
    await page.goto('http://127.0.0.1:8765/');
    await page.locator('#skyMenu summary').click(); await page.locator('#cameraTab').click();
    await page.locator('#cameraView').waitFor();
    await page.locator('#cameraMessage').filter({hasText:'Absolute orientation is unavailable'}).waitFor();
    assert.equal(await page.evaluate(() => usedRearConstraint),'environment');
    await page.evaluate(() => {
      window.testOrientationAlpha = 0;
      const send = () => dispatchEvent(new DeviceOrientationEvent('deviceorientationabsolute',{
        absolute:true,alpha:window.testOrientationAlpha,beta:90,gamma:0
      }));
      send();
      setInterval(send,100);
    });
    await page.locator('#cameraMessage').filter({hasText:'Approximate'}).waitFor();
    assert.equal(await page.locator('#moonArrow').isVisible(),true);
    const box = await page.locator('#aimSurface').boundingBox();
    await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
    await page.locator('#cameraMessage').filter({hasText:'Tap aligned'}).waitFor();
    const marker = page.locator('#moonMarker');
    await marker.waitFor();
    const initial = parseFloat(await marker.evaluate(el => el.style.left));
    await page.evaluate(() => { window.testOrientationAlpha = 7; });
    await page.waitForFunction(start => Math.abs(parseFloat(document.querySelector('#moonMarker').style.left)-start) > 10,initial);
    await page.locator('#skyMenu summary').click();
    await page.click('#driftStart');
    for(let i=0;i<6;i++)await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
    await page.click('#skyMenu summary');
    const ready=page.waitForEvent('download');await page.click('#driftExport');
    const report=JSON.parse(require('node:fs').readFileSync(await (await ready).path()));
    assert.equal(report.outcome,'completed');assert.equal(report.samples.length,6);
    assert.ok(report.samples.slice(1).every(s=>Number.isFinite(s.estimatedAngularErrorDegrees)));
    await page.click('#skyMenu summary');
    await page.locator('#cameraReset').click();
    await page.locator('#cameraMessage').filter({hasText:'Approximate'}).waitFor();
    await page.locator('#cameraRecord').click();
    await page.locator('[name=observer]').fill('Moon observer');
    await page.getByRole('button',{name:'Save observation'}).click();
    await page.locator('#capture').waitFor({state:'hidden'});
    await page.locator('#skyMenu summary').click();
    await page.locator('#timeline').click();
    await page.getByText('Moon · Moon observer').waitFor();
    assert.equal(await page.locator('#rearVideo').evaluate(video => video.srcObject),null);
    await page.getByRole('button',{name:'Find it from here'}).click();
    assert.equal(await page.locator('#object').textContent(),'Moon');
    await page.clock.setFixedTime(new Date('2000-01-01T18:30:00Z'));
    await page.locator('#skyMenu summary').click();
    await page.locator('#cameraTab').click();
    await page.locator('#cameraMessage').filter({hasText:'below the geometric horizon'}).waitFor();
    assert.equal(await marker.isVisible(),false);
    await page.locator('#skyMenu summary').click();
    await page.locator('#cameraMap').click();
    assert.equal(await page.locator('#object').textContent(),'Moon');
    for (const [code,reason] of [[1,'Location permission denied'],[3,'Location request timed out']]) {
      const denied = await browser.newContext({viewport:{width:360,height:640},permissions:['camera']});
      const phone = await denied.newPage();
      await phone.addInitScript(({code}) => {
        const camera = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        navigator.mediaDevices.getUserMedia = () => camera({video:true});
        navigator.geolocation.getCurrentPosition = (_success, failure) => setTimeout(() => failure({code}),1800);
      },{code});
      await phone.goto('http://127.0.0.1:8765/');
      await phone.locator('#skyMenu summary').click(); await phone.locator('#cameraTab').click();
      const video = phone.locator('#rearVideo');
      await video.waitFor();
      assert.equal(await video.evaluate(el => el.srcObject.getVideoTracks()[0].readyState),'live');
      await phone.locator('#cameraMessage').filter({hasText:reason}).waitFor();
      assert.equal(await video.evaluate(el => !el.paused && el.srcObject.getVideoTracks()[0].readyState === 'live'),true);
      assert.equal(await phone.locator('#cameraRecord').isVisible(),false);
      await phone.locator('#cameraLocateInline').click();
      await phone.locator('[name=latitude]').fill('51.5074');
      await phone.locator('[name=longitude]').fill('-0.1278');
      await phone.getByRole('button',{name:'Use this location'}).click();
      assert.equal(await video.isVisible(),true);
      assert.equal(await phone.locator('#lat').inputValue(),'51.5074');
      await denied.close();
    }
    console.log('PASS: video plays while GPS is pending and stays live after denial or timeout; manual coordinates work in-camera.');
    console.log('PASS: camera lifecycle, sensor fallback, off-screen arrow, tap alignment, motion, reset, Moon recording, timeline and below-horizon state (mock video and orientation).');
  } finally { await browser.close(); }
})().catch(error => {console.error(error);process.exitCode=1;});
