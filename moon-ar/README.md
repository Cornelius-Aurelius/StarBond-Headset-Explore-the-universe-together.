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

## Family archive recovery

In Family timeline choose Export archive. After the download finishes choose Verify downloaded archive and select the saved file. Verification reads that file again. Keep independent copies of the verified download, including one offline. Restore archive verifies the complete collection before a single IndexedDB write transaction. If the browser closes during the write, reopen the app and select the same file. Identical records are skipped. If an ID has different content, the whole import stops and names the ID. Keep both originals for reconciliation. Free device space and retry after a quota error. Browser storage estimates are advisory.

The .sbar format starts with ASCII SBAR2 and a newline, a four-byte unsigned big-endian manifest byte count, a 32-byte SHA-256 digest of the UTF-8 JSON manifest, then the manifest itself. Original media bytes follow in observation and attachment order. Each attachment descriptor includes its original name, MIME type, byte count and SHA-256 hashes of consecutive 1 MiB chunks. Empty media has zero chunks. Metadata includes observation IDs and any parentObservationId. The metadata limit is 16 MiB. Attachment contents are checked one chunk at a time. Space for the downloaded file and the restored collection is required. The archive contains private, unencrypted data.

Offline on a computer with Python 3, run `python3 read_archive.py family.sbar --media-dir recovered > observations.json` with a new output directory. Numbered media files correspond to the one-based observation and attachment positions in the manifest. Copy the reader with the archive. The same reader opens legacy JSON. For legacy files larger than 100 MB, run `python3 read_archive.py old.json --convert recovered.sbar` on a computer with memory for the JSON and disk space for conversion, then restore the new file on the phone. Keep the original. A checksum detects damaged bytes. Ownership and authenticity require separate evidence.

## Family handover and service closure

Keep the verified archive, the independent reader, a copy of these instructions and the source revision together. Store a second copy with a trusted recipient selected by the owner. Use encrypted storage for private family copies and agree how recovery keys will reach that recipient. Test a restore in a fresh browser profile and export the original media with the offline reader. Compare the observation count, one parent link and attachment checksums before replacing an earlier backup. Keep older generations of backups so a mistaken deletion cannot propagate to every copy.

If hosting closes, the reader runs locally with Python 3. A copy of the moon-ar source can also be served on localhost to reconstruct the included catalogue and import the archive into a fresh profile. Browser data belongs to its origin. Export from the original origin before clearing the browser or changing hosts. The reader works with its documented formats independently of that origin. Version 1 to version 2 conversion creates a separate file. Keep and verify both files before migration. New catalogue releases should preserve stored IDs, original labels, source version, UTC and prior measurements. A correction is appended to the record. Removing media or a record affects the local collection; downloaded copies remain under their recipients' control.

Manual transfer is available today. Server-managed accounts, invitation revocation, family roles and inheritance policies remain pending. Long-term readability depends on independent copies, maintained readers, periodic checksum checks, recoverable keys and someone carrying out restore drills.

## Device evidence and outdoor drill

| Platform | Evidence from this development branch | Physical verification |
| --- | --- | --- |
| Android phone and tablet browsers | Chromium phone-sized viewport, synthetic camera and orientation, denied or timed-out GPS, touch atlas fallback and offline reload | OUKITEL C3 Android 14, tablet, installed app and embedded-viewer handoff pending |
| iPhone Safari | Manual atlas and permission controls implemented | Safari and installed home-screen app each pending |
| iPad | Responsive atlas and family controls implemented | iPad Safari and installed app pending |
| Chromebook, Windows and Mac | Desktop-width Chromium automation, keyboard search and clean-profile restore on Linux CI | Each operating system, screen reader and physical input pending |
| Glasses and headsets | No hardware integration verified | No supported model declared |

Open Live camera with the Moon above your horizon. Select Start Moon drift test from the menu. Tap the real Moon once at centre, then at the left, right, top and bottom of the video while moving the phone. Turn away, return and tap the centred Moon. The first tap aligns the marker; subsequent taps measure against the same alignment. Record whether the marker stayed on the visible lunar disc. Download the report before starting another test. Repeat separately in landscape. A lost signal, a lens change or a rotation ends the active run. Reports contain browser and camera configuration, relative tap positions and an angular estimate from the nominal lens model. Attach the phone model and Android/Chrome versions if the browser does not identify them. Reports exclude frames and location coordinates.

The physical overlay and tracking drift still require outdoor measurements. The four JPL fixture results measure the ephemeris only. A browser pass with synthetic inputs verifies projection and control behaviour. It cannot establish the lens field of view or physical compass accuracy.
