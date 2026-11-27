# Goh-Jaeng Sampler — Android MIDI + Background (ต้นแบบทดสอบ)

นี่คือ **โปรเจกต์ Android Studio ที่ยังไม่ได้คอมไพล์/ทดสอบกับมือถือจริง** ไม่ใช่ APK สำเร็จรูป

## คงอะไรจากไฟล์ ESP32 ที่ให้มา
- `app/src/main/assets/play.html`, `play.css`, `play.js`: ถอดจาก `sampler_assets(3).h` ตรงตามไฟล์ที่อัปโหลด (หน้าจอ PERFORMANCE/SAMPLE/SEQUENCE, 10 banks, 12 patterns/bank, 36 tracks, MIDI MAP, import/export)
- `native.js` เป็นชั้นเชื่อม Android; ไม่แทน HTML เดิมด้วยหน้าใหม่
- BLE MIDI Goh-Jaeng ใช้ service UUID `03b80e5a-ede8-4b33-a751-6ce34ec4c700`, characteristic `7772e5db-3868-4112-a1a9-f2669d106bf3`
- Note/CC defaults ยึด JavaScript ดั้งเดิม; เมื่อจอดับมีตัวแมปคำสั่ง native (หมายเหตุ: ชุดฟังก์ชันเสริมใน MIDI MAP อาจยังแตกต่างกัน)

## ทำงานอย่างไร
- WebView โหลดหน้า Sampler จาก Android assets แบบ secure origin (https://appassets.androidplatform.net/play) เพื่อรองรับ IndexedDB
- เมื่อเลือกไฟล์เสียงผ่านหน้า SAMPLE ไฟล์จะถูกเก็บใน IndexedDB และคัดลอกไปยัง storage ของแอปสำหรับ SoundPool
- ตัวเล่น SEQUENCE ทำงานใน Android foreground mediaPlayback service บนเธรดของตัวเอง; JavaScript timers ไม่เป็นตัวกำหนดเวลาของเสียง
- ขณะปิดหน้าจอ Service จะทำต่อ; notification ช่วยให้เห็นสถานะและสั่ง STOP
- MIDI: เข้า ☰ > MIDI MAP > เชื่อมต่อ Goh-Jaeng Bluetooth MIDI และกดยืนยันอนุญาต Bluetooth Nearby Devices เมื่อแอปร้องขอ
- ขณะเปิดจอ MIDI ส่งเข้า onMidi() เดิม (LEARN/Note/CC); เมื่อดับจอ MIDI callback จาก BLE จะจัดการคำสั่งพื้นฐานใน Service
- ขณะจอดับ MIDI default Note 8 = PLAY/STOP, Note 110 = RESTART, Note 1–109 (เว้น 8) เลือกแพตเทิร์น, CC0 BPM, CC32 BANK

## Build APK บน GitHub (Windows)
1. สร้าง Repository ใหม่ **Private** แนะนำ `GohJaengSampler-Android`. ไม่ควรใช้ `Thaksonchai/Thaksonchai` เพราะเป็น repository ของหน้าโปรไฟล์
2. แตก ZIP แล้วเข้าโฟลเดอร์ `GohJaengSampler_Android_MIDI_Background` เลือก **ไฟล์ทั้งหมดภายใน** (รวม `.github` ที่ซ่อนไว้) และอัปโหลดเข้า repository root
3. ดูให้ไฟล์อยู่ที่ `/app/build.gradle` และ `/.github/workflows/build-apk.yml`, **ไม่ใช่** `/GohJaengSampler_Android_MIDI_Background/app/...`
4. Commit changes > Actions > Build Goh-Jaeng Android MIDI APK > Run workflow
5. เมื่อเขียว ดาวน์โหลด Artifact `GohJaengSampler-MIDI-Background-APK` > `app-debug.apk`

## สำคัญ — ข้อจำกัดที่ต้องทดสอบจริง
- เสียง Native ตัวอย่างนี้ใช้ SoundPool สำหรับ one-shot/sample; การนำไฟล์ MD/Loop ยาวมากไปใส่ SoundPool อาจไม่เหมาะสมหรือโหลดไม่สำเร็จ. **ยังไม่ได้ย้าย MD editor และ waveform ของรุ่นอื่นมา** เพราะไฟล์ `sampler_assets(3).h` ที่ให้มาเป็นหน้า GJ Wi-Fi Sampler (PERFORM/SAMPLE/SEQUENCE) ไม่ใช่หน้า MD เต็ม.
- Clock scheduler ใน Java ใช้ timer ละเอียดระดับมิลลิวินาที ไม่ได้เป็นเครื่อง audio thread sample-accurate; จึงไม่รับประกัน latency เป็นศูนย์หรือความนิ่งระดับเครื่องกลองฮาร์ดแวร์
- Android OEM บางเครื่องจำกัด background/battery: ให้ตั้ง Battery > Unrestricted สำหรับแอป และไม่ปัดแอปออกจาก recent apps ระหว่างเล่น
- เบื้องหลังสามารถทำงานต่อขณะล็อกหน้าจอได้เมื่อ Android อนุญาต Foreground Service และแอปไม่ถูก force-stop; **ไม่รับประกันทุกยี่ห้อ/ทุกเวอร์ชัน**
- BLE MIDI GATT แบบเข้ารหัสของ ESP32 อาจต้องจับคู่ (bond) ผ่านการยืนยันของ Android; ทดสอบอุปกรณ์จริงและกรณีตัดต่อการเชื่อมต่อ
- APK ยังต้อง Build ผ่าน GitHub Actions หรือ Android Studio; ที่นี่ไม่มี Android SDK สำหรับคอมไพล์ตรวจสอบ
- ชื่อ package เดิม `com.gohjaeng.sampler` คงไว้เพื่อทดสอบ; versionCode 2 และ versionName 0.2.0 เพื่ออัปเดตจาก starter ที่ลงเครื่อง (ต้องใช้ลายเซ็นเดียวกัน); debug builds คนละเครื่องมีโอกาสลายเซ็นไม่ตรง ต้องถอนตัวเก่าก่อน

## ทดสอบ
1. ติดตั้งแอป, ยอมรับ Bluetooth Nearby devices/Notification, เลือก sample สั้นๆ (WAV/MP3/M4A)
2. หน้า SAMPLE ลองกด Pad แล้วหน้า SEQUENCE ใส่ step กด PLAY; เช็กว่ามีเสียง
3. กด Home และดับหน้าจอ; เสียงต้องเดินต่อและ notification แสดง PLAY; หากหยุดโดยไม่มีแจ้งเตือน ให้ตรวจ Battery optimization / กฎ Android สำหรับ Foreground Service
4. เข้า MIDI MAP แล้วเชื่อมต่อ Goh-Jaeng; P1/P2, Note 8 และ BPM CC0 ทดลองขณะจอเปิดและดับ
5. ส่ง Error จาก GitHub Actions logs หรือ Logcat หาก Build/เสียงไม่ผ่าน
