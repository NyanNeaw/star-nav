/* Words. Thai first; English with the toggle. Plain, short, no particles. */
const S = {
  th: {
    appName: 'Star Nav',
    // status
    stLoading: 'กำลังเตรียม', stReady: 'พร้อม', stHold: 'ถือนิ่ง ๆ', stSolving: 'กำลังหาดาว', stNoCam: 'ไม่มีกล้อง', stDemo: 'เดโม (จำลอง)', stSimFeed: 'กล้องจำลอง',
    // sky screen
    aimHint: 'ชี้ฟ้าแล้วกดถ่าย ถือนิ่ง 3 วินาที', aimSub: 'ถ่ายครบ 4 ทิศจะแม่นขึ้นมาก', aimNext: 'หันไปอีกทิศแล้วถ่ายต่อ',
    aimLeft: 'อีก {n} ทิศ', aimDone: 'ครบ 4 ทิศแล้ว ถ่ายเพิ่มได้อีก',
    holdSecs: 'ถือนิ่ง {n}', shutter: 'ถ่ายฟ้า', openPhoto: 'เปิดรูป', tools: 'เครื่องมือ', settings: 'ตั้งค่า', redMode: 'โหมดแดง',
    tilt: 'เงย {a}°', facing: 'หัน{d}',
    dirN: 'เหนือ', dirE: 'ตะวันออก', dirS: 'ใต้', dirW: 'ตะวันตก', dirNE: 'ตะวันออกเฉียงเหนือ', dirSE: 'ตะวันออกเฉียงใต้', dirSW: 'ตะวันตกเฉียงใต้', dirNW: 'ตะวันตกเฉียงเหนือ',
    pipN: 'น', pipE: 'อ', pipS: 'ต', pipW: 'ตก',
    noCamTitle: 'เปิดกล้องไม่ได้', noCamText: 'อนุญาตให้ Safari ใช้กล้อง: การตั้งค่า › Safari › กล้อง แล้วเปิดหน้านี้ใหม่ หรือใช้รูปที่ถ่ายไว้แล้ว',
    noCamTry: 'ลองอีกครั้ง', tryDemo: 'ดูเดโม (จำลอง)', demoStop: 'หยุดเดโม', demoStopped: 'หยุดเดโมแล้ว', demoDone: 'จบเดโม ผลทั้งหมดเป็นข้อมูลจำลอง', demoFailed: 'เดโมสะดุด ลองใหม่จากเครื่องมือ',
    motionTitle: 'อ่านความเอียงไม่ได้', motionText: 'ไม่มีความเอียงก็บอกชื่อดาวได้ แต่บอกตำแหน่งไม่ได้ อนุญาต "การเคลื่อนไหวและการวางแนว" ให้ Safari แล้วลองใหม่',
    // answer
    nearYou: 'คุณอยู่ใกล้', around: 'คุณอยู่แถว', tooWide: 'ยังบอกชื่อที่ไม่ได้', tooWideSub: 'ความคลาดยังกว้างเกินกว่าจะบอกว่าใกล้ที่ไหน',
    outside: 'นอกแผนที่ประเทศไทย', outsideSub: 'แผนที่ในเครื่องมีแค่ประเทศไทย ดูพิกัดด้านล่าง',
    placeKind: ['เมืองใหญ่', 'ตัวเมือง', 'หมู่บ้าน', 'หมู่บ้าน', 'บ้าน'], placeAway: 'ห่าง{k} {d} ไปทาง{dir}', placeHere: 'อยู่ใน{k}',
    nearestTown: 'ตัวเมืองที่ใกล้สุด: {n} {d}',
    errLine: 'อาจคลาดได้ราว ±{d}', errOneShot: 'ภาพเดียวยังคลาดได้ราว ±{d} หันไปทิศอื่นแล้วถ่ายอีก {n} ภาพ',
    showMap: 'ดูแผนที่', showMethod: 'ดูวิธีคิด', details: 'รายละเอียด', fromShots: 'จาก {n} ภาพ · ดาว {m} ดวง',
    named: 'ดาวที่จำได้', shotsUsed: 'ภาพที่ใช้', gravity: 'แก้ทิศแรงโน้มถ่วง', gravityOff: 'นอกตารางแรงโน้มถ่วง อาจคลาดอีกราว 200 ม.',
    takenAt: 'ถ่ายเมื่อ', tz: 'เขตเวลา', tzAuto: 'ตามเครื่อง', timeMissing: 'รูปนี้ไม่บอกเวลา ใส่เวลาที่ถ่าย', timeWrong: 'เวลานี้น่าจะผิด: ตอนนั้นที่นี่ดวงอาทิตย์อยู่สูง {a}° ฟ้ายังสว่าง',
    useTime: 'ใช้เวลานี้', save: 'บันทึก', saved: 'บันทึกแล้ว', newSession: 'เริ่มใหม่', newQ: 'เริ่มใหม่?', newText: 'ภาพที่ถ่ายไว้ {n} ภาพจะไม่ถูกใช้แล้ว', newGo: 'เริ่มใหม่',
    noTiltTitle: 'จำดาวได้ แต่ยังไม่รู้ว่าทางไหนคือข้างล่าง', noTiltText: 'ตำแหน่งมาจากมุมระหว่างดาวกับทิศ "ขึ้น" รูปนี้ไม่ได้บันทึกความเอียงของเครื่องไว้ ถ่ายด้วยกล้องในแอปจะได้ความเอียงมาด้วย',
    namedStars: 'จำดาวได้ {n} ดวง', noStars: 'ไม่เจอดาวในภาพนี้', noStarsText: 'ลองชี้ไปที่ฟ้าโล่ง ไม่มีเมฆหรือแสงไฟ ใช้เลนส์ 1× และถือนิ่ง 3 วินาที',
    tooFew: 'เจอจุดสว่าง {n} จุด แต่ยังจับคู่กับแผนที่ดาวไม่ได้', tooFewText: 'ต้องเห็นดาวอย่างน้อยราว 8 ดวง ลองถ่ายตรงที่ฟ้ามืดกว่านี้',
    fewStars: 'เห็นจุดสว่างแค่ {n} จุด', fewStarsText: 'ต้องเห็นดาวราว 8 ดวงขึ้นไป ลองถ่ายตรงที่ฟ้ามืดกว่านี้ ใช้เลนส์ 1× และถือนิ่ง 3 วินาที',
    glare: 'มีดวงจันทร์หรือแสงไฟในภาพ', glareText: 'แสงจ้ากลบดาวรอบ ๆ เห็นจุดอื่นแค่ {n} จุด ต้องราว 8 ลองหันไปทางอื่นแล้วถ่ายอีกครั้ง',
    // map
    back: 'กลับ', northUp: 'ทิศเหนืออยู่ด้านบน', compassOn: 'หมุนตามเข็มทิศ', youAreHere: 'คุณอยู่ในวงนี้',
    tapMap: 'แตะแผนที่เพื่อปักหมุด', pinAway: '{d}', pinDir: '{b}° {dir}', alreadyThere: 'คุณอาจอยู่ที่นั่นแล้ว',
    compassFix: 'เข็มทิศแก้ด้วยดาวแล้ว', compassRaw: 'เข็มทิศของเครื่อง', compassNone: 'ไม่มีเข็มทิศ: ทิศเหนืออยู่ด้านบน', osm: '© OpenStreetMap contributors',
    noMap: 'ยังไม่มีตำแหน่ง', noMapText: 'ถ่ายฟ้าก่อน แล้วจะเห็นตัวเองบนแผนที่', mapLoading: 'กำลังโหลดแผนที่', copNoteTwo: 'สองวงตัดกันสองจุด เครื่องหมายของ c เลือกจุดที่เป็นคุณ แตะลูกโลกเพื่อดูอีกครั้ง', copNotePolaris: 'วงของดาวเหนือแทบเป็นเส้นละติจูด ดาวดวงที่สองบอกลองจิจูด แตะลูกโลกเพื่อดูอีกครั้ง', copNoteAngles: 'คุณอยู่บนทุกวงพร้อมกัน จุดที่ทุกวงผ่านคือคำตอบ แตะลูกโลกเพื่อดูอีกครั้ง', copTitle: 'วงตำแหน่งบนลูกโลก', mapFailed: 'เปิดแผนที่ไม่ได้ ลองโหลดหน้าใหม่ตอนมีเน็ตหนึ่งครั้ง', nearPlace: 'ห่าง {n} {d}', within: 'ในวง', removePin: 'เอาหมุดออก', nShort: 'น. ขึ้น', compassAsk: 'เปิดเข็มทิศ',
    // tools
    toolsTitle: 'เครื่องมือ', tPhoto: 'เปิดรูปที่ถ่ายไว้', tPhotoSub: 'รูปจากแอปกล้อง ใช้เลนส์ 1×',
    tAngles: 'ใส่มุมดาวเอง', tAnglesSub: 'วัดมุมเงยของดาว 2 ดวงขึ้นไป', tHand: 'คิดด้วยมือ', tHandSub: 'ทุกขั้นด้วยเครื่องคิดเลขวิทยาศาสตร์',
    tSim: 'ความแม่นจำลอง', tSimSub: 'ลองเปลี่ยนค่าความคลาดแล้วดูผล', tSaved: 'ผลที่บันทึกไว้', tSavedSub: 'เปิดดูอีกครั้ง ใช้ได้แบบออฟไลน์',
    tDemo: 'เดโมทั้งเรื่อง', tDemoSub: 'ข้อมูลจำลอง เล่นได้ในห้อง', tLang: 'English', tLangSub: 'Switch to English',
    close: 'ปิด',
    // angles
    anglesTitle: 'ใส่มุมดาวเอง', anglesIntro: 'เลือกดาว แล้วใส่มุมเงยจากขอบฟ้า (องศา) ใช้ปุ่มเล็งเพื่อวัดด้วยขอบบนของโทรศัพท์',
    star: 'ดาว', altitude: 'มุมเงย', measure: 'เล็ง', addStar: 'เพิ่มดาว', when: 'เวลา', now: 'ตอนนี้', findMe: 'หาตำแหน่ง',
    anglesNeed: 'ต้องมีมุมเงยของดาวอย่างน้อย 2 ดวง', mirror: 'มีอีกจุดที่เข้ากันได้: {p}', polarisOnly: 'ดาวเหนืออย่างเดียวบอกได้แค่ละติจูด {a}° ถึง {b}°',
    // hand
    handTitle: 'คิดด้วยมือ', handTwo: 'ดาว 2 ดวง', handPolaris: 'ดาวเหนือ', handDest: 'ระยะทาง', handExample: 'ตัวอย่างจำลองที่เลย (ยังไม่มีผลจริง)', handFromLast: 'ใช้ค่าจากผลล่าสุดของคุณ',
    handGiven: 'สิ่งที่ให้มา', handCheck: 'ค่าของคุณ', handAnswer: 'คำตอบที่คิดได้', handVsApp: 'ห่างจากคำตอบของแอป {d}', handNone: 'ยังไม่มีข้อมูล',
    // sim
    simTitle: 'ความแม่นจำลอง', simIntro: 'จำลองทั้งหมด ไม่ใช่ผลวัดจริง ใช้กระบวนการเดียวกับแอป', simStand: 'ขาตั้ง', simHand: 'ถือมือ',
    simShots: 'จำนวนภาพ', simSecs: 'วินาทีต่อภาพ', simWander: 'ไบแอสเลื่อน (µg)', simClock: 'นาฬิกาคลาด (วินาที)', simSway: 'มือสั่น (µg)', simGrid: 'แก้แรงโน้มถ่วง',
    simRun: 'จำลอง', simRunning: 'กำลังจำลอง {a}/{b}', simMedian: 'ค่ากลาง', simP90: '90% อยู่ใน', simBanner: 'ผลจำลอง', simTrials: '{n} รอบ',
    // saved
    savedTitle: 'ผลที่บันทึกไว้', savedNone: 'ยังไม่มีผลที่บันทึกไว้ หลังได้คำตอบ ดึงแผ่นขึ้นแล้วกด "บันทึก"', open: 'เปิด', del: 'ลบ', delQ: 'ลบผลนี้?', delText: 'ลบแล้วเอาคืนไม่ได้',
    // settings
    settingsTitle: 'ตั้งค่า', lang: 'ภาษา', red: 'โหมดแดง', redSub: 'ทุกอย่างเป็นสีแดง ตาจะยังปรับกับความมืด', weather: 'อากาศ (ใช้คิดการหักเหของแสง)',
    pressure: 'ความกดอากาศ (hPa)', temp: 'อุณหภูมิ (°C)', dut1: 'DUT1 (วินาที)', dut1Sub: 'เว้นว่างเพื่อใช้ตาราง IERS ในเครื่อง', grid: 'แก้ทิศแรงโน้มถ่วง (ไทย)',
    sensorLog: 'บันทึกเซนเซอร์ (T2)', logStart: 'เริ่มบันทึก', logStop: 'หยุดและบันทึกไฟล์', speed: 'ทดสอบความเร็ว (T6)', speedRun: 'เริ่มทดสอบ',
    tech: 'ข้อมูลทางเทคนิค', iers: 'ตาราง IERS ถึง {d}', catalog: 'แคตตาล็อกดาว {n} ดวง (HYG v4.1)', credits: 'ที่มา',
    // errors
    badPhotoTitle: 'อ่านรูปนี้ไม่ได้', badPhotoText: 'ไฟล์นี้ไม่ใช่รูปที่เครื่องนี้เปิดได้ ลองรูป JPEG, PNG หรือ HEIC จากกล้อง', errTitle: 'มีบางอย่างผิดพลาด', errText: 'ลองอีกครั้ง ถ้ายังไม่ได้ ส่งข้อความด้านล่างให้ผู้พัฒนา',
    offline: 'ใช้ได้แบบออฟไลน์', offlineNot: 'ยังไม่ได้ เปิดแอปตอนมีเน็ตอีกครั้ง', offlineRow: 'ออฟไลน์', km: 'กม.', m: 'ม.', simulated: 'จำลอง', simulatedLong: 'ข้อมูลจำลอง ไม่ใช่ผลจริง',
    // method
    method: 'วิธีคิด', film: 'ดูแบบหนัง', filmSub: 'ราว 1 นาที', steps: 'ดูทีละขั้น', stepsSub: 'ทีละขั้น พร้อมสูตรและตัวเลขของคุณ', methodFor: 'ของภาพนี้',
    shootAgain: 'ถ่ายอีกครั้ง', camBack: 'กลับไปกล้อง', camBackTip: 'ปิดรูปนี้แล้วเปิดกล้อง', ansShow: 'ดูผล', ansShowTip: 'เปิดผลของรูปนี้อีกครั้ง', backToSky: 'กลับไปที่ฟ้า', noTimeTitle: 'จำดาวได้แล้ว แต่ยังไม่รู้เวลาที่ถ่าย', tiltManual: 'ถ้ารู้มุมเอียงของเครื่องตอนถ่าย (β, γ องศา) ใส่ตรงนี้',
    yourLat: 'ละติจูดของคุณ', polarisLonNeed: 'ดาวเหนือบอกได้แค่ละติจูด ใส่ดาวอีกดวงเพื่อรู้ลองจิจูด', centreNear: 'จุดกลางอยู่แถว {n}', yourPos: 'ตำแหน่งของคุณ',
    errOnePhoto: 'รูปเดียวยังคลาดได้ราว ±{d} ถ่ายด้วยกล้องในแอปหลายทิศจะแม่นขึ้น',
    stNoStarsSt: 'ไม่เจอดาว', stFew: 'ดาวน้อยเกินไป', stBright: 'แสงจ้าในภาพ', stNoMatch: 'ยังจับคู่ดาวไม่ได้', stNamed: 'จำดาวได้ {n} ดวง', stFound: 'ได้ตำแหน่งแล้ว', stError: 'ผิดพลาด',
    whenSub: 'เวลาของเครื่องนี้', simNone: 'ทุกรอบหาตำแหน่งไม่ได้ ลองเพิ่มจำนวนภาพ', langTh: 'ไทย', langEn: 'English', distance: 'ระยะทาง',
    creditsText: 'ข้อมูลแผนที่ © OpenStreetMap contributors (ODbL) · แคตตาล็อกดาว HYG v4.1 (CC BY-SA) · ตาราง IERS · GGMplus (Curtin University) · ฟอนต์ Anuphan, IBM Plex Mono, Kanit (OFL)',
    replay: 'ดูอีกครั้ง', pause: 'หยุดชั่วคราว', play: 'เล่นต่อ', next: 'ถัดไป', prev: 'ก่อนหน้า', skip: 'ข้าม',
  },
  en: {
    appName: 'Star Nav',
    stLoading: 'Getting ready', stReady: 'Ready', stHold: 'Hold still', stSolving: 'Finding stars', stNoCam: 'No camera', stDemo: 'Demo (simulated)', stSimFeed: 'Simulated camera',
    aimHint: 'Point at the sky and shoot. Hold still for 3 s', aimSub: 'Shooting 4 ways makes it much more accurate', aimNext: 'Turn to another side and shoot again',
    aimLeft: '{n} more ways', aimDone: 'All 4 ways done. More shots still help',
    holdSecs: 'Hold {n}', shutter: 'Shoot the sky', openPhoto: 'Open photo', tools: 'Tools', settings: 'Settings', redMode: 'Red mode',
    tilt: '{a}° up', facing: 'facing {d}',
    dirN: 'north', dirE: 'east', dirS: 'south', dirW: 'west', dirNE: 'north-east', dirSE: 'south-east', dirSW: 'south-west', dirNW: 'north-west',
    pipN: 'N', pipE: 'E', pipS: 'S', pipW: 'W',
    noCamTitle: 'The camera won’t open', noCamText: 'Let Safari use the camera: Settings › Safari › Camera, then reopen this page. Or use a photo you already took.',
    noCamTry: 'Try again', tryDemo: 'Watch the demo (simulated)', demoStop: 'Stop the demo', demoStopped: 'Demo stopped', demoDone: 'Demo over. Every result in it was simulated', demoFailed: 'The demo stopped. Start it again from Tools',
    motionTitle: 'No tilt reading', motionText: 'Without the tilt the app can name stars but can’t place you. Allow “Motion & Orientation” for Safari and try again.',
    nearYou: 'You are near', around: 'You are around', tooWide: 'Too uncertain to name a place', tooWideSub: 'The error is still too wide to say what you are near',
    outside: 'Outside the map of Thailand', outsideSub: 'The offline map covers Thailand only. Your coordinates are below',
    placeKind: ['city', 'town', 'village', 'hamlet', 'house'], placeAway: '{d} {dir} of the {k}', placeHere: 'In the {k}',
    nearestTown: 'Nearest town: {n} {d}',
    errLine: 'Could be off by about ±{d}', errOneShot: 'One shot can be off by ±{d}. Turn and shoot {n} more',
    showMap: 'Show map', showMethod: 'How it works', details: 'Details', fromShots: 'From {n} shots · {m} stars',
    named: 'Stars named', shotsUsed: 'Shots used', gravity: 'Gravity correction', gravityOff: 'Outside the gravity grid: may be ~200 m further off',
    takenAt: 'Taken at', tz: 'Time zone', tzAuto: 'from this phone', timeMissing: 'This photo has no time. Enter when it was taken', timeWrong: 'This time looks wrong: the Sun was {a}° up there, so the sky was light',
    useTime: 'Use this time', save: 'Save', saved: 'Saved', newSession: 'Start over', newQ: 'Start over?', newText: 'The {n} shots so far will no longer be used', newGo: 'Start over',
    noTiltTitle: 'Stars named, but which way is down?', noTiltText: 'Your position comes from the angle between the stars and “up”. This photo didn’t record the phone’s tilt. Shoot with the in-app camera to get it.',
    namedStars: '{n} stars named', noStars: 'No stars found in this picture', noStarsText: 'Aim at clear sky away from clouds and lights, use the 1× lens and hold still for 3 s',
    tooFew: '{n} bright spots found, but they don’t match the star map yet', tooFewText: 'About 8 stars are needed. Try a darker part of the sky',
    fewStars: 'Only {n} bright spots found', fewStarsText: 'About 8 stars are needed. Try a darker part of the sky, use the 1× lens and hold still for 3 s',
    glare: 'The Moon or a light is in the picture', glareText: 'Its glare hides the stars near it. Only {n} other spots seen, about 8 needed. Turn away from it and shoot again',
    back: 'Back', northUp: 'North is up', compassOn: 'Turning with the compass', youAreHere: 'You are in this circle',
    tapMap: 'Tap the map to drop a pin', pinAway: '{d}', pinDir: '{b}° {dir}', alreadyThere: 'You may already be there',
    compassFix: 'Compass corrected by the stars', compassRaw: 'Phone compass', compassNone: 'No compass: north is up', osm: '© OpenStreetMap contributors',
    noMap: 'No position yet', noMapText: 'Shoot the sky first, then you’ll see yourself on the map', mapLoading: 'Loading the map', copNoteTwo: 'Two circles cross at two points. The sign of c picks the one that is you. Tap the globe to replay', copNotePolaris: 'Polaris’s circle is almost a line of latitude; the second star gives the longitude. Tap the globe to replay', copNoteAngles: 'You are on every circle at once: where they all pass is the answer. Tap the globe to replay', copTitle: 'Circles of position on the globe', mapFailed: 'The map didn’t open. Reload once while online', nearPlace: '{d} from {n}', within: 'within', removePin: 'Remove the pin', nShort: 'N up', compassAsk: 'Use the compass',
    toolsTitle: 'Tools', tPhoto: 'Open a photo', tPhotoSub: 'From the Camera app, 1× lens',
    tAngles: 'Type star angles', tAnglesSub: 'Altitudes of 2 or more stars', tHand: 'By hand', tHandSub: 'Every step on a scientific calculator',
    tSim: 'Simulated accuracy', tSimSub: 'Change the errors and see the result', tSaved: 'Saved results', tSavedSub: 'Open them again, offline',
    tDemo: 'The whole story', tDemoSub: 'Simulated data, works indoors', tLang: 'ภาษาไทย', tLangSub: 'เปลี่ยนเป็นภาษาไทย',
    close: 'Close',
    anglesTitle: 'Type star angles', anglesIntro: 'Pick a star and type its altitude above the horizon in degrees. Aim uses the phone’s top edge.',
    star: 'Star', altitude: 'Altitude', measure: 'Aim', addStar: 'Add star', when: 'Time', now: 'Now', findMe: 'Find me',
    anglesNeed: 'Altitudes of at least 2 stars are needed', mirror: 'Another place also fits: {p}', polarisOnly: 'Polaris alone gives latitude between {a}° and {b}°',
    handTitle: 'By hand', handTwo: 'Two stars', handPolaris: 'Polaris', handDest: 'Distance', handExample: 'Simulated example at Loei (no real result yet)', handFromLast: 'Using your latest result',
    handGiven: 'Given', handCheck: 'Yours', handAnswer: 'Your answer', handVsApp: '{d} from the app’s answer', handNone: 'Nothing yet',
    simTitle: 'Simulated accuracy', simIntro: 'All simulated, not measured. Same pipeline as the app.', simStand: 'Stand', simHand: 'Handheld',
    simShots: 'Shots', simSecs: 'Seconds per shot', simWander: 'Bias wander (µg)', simClock: 'Clock error (s)', simSway: 'Hand sway (µg)', simGrid: 'Gravity correction',
    simRun: 'Simulate', simRunning: 'Simulating {a}/{b}', simMedian: 'Median', simP90: '90% within', simBanner: 'Simulated', simTrials: '{n} runs',
    savedTitle: 'Saved results', savedNone: 'Nothing saved yet. After an answer, pull the sheet up and tap “Save”.', open: 'Open', del: 'Delete', delQ: 'Delete this result?', delText: 'It can’t be brought back',
    settingsTitle: 'Settings', lang: 'Language', red: 'Red mode', redSub: 'Everything turns red so your eyes stay dark-adapted', weather: 'Weather (for refraction)',
    pressure: 'Pressure (hPa)', temp: 'Temperature (°C)', dut1: 'DUT1 (s)', dut1Sub: 'Leave empty to use the built-in IERS table', grid: 'Gravity correction (Thailand)',
    sensorLog: 'Sensor log (T2)', logStart: 'Start recording', logStop: 'Stop and save file', speed: 'Speed test (T6)', speedRun: 'Run test',
    tech: 'Technical', iers: 'IERS table to {d}', catalog: 'Star catalogue: {n} stars (HYG v4.1)', credits: 'Credits',
    badPhotoTitle: 'Can’t read this picture', badPhotoText: 'This file isn’t a picture this phone can open. Try a JPEG, PNG or HEIC from the camera.', errTitle: 'Something went wrong', errText: 'Try again. If it keeps happening, send the text below to the developer.',
    offline: 'Works offline', offlineNot: 'Not yet: open the app once more online', offlineRow: 'Offline', km: 'km', m: 'm', simulated: 'simulated', simulatedLong: 'Simulated data, not a real result',
    method: 'How it works', film: 'Watch the film', filmSub: 'About a minute', steps: 'Step by step', stepsSub: 'One step at a time, with the formula and your numbers', methodFor: 'for this picture',
    shootAgain: 'Shoot again', camBack: 'Back to camera', camBackTip: 'Close this photo and turn the camera on', ansShow: 'See the result', ansShowTip: 'Open this photo’s result again', backToSky: 'Back to the sky', noTimeTitle: 'Stars named, but when was it taken?', tiltManual: 'If you know the phone’s tilt when it was taken (β, γ in degrees), enter it here',
    yourLat: 'Your latitude', polarisLonNeed: 'Polaris gives latitude only. Add another star for longitude', centreNear: 'The centre is around {n}', yourPos: 'Your position',
    errOnePhoto: 'One photo can be off by ±{d}. Shooting several ways with the in-app camera is much better',
    stNoStarsSt: 'No stars', stFew: 'Too few stars', stBright: 'Glare in the picture', stNoMatch: 'No match yet', stNamed: '{n} stars named', stFound: 'Position found', stError: 'Error',
    whenSub: 'This phone’s time', simNone: 'No run found a position. Try more shots', langTh: 'ไทย', langEn: 'English', distance: 'Distance',
    creditsText: 'Map data © OpenStreetMap contributors (ODbL) · HYG v4.1 star catalogue (CC BY-SA) · IERS tables · GGMplus (Curtin University) · Fonts: Anuphan, IBM Plex Mono, Kanit (OFL)',
    replay: 'Watch again', pause: 'Pause', play: 'Play', next: 'Next', prev: 'Back', skip: 'Skip',
  },
};

let lang = localStorage.getItem('starnav.lang') || 'th';
export const getLang = () => lang;
export function t(key, vars) {
  let s = S[lang][key] ?? S.th[key] ?? key;
  if (vars && typeof s === 'string') s = s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
  return s;
}
export function setLang(l) {
  lang = l; localStorage.setItem('starnav.lang', l);
  document.documentElement.lang = l;
  applyStrings();
  document.dispatchEvent(new Event('langchange'));
}
export function applyStrings(root = document) {
  root.querySelectorAll('[data-t]').forEach(el => { el.textContent = t(el.dataset.t); });
  root.querySelectorAll('[data-t-label]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.tLabel)); el.title = t(el.dataset.tLabel); });
  root.querySelectorAll('[data-t-ph]').forEach(el => { el.placeholder = t(el.dataset.tPh); });
}
document.documentElement.lang = lang;
