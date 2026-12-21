# Star Nav: tests that need a real iPhone or a real person

Everything in `REPORT.md` that comes from code was run in this repository on
synthetic star fields and simulated sensors. Those runs can show what the method
*can* do and where no method can go. They cannot show what an actual iPhone's
camera and accelerometer do, or how long a person takes. These tests can.

Each test says what it settles, what you need, the steps, and what to write
down. Please record the iPhone model, the iOS version and the date. Send the
files (the app saves CSV files) with the results.

Open the app at `https://nyanneaw.github.io/star-nav/`. Open it once with internet,
then turn on airplane mode. ตั้งค่า (the sliders icon, top right) → ออฟไลน์ should say "ใช้ได้แบบออฟไลน์" (works offline).

| Test | Settles | Needs | Time |
|---|---|---|---|
| T1 | Does Safari's live camera see stars? | iPhone, dark sky | 15 min |
| T2 | How stable is the iPhone accelerometer? (decides goal 1, stand) | iPhone, a table | 3 h (unattended) |
| T3 | Does a photo straight from the Camera app carry a usable tilt? | iPhone, dark sky, a computer with ExifTool | 20 min |
| T4 | Goal 1, on a stand | iPhone, tripod with a turning head, a known point | 30 min |
| T5 | Goal 1, handheld | iPhone, a known point | 15 min |
| T6 | Goal 2's 1-second limit on a real phone | iPhone | 5 min |
| T7 | Goal 4: a first-time user in under 60 s | iPhone, 10 people who have never used the app | 15 min each |
| T8 | Goal 5: a student by hand in 10 minutes | scientific calculators, 10 students, a stopwatch | 15 min each |
| T9 | The redesign: a first-time user, in Thai, one-handed, in the dark, without instructions | iPhone, 10 people, a dark place | 10 min each |
| T10 | A stranger can explain the method after one viewing | iPhone or a projector, 10 people | 10 min each |
| T11 | Red mode over the live camera and the map on iOS | iPhone, dark room | 5 min |
| T12 | iOS permission prompts: camera, motion, compass, and each one refused | iPhone, Safari site data cleared | 15 min |
| T13 | 60 fps on a real iPhone (film, map, step view, sky) | iPhone, a Mac with Safari for Web Inspector | 20 min |
| T14 | The compass: held up vs flat, and the star-fix correction | iPhone, dark sky, a landmark at a known bearing | 30 min |
| T15 | Add to Home Screen, then everything offline | iPhone | 10 min |
| T16 | Safe areas: notch, Dynamic Island, home bar | 2–3 iPhone models (with and without a Dynamic Island) | 10 min |
| T17 | The judges' demo on the phone itself, indoors | iPhone | 5 min |

None of T1–T17 has been run. Every number in REPORT.md about the redesign (frame times, the demo,
the screenshots, the videos) comes from headless Chromium on a 4-core Linux machine at iPhone 15 size,
with a **simulated** camera and **simulated** shots.

A **known point** is a place whose coordinates you know to better than 10 m, for example from a
survey benchmark, or from the average of 10 minutes of GPS on another phone. Note
that GPS gives *geodetic* (map) coordinates; Star Nav gives what the stars and
gravity say, corrected to geodetic coordinates by its Thailand gravity grid (see
REPORT.md, goal 1).

---

## T1. Does Safari's live camera see stars?

**Why:** the camera mode stacks live video frames. Safari gives a web page
the video stream, not the Camera app's night mode. Video frames have short exposures
and automatic gain. Nobody has measured whether that is enough under a real sky
(the brief says so too). If it is not, เครื่องมือ → เปิดรูปที่ถ่ายไว้ and ใส่มุมดาวเอง still work.

**Steps**
1. Dark place, no Moon if possible, phone upright (portrait).
2. Open Star Nav. The camera starts on the first screen. Allow the camera, and motion when asked.
3. Point at the darkest part of the sky, ~60° up. Press ถ่ายฟ้า and hold still for 3 s.
4. Repeat for 4 directions (turn right 90° each time).

