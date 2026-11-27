# Goh-Jaeng Sampler v11 — MIDI + Screen-Off Recovery (ทดลอง)

ยึด v10 Audio Frame Clock เดิม ไม่แก้จังหวะและหน้าตา UI

แก้:
1. คำสั่ง BLE MIDI ในโหมดปกติถูกประมวลผลที่ Native Service เสมอ ไม่รอ WebView/UI
2. แยกการรับ BLE packet ลง MIDI Worker เพื่อไม่บล็อก Bluetooth callback
3. MIDI LEARN ยังส่งให้หน้าเว็บเพื่อบันทึก mapping (กด LEARN แล้วกดปุ่ม)
4. MIDI CC 0 อัปเดต Native BPM ทันที และ MIDI CC ที่แมปเองส่งคำสั่งได้
5. บันทึก Snapshot จังหวะและสถานะ Play สำหรับกู้คืนเมื่อ Android สร้าง Service ใหม่
6. คง Foreground Media Playback, Partial WAKE_LOCK, BLE auto reconnect ของ v10
7. แก้ import IOException ของ FrameAudioEngine

อัปเดตบน GitHub (รักษา path):
- app/src/main/java/com/gohjaeng/sampler/AudioService.java
- app/src/main/java/com/gohjaeng/sampler/MainActivity.java
- app/src/main/java/com/gohjaeng/sampler/FrameAudioEngine.java
- app/src/main/assets/native.js

ข้อจำกัด: Android อาจบังคับหยุด Service เมื่อประหยัดแบตเตอรี่หรือ Force Stop; ไม่สามารถรับประกันว่าจะเล่นต่อบนทุกรุ่น
บน Samsung: App info > Battery > Unrestricted; Settings > Battery > Background usage limits > Never auto sleeping apps > เพิ่ม Goh-Jaeng Sampler (เมนูอาจต่างกัน)
ถ้าไฟล์เสียงยัง Decode ไม่สำเร็จหรือบางรุ่น Bluetooth GATT ถูกตัดหลังดับจอ อาจต้องปรับเพิ่มเติม
ยังไม่ได้คอมไพล์หรือทดลองบน Android จริง โปรดเก็บ APK v10 ไว้เทียบ
