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
    await page.getByRole('button',{name:'Find object now'}).click();
    assert.equal(await page.locator('#object').textContent(),'Moon');
    await page.clock.setFixedTime(new Date('2000-01-01T18:30:00Z'));
    await page.locator('#skyMenu summary').click();
    await page.locator('#cameraTab').click();
    await page.locator('#cameraMessage').filter({hasText:'below the geometric horizon'}).waitFor();
    assert.equal(await marker.isVisible(),false);
    await page.locator('#skyMenu summary').click();
    await page.locator('#cameraMap').click();
    assert.equal(await page.locator('#object').textContent(),'Moon');
    console.log('PASS: camera lifecycle, sensor fallback, off-screen arrow, tap alignment, motion, reset, Moon recording, timeline and below-horizon state (mock video and orientation).');
  } finally { await browser.close(); }
})().catch(error => {console.error(error);process.exitCode=1;});
