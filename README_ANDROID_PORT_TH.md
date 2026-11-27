# GJ-Sampler Android — รุ่นทดสอบ 1.2
ต้นฉบับ Android MIDI AutoReconnect v12 + หน้าเว็บและข้อมูลจาก iOS MIDI Latest Wins Protected Controls

## Build
- เปิดโฟลเดอร์นี้ (ที่มี settings.gradle) ใน Android Studio
- ใช้ JDK 17, Android SDK 35, Gradle 8.10.2 ตาม workflow ที่แนบ
- Build APK(s) หรืออัปโหลดไฟล์ทั้งหมดรวม .github/workflows/build-apk.yml ไป GitHub แล้วเลือก Actions > Build Goh-Jaeng Android MIDI APK > Run workflow
- APK อยู่ app/build/outputs/apk/debug/app-debug.apk
- applicationId เดิม com.gohjaeng.sampler; หากลงทับต้องใช้ลายเซ็นเดิม ไม่ควรถอนแอปก่อนสำรองข้อมูล

## ฟังก์ชันที่ย้ายมา
99 SAMPLE / 12 PAD ต่อหน้า, Waveform START/END และ RELEASE อิสระ, MIDI Map ล่าสุดชนะ (ยกเว้นปุ่มควบคุมที่ป้องกัน), SAMPLE MIDI ใช้ native AudioTrack ไม่ต้องผ่าน WebView และเล่นทุกหน้า, SEQUENCE 50 BAR, step volume, EXPORT/IMPORT รูปแบบ .gjsampler version 5 เดียวกับ iOS (บันทึกผ่านตัวเลือกไฟล์ของ Android), BLE MIDI และ foreground service จาก Android เดิม

## สถานะ/ข้อจำกัด
- ยังไม่ได้ compile ด้วย Android SDK หรือทดสอบ APK บนเครื่องจริง; ตรวจ syntax JavaScript และ roundtrip state ด้วย Node แล้ว
- FX ใช้ WebAudio เมื่อแอปเปิดอยู่ ยังไม่ยืนยัน FX ตอนดับจอ; Native SAMPLE/SEQUENCE ใช้ foreground service
- BLE auto-connect ใช้กลไก Android เดิมแบบหนึ่งอุปกรณ์ (เลือกอุปกรณ์ MIDI ที่พบก่อน); ไม่ใช่หน้าจอ CoreMIDI ของ iOS
- Native SAMPLE จำกัดไฟล์ความยาว 60 วินาทีและหน่วยความจำ PCM รวมตาม heap เครื่อง; ไฟล์ยาว/จำนวนมากอาจโหลดไม่สำเร็จ
- เมโทรนอมและโหมดเปลี่ยนจังหวะย้ายตรรกะพื้นฐาน แต่ยังไม่ยืนยันความเหมือน iOS ทุกกรณี
- เปิด BLE MIDI จะคง AudioTrack และ wake lock เพื่อลดความหน่วง แลกกับการใช้แบตเตอรี่เพิ่ม; ไม่รับประกัน latency เป็นศูนย์
- ทดสอบ EXPORT/IMPORT ข้ามระบบกับไฟล์จริงก่อนใช้งานแสดงสด
