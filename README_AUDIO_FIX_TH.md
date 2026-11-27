# Goh-Jaeng Sampler Android — Sound Fix v4

- ปรับการแสดงสถานะเมื่อ SoundPool โหลดเสียงสำเร็จ/ล้มเหลว
- เมื่อ Native ยังโหลดเสียงไม่เสร็จ ใช้ Web Audio สำหรับพรีวิว/กด Pad ขณะเปิดหน้าจอชั่วคราว (ไม่รับประกันเสียงตอนปิดจอ)
- เมื่อ Native พร้อมแล้วจะกลับไปใช้ SoundPool อัตโนมัติ
- คงหน้า PERFORM/SAMPLE/SEQUENCE และ MIDI MAP เดิม
- Manifest เพิ่ม WAKE_LOCK และเอา XML declaration ออกเพื่อเลี่ยงข้อผิดพลาด whitespace ด้านหน้า

## ใช้งาน
1. นำไฟล์ในโปรเจกต์นี้ไปแทนใน Repository (โดยเฉพาะ MainActivity.java, AudioService.java, native.js, AndroidManifest.xml)
2. Build APK ใหม่ผ่าน Actions
3. ในหน้า SAMPLE ให้เลือกไฟล์ WAV หรือ MP3 สั้น ๆ ก่อน เช่น kick.wav แล้วลองกด Pad
4. สังเกตข้อความด้านล่าง: Native sample X พร้อมแล้ว / เสียงยังไม่พร้อม
5. สร้าง PAT ที่มี Step ที่ใช้เสียงนั้น แล้วกด PLAY; แพตเทิร์นว่างจะไม่มีเสียงแม้กด PLAY

## ข้อจำกัด
ยังไม่ได้ทดสอบคอมไพล์ Android หรือทดสอบบนเครื่องจริง. SoundPool เหมาะกับคลิปสั้น ไม่เหมาะกับไฟล์เพลงยาวหรือ loop ขนาดใหญ่; ต้องเปลี่ยนเป็น engine อื่นสำหรับการเล่น MD ยาวเบื้องหลัง. โค้ดใหม่รองรับ fallback เฉพาะในจอ; เมื่อดับหน้าจอจะเล่นได้เฉพาะไฟล์ที่ Native โหลดสำเร็จ.