**Record:** for each shot, whether stars were found (the answer sheet's รายละเอียด → "จาก n ภาพ · ดาว m ดวง",
or the "ไม่เจอดาวในภาพนี้" / "เจอจุดสว่าง n จุด…" answer), the number of stars m, and a screenshot. Also note the sky (city / suburb / dark, Moon up or not).

**Pass:** at least 3 of the 4 shots name 8 or more stars at a suburban or darker sky.
**If it fails:** the live camera cannot be the main way on that iPhone. Use a photo (T3) or
ใส่มุมดาวเอง. Write down the iPhone model. Newer models have more sensitive sensors.

## T2. How stable is the accelerometer? (Allan deviation)

**Why:** on a stand, after the phone is turned between shots, what is left is the
accelerometer's *bias wander*. This is how much its zero drifts between one shot and
the next. The simulation shows that goal 1 on a stand needs the wander to be
under about 30 µg (REPORT.md, goal 1, "What the stand result depends on"). No published Allan
deviation for an iPhone accelerometer was found. This test measures it.

**Steps**
1. Put the phone flat, screen up, on a heavy table in a quiet room. Plug in the charger.
2. ตั้งค่า (the sliders icon) → บันทึกเซนเซอร์ (T2) → เริ่มบันทึก. Keep the screen on (Auto-Lock: Never).
3. Leave it for **3 hours**. Don't touch the table.
4. Press หยุดและบันทึกไฟล์ and send the CSV.

**Analysis:** `python3 star-nav-lab/check/allan.py starnav-sensor-*.csv` prints the
Allan deviation of x, y and z in µg at τ = 1, 10, 60, 300 and 1000 s, and a verdict.
`python3 star-nav-lab/check/allan.py --selftest` checks the script on made-up white noise:
for 150 µg/√Hz it gets 13.7 µg at 60 s, against N/√(2τ) = 13.7 in theory
(N is the datasheet noise density, which is one-sided).

**What it decides:** σ(60 s), the Allan deviation at 60 s, is the spread of one 60-second
shot's tilt from the next shot's. It includes both white noise and wander. The stand simulation uses
white noise of 150 µg/√Hz (13.7 µg at 60 s) plus a wander of 20 µg, which is about 24 µg in total, and gets an 82 m median.
A wander of 30 µg (33 µg in total) gets 101 m, and 40 µg (42 µg in total) gets 122 m.
- σ(60 s) ≤ 25 µg: goal 1 on a stand is expected to pass in Thailand (about 85 m or less).
- σ(60 s) ≥ 40 µg: goal 1 on a stand is expected to fail (about 115 m or more).
- In between: run T4.

## T3. Does a Camera-app photo carry its tilt?

**Why:** iPhone photos store a gravity vector in Apple's MakerNote
(ExifTool calls it `AccelerationVector`). If Safari keeps it when you pick a photo, Photo mode
gives a full position from one ordinary night photo. Two things are unverified: its sign
convention and whether Safari's photo picker keeps it.

**Steps**
1. Camera app, Photo mode, night mode on, phone on something steady. Take 3 photos of the sky,
   held upright, then 1 held sideways (landscape).
2. AirDrop the originals to a computer and run `exiftool -a -G1 -AccelerationVector -Orientation IMG_xxxx.HEIC`.
   Write down the values.
3. In Star Nav → เครื่องมือ → เปิดรูปที่ถ่ายไว้, pick the same photos (the picker, "Most Compatible").
   Note whether the app asks for tilt ("จำดาวได้ แต่ยังไม่รู้ว่าทางไหนคือข้างล่าง") or gives a position.

**Pass:** the app gives a position within 5 km of the known point for the upright photos.
**If the answer is far off by about twice the camera's tilt:** the sign is inverted. Change
`upFromAppleAccel(a, sign = 1)` to `sign = -1` in `js/exif.js`. For the landscape photo, check the
orientation table in `orientUp`.

