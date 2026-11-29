# StarBond Moon Camera Test

This development build preserves the prototype sky map, family timeline and portable local archives. Sky Camera requires HTTPS or localhost, a rear camera, location permission and browser access to absolute orientation. The camera stream is processed locally for display and stops on exit or when the page is hidden. It does not record camera frames. Attachments are supplied through the observation form. Coordinates and observations remain browser-local until export.

On Android Chrome, open the standalone HTTPS test URL and use the Chrome menu to add it to the home screen. Open Sky Camera, enable the camera and sensors, and grant permissions. Point at the visible Moon. Tap it once to align, then pan slowly so it travels from the middle to each edge. Compare the marker to the Moon throughout the pan. Try reset, and then save and reopen an observation from the family timeline. If absolute orientation is unavailable, use Moon map & bearings.

The first version applies a manual angular offset and tracks the orientation delivered by the phone. The lens model assumes a 65° long-edge field of view. Compass accuracy, magnetic interference, camera intrinsics, orientation convention and real-world tracking remain to be measured on the OUKITEL C3. Switching screen orientation or losing orientation tracking clears the offset. The arrow indicates a projected direction and is especially approximate when the Moon is behind the camera. The camera displays a geometric-horizon warning and uses a nominal refraction model above it. It does not determine sky visibility or identify the camera image.

## Verification

Use Node 22, run `npm ci`, then `npx playwright install chromium`. Run `node --test tools/camera.test.cjs`. Serve this folder on localhost port 8765 and run `node tools/smoke.cjs` and `node tools/camera-browser.cjs`. The latter tests against synthetic camera video and orientation events.

JPL Horizons fixture source: https://ssd.jpl.nasa.gov/horizons/manual.html. Four fixture rows use Moon 301, observer table quantity 4, airless apparent geometry and Earth topocentric observer coordinates at height 0 km. The largest discrepancy was 0.00228° in azimuth and 0.00114° in elevation. These checks measure the astronomical calculations only.

## Android camera recovery milestone

Open the private preview in Chrome itself. On first visit, tap **Enable camera and sensors**. Camera playback can start before location returns. If location is denied or times out, **Set location** opens a coordinate form without stopping the video. Map location starts blank. The experiment requires both a location and fresh absolute orientation for Moon guidance.

| Device class | What was checked | What still needs checking |
| --- | --- | --- |
| Android | Chromium with a simulated video stream, location denial and timeout, manual coordinates, and synthetic absolute orientation | OUKITEL C3 camera, Chrome handoff, install and real outdoor alignment |
| iPhone and iPad | Capability fallback is implemented | Physical Safari, Home Screen installation and motion permission |
| Chromebook, Windows and Mac | Chromium automation for sky map, archive restore and offline reload | Physical devices, keyboard and screen-reader evaluation |
| Glasses and headsets | Shared browser astronomy and archive code | Hardware integration and testing |

Test the phone in Chrome with location blocked to confirm moving video remains visible. Enter your coordinates, tap the visible Moon to align, pan it towards an edge, and return it to centre. Record whether the overlay stays with the Moon. The four Horizons checks bound the sampled astronomical discrepancy below 0.003° and do not measure overlay error.
