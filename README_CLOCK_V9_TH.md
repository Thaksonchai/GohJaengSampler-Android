# Goh-Jaeng Sampler v9 — SEQUENCE Clock Fix (ทดลอง)

ยึดจาก v8 ที่ MIDI / UI / Background Service ทำงานอยู่แล้ว และเปลี่ยนเฉพาะตัวกำหนดเวลา SEQUENCE ใน `AudioService.java`.

## สิ่งที่เปลี่ยน
- ใช้ Clock Thread ความสำคัญสูงที่อ่าน `System.nanoTime()` แทน `scheduleAtFixedRate()` ทุก 2 ms
- กำหนดเวลาเสียง Double Step จาก Timestamp ในคิวเดียวกันกับ Step ปกติ
- ถ้าระบบถูกพักนาน จะข้าม Step ที่เลยเวลาจริง แทนเล่นเสียงเก่ารัวชดเชย
- กด PLAY / STOP / RESTART จะล้างคิวเสียง Double ที่ยังไม่ได้เริ่ม
- คง MIDI, หน้า PERFORM / SAMPLE / SEQUENCE, MIDI MAP และ Service ขณะดับจอ

## การติดตั้ง
1. สำรอง APK v8 ที่ใช้งานอยู่
2. บน GitHub แทนไฟล์ `app/src/main/java/com/gohjaeng/sampler/AudioService.java` ด้วยไฟล์ v9
3. หากต้องการอัปเดต versionCode ด้วย ให้เปลี่ยน `app/build.gradle` ตาม ZIP ด้วย
4. Commit แล้วรอ Actions ผ่าน จากนั้นดาวน์โหลด APK ล่าสุด

## ทดสอบ
- ใช้ลำโพงเครื่องหรือ USB/AUX ก่อน ไม่ใช้ Bluetooth Audio เพื่อแยกความหน่วงเสียง
- ตั้ง KICK เป็น Step 1/5/9/13 ที่ 120 BPM แล้วฟัง 2 นาที รวมถึงขณะดับจอ
- เพิ่ม SNARE, HIHAT, DOUBLE และทดสอบการเปลี่ยน PAT เมื่อจบ BAR
- เทียบกับ v8; หากมีเสียงสะดุดเพิ่ม กลับใช้ v8 และส่ง Logcat มา

## ข้อจำกัด
ยังใช้ SoundPool ซึ่งไม่ได้รับประกันการเล่นตรง Sample Frame; หากต้องการจังหวะระดับ Drum Machine จริงควรย้าย Sequencer ไปเป็น PCM Mixer ใน callback ของ Oboe/AAudio และเตรียม PCM ล่วงหน้า การแก้นี้ยังไม่ได้ทดสอบบนโทรศัพท์จริงหรือ Build ผ่าน Android SDK ในสภาพแวดล้อมนี้