## T4. Goal 1 on a stand (median < 100 m)

**Needs:** a tripod with a panning head, a known point in Thailand (inside the gravity grid), and a clear sky.
Set the phone clock automatically while online first (the clock adds 44 m per 0.1 s of error).

**Steps** (one *session*)
1. Mount the phone upright on the tripod, the camera pointing about 70° up. Lock the tilt.
2. On the camera screen, press ถ่ายฟ้า (the round button), then turn **only the pan axis** 180°, press ถ่ายฟ้า again.
   Repeat until 8 shots (4 each way).
3. Write down the answer and the ± value.

Do **10 sessions** on different nights (or at least different hours).

**Record:** each answer and the known point. Compute the distance: open ดูแผนที่ and tap the known
point (the card shows km), or use เครื่องมือ → คิดด้วยมือ → ระยะทาง. **Pass:** the median of the 10 distances is under 100 m.

## T5. Goal 1 handheld (median < 5 km)

**Steps** (one session): hold the phone upright, camera about 65° up, press ถ่ายฟ้า, hold still
3 s; turn right 90°, repeat; 4 shots in total. Write down the answer. **10 sessions**, ideally
by 3 different people. **Pass:** the median distance to the known point is under 5 km.

## T6. Goal 2's one second, on the phone

**Steps:** ตั้งค่า → ทดสอบความเร็ว (T6) → เริ่มทดสอบ. It identifies 200 simulated half-covered skies.
It prints `answered/200 · correct x/answered · p50 · p99 · max ms` and the browser's user agent.
**Pass:** max < 1000 ms. (On the development machine in Chromium: median 3.1 ms, p99 204 ms, max 416 ms.)
The star fields are simulated, but the timing is the phone's own.

## T7. Goal 4: a first-time user in under 60 seconds

