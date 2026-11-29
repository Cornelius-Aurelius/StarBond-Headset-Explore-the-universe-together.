# StarBond Moon Camera Test

This development build preserves the prototype sky map, family timeline and portable local archives. Sky Camera requires HTTPS or localhost, a rear camera, location permission and browser access to absolute orientation. The camera stream is processed locally for display and stops on exit or when the page is hidden. It does not record camera frames. Attachments are supplied through the observation form. Coordinates and observations remain browser-local until export.

On Android Chrome, open the standalone HTTPS test URL and use the Chrome menu to add it to the home screen. Open Sky Camera, enable the camera and sensors, and grant permissions. Point at the visible Moon. Tap it once to align, then pan slowly so it travels from the middle to each edge. Compare the marker to the Moon throughout the pan. Try reset, and then save and reopen an observation from the family timeline. If absolute orientation is unavailable, use Moon map & bearings.

The first version applies a manual angular offset and tracks the orientation delivered by the phone. The lens model assumes a 65° long-edge field of view. Compass accuracy, magnetic interference, camera intrinsics, orientation convention and real-world tracking remain to be measured on the OUKITEL C3. Switching screen orientation or losing orientation tracking clears the offset. The arrow indicates a projected direction and is especially approximate when the Moon is behind the camera. The camera displays a geometric-horizon warning and uses a nominal refraction model above it. It does not determine sky visibility or identify the camera image.

## Verification

Use Node 22, run `npm ci`, then `npx playwright install chromium`. Run `node --test tools/camera.test.cjs`. Serve this folder on localhost port 8765 and run `node tools/smoke.cjs` and `node tools/camera-browser.cjs`. The latter tests against synthetic camera video and orientation events.

JPL Horizons fixture source: https://ssd.jpl.nasa.gov/horizons/manual.html. Four fixture rows use Moon 301, observer table quantity 4, airless apparent geometry and Earth topocentric observer coordinates at height 0 km. The largest discrepancy was 0.00228° in azimuth and 0.00114° in elevation. These checks measure the astronomical calculations only.