**Who:** 10 people who have never seen the app, outdoors, at night, with an iPhone
that has not opened the app before (or Safari's site data cleared).

**Script for the tester:** say only "This app finds where you are from the stars. Please find
your position." Do not help. Start the stopwatch when they get the phone with the app open on its
first screen. Stop it when the answer sheet shows a place and coordinates (คุณอยู่ใกล้ …) after **4 shots**.
(A single shot shows an answer too, with a warning. Record both times.)

**Record:** both times, where they hesitated, and every permission prompt they met.
**Pass:** the median of the 4-shot time is under 60 s. **Expected from a dry run of the steps:** 1 tap to start, 2 iOS permission prompts,
4 × (3 s hold + about 1 s solve + about 5 s turning) ≈ 40–45 s. This is an estimate, not a measurement.

## T8. Goal 5: by hand within 1 km in 10 minutes

**Who:** 10 students who know the competition syllabus (trigonometry, vectors), each with a
scientific calculator (Casio fx-991 class), the one-page method sheet (`MATH_TH.md`, section 3) and the
table the app gives (เครื่องมือ → คิดด้วยมือ: วันที่-เวลา, DUT1, P, T, and α′, δ, h′ of two stars).

**Steps:** give each student a different case (คิดด้วยมือ → "ใช้ค่าจากผลล่าสุดของคุณ" after a real fix, or
`node star-nav-lab/sim/hand_cases.mjs 10` for ten printed cases). Start the stopwatch, stop
it when they write a latitude and longitude.

**Record:** the time and the answer. Compute the distance to the app's answer (the page shows it).
**Pass:** the median time is ≤ 10 minutes, and the median distance is ≤ 1 km.
The arithmetic alone, done by the replica in `hand.js`, lands within 0.18 km in all 2,000
simulated cases (REPORT.md, goal 5), so any larger miss is a slip in keying or copying.

## T9. The redesign: first time, Thai, one hand, in the dark

**Settles** the brief's first "done means": a first-time user can find their location without instructions,
in Thai, one-handed, in the dark. Run it with T7's people if you like, but record it separately.

**Who:** 10 people who have never seen the app. Thai language set (the default). Outdoors, at night,
no torch. Safari site data cleared, so every permission prompt appears.

**Script:** hand over the phone with Star Nav open and say only "หาว่าตอนนี้อยู่ที่ไหน โดยใช้มือเดียว"
("find where you are, one hand only"). Do not help, and do not show the demo.

**Record:** for each person
- the time to the first answer, and to an answer after 4 shots;
- whether they ever used a second hand, and for what (a permission prompt, the shutter, pulling up the sheet);
- whether they opened ดูแผนที่ without being told, and whether they understood the circle ("is it a dot?" means no);
- every place they hesitated for more than 3 s, and what they said;
- whether the screen hurt their night vision (ask after; then repeat one shot in โหมดแดง).

**Pass:** 8 of 10 reach an answer after 4 shots without help, and none needed two hands for a step
in the main flow (shoot → answer → map). Anything else is a finding to fix, in the person's own words.

## T10. A stranger explains the method after one viewing

**Settles:** "a stranger can explain the method after one viewing".

**Who:** 10 people who have not seen the app or the method, ideally the age of the competition's judges and students.

**Steps:** after one 4-shot answer (a real one, or the demo, saying it is simulated), press ดูวิธีคิด → ดูแบบหนัง.
Let them watch the ~40 s cut once, with no pause and no commentary. Then ask: "อธิบายให้ฟังหน่อยว่าแอปรู้ได้ยังไงว่าเราอยู่ที่ไหน"
("tell me how the app knows where you are").

**Score** each explanation for the 5 ideas (1 point each):
1. the stars in the photo are recognised by their pattern (triangles);
2. the phone knows which way is down (gravity / tilt);
3. the point straight overhead (the zenith) is found among the stars;
4. the time turns that point in the sky into a place on Earth;
5. more shots in different directions make the circle smaller.

**Pass:** median score ≥ 4 of 5. Write down which idea is missed most often: that step of the film needs work.
Then let them try ดูทีละขั้น and note whether it fills the gap.

## T11. Red mode over the live camera and the map on iOS

**Why:** red mode greys the page and multiplies a red layer over it (DECISIONS D34). Chromium composites that over
`<video>` and `<canvas>`; whether iOS Safari does is unknown.

**Steps:** in a dark room, open the app (camera live), press the moon icon. Look at the live sky, take one shot,
open the answer, ดูแผนที่, ดูวิธีคิด → ดูแบบหนัง.
**Record:** a screenshot of each. **Pass:** nothing on any screen is white, green, blue or amber; the camera image
itself is red. **If the video stays in colour:** note the iOS version; the fix is to tint the video with its own
CSS filter in red mode.

## T12. iOS permission prompts

**Steps:** clear Safari's site data for the app. Open it. Write down every prompt in order, its wording,
and what the app shows next. Then repeat four times, each time refusing one thing:
1. refuse the camera → the first screen should say "เปิดกล้องไม่ได้" with what to do, เปิดรูป, and ดูเดโม (จำลอง);
2. refuse motion → after a shot, "อ่านความเอียงไม่ได้" with what to do; star names still appear;
3. refuse the compass (ดูแผนที่ → tap the map → เปิดเข็มทิศ → don't allow) → the dial goes dashed with "น. ขึ้น" and the bearing still shows;
4. Low Power Mode on → does the camera still start, and does the shot still take 3 s?

**Pass:** no screen ever shows a bare dash, a blank screen or an English system error, and every refusal
says what to do.

## T13. 60 fps on a real iPhone

**Why:** the frame times in REPORT.md were measured in headless Chromium
drawing in software on a 4-core Linux machine. They are a proxy, not a phone.

**Needs:** a Mac with Safari, the iPhone on a cable, Safari → Settings → Advanced → Web Inspector on the phone.
**Steps:** Develop menu → the iPhone → Star Nav. Timelines → Rendering Frames → record while you:
1. play the film (ดูแบบหนัง) start to end;
2. drag and pinch the map for 20 s at the country view and at street view;
3. step through ดูทีละขั้น 1 → 12;
4. hold the live camera on the sky for 10 s.
**Record:** the share of frames over 16.7 ms and the worst frame, for each. Note the iPhone model. After the film, type
`__film.dpr` in the Web Inspector console: 2 means the film never had to lower its resolution (DECISIONS D56); 1.5 or 1 means it
did, and the step it took is part of the result. In the film, also note the frames at 5–22 s (the whole photo as terrain, then
its peaks shrinking into dots) and at 51–53 s (the dive into the map): those are the heaviest in Chromium (DECISIONS D60).
**Pass:** at least 95% of frames under 16.7 ms in each, and no frame over 50 ms outside the first second of a screen.

## T14. The compass: held up vs flat, and the star fix

**Why:** the map's arrow corrects the phone's compass with the stars: each shot records the compass heading
and the camera axis' true azimuth from the stars, and their difference corrects both declination and the
phone's own error (DECISIONS D42). That assumes iOS reports the same heading reference when the phone is held
up at the sky as when it is held flat for the map. Nobody has checked.

**Needs:** a clear night, a landmark you can see (a tower, a mountain top) whose true bearing from where you
stand you know to 1° (from a map with a ruler, or two GPS points).
**Steps:**
1. Take 4 shots. Open ดูแผนที่, tap the landmark on the map. The card says "เข็มทิศแก้ด้วยดาวแล้ว ±n°".
2. Hold the phone flat and turn until the arrow points straight up the screen. Sight along the phone's long edge.
   Write down how far the landmark is from that line (degrees, left or right).
3. Repeat 2 with a new session (เริ่มใหม่) and **no** shots that use the camera (e.g. an answer from ใส่มุมดาวเอง):
   the card then says "เข็มทิศของเครื่อง".
**Pass:** with the star fix, the landmark is within the card's ± of the arrow, and closer than without it.
**If the star fix is worse:** iOS uses a different heading reference when the phone is upright. Note the iOS version.

## T15. Add to Home Screen, then everything offline

**Steps:** open the app online, wait 10 s, then Share → Add to Home Screen. Turn on airplane mode.
Open it from the Home Screen. Check ตั้งค่า → ออฟไลน์ says "ใช้ได้แบบออฟไลน์". Then: take 4 shots (or run
the demo), open ดูแผนที่ and zoom to street level, ดูวิธีคิด → ดูแบบหนัง and ดูทีละขั้น, บันทึก the result, close
the app fully, reopen it still offline, เครื่องมือ → ผลที่บันทึกไว้ → open it → ดูวิธีคิด.
**Pass:** every step works with no network. (In Chromium, `shots/offline.cjs` and `shots/saved_offline.cjs` pass.
iOS may evict a service worker's cache after weeks unused; that is not tested.)

## T16. Safe areas

**Steps:** on an iPhone with a Dynamic Island and one with a notch or home button, in Safari and from the Home Screen,
look at: the first screen, the shutter, the answer sheet pulled up, the map with a pin card, the film, the step view.
**Pass:** nothing is under the island/notch or the home bar, and every button is reachable with the thumb of the
hand holding the phone (the shutter, ดูแผนที่, ถัดไป). Screenshots of each.

## T17. The judges' demo on the phone

**Steps:** indoors, with the camera covered: open the app, press ดูเดโม (จำลอง) (or เครื่องมือ → เดโมทั้งเรื่อง).
Do not touch it until it ends. **Record:** the time it takes (about 94 s in Chromium), whether every screen
shows "ข้อมูลจำลอง ไม่ใช่ผลจริง" or "จำลอง", and whether หยุดเดโม stops it cleanly at any point.
**Pass:** it runs to the map with a pin without a touch, and it is never possible to mistake it for a real fix.

