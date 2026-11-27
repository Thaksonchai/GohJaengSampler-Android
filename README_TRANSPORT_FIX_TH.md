# Goh-Jaeng Sampler Android — TransportFix v6

## ทำไมกด PLAY แล้วเงียบ
- เดิมฝั่งเว็บส่ง state ทั้งโปรเจกต์ (120 patterns × 36 tracks × 40 steps × 2 ชุด) ~720 KB ผ่าน Android JavascriptInterface ทุกครั้งที่อัปเดตหน้าจอ
- การส่งข้อมูลก้อนใหญ่มาก ๆ ผ่าน Service Intent บน Android อาจชนขีดจำกัด Binder/เกิดอาการช้า และ Native อาจไม่เคยได้รับ Step ล่าสุด
- รุ่น v6 เปลี่ยนเป็นส่งเฉพาะ Step ที่เปิดอยู่แบบข้อมูลย่อ พร้อมข้อมูลทุก Pattern เพื่อให้เปลี่ยน PAT ตอนดับจอได้
- Native AudioService อ่าน `patterns` แบบใหม่และล้าง Step เก่าก่อนอัปเดต
- หน้าตา HTML/CSS/หน้า PERFORM และ MIDI MAP ไม่ถูกเปลี่ยน

## อัปเดต GitHub โดยไม่ลบโปรเจกต์
แทนที่ไฟล์ทั้งสองนี้ด้วยไฟล์จาก ZIP:
1. app/src/main/assets/native.js
2. app/src/main/java/com/gohjaeng/sampler/AudioService.java
Commit changes แล้ว Actions จะ Build APK ใหม่ หากยังเงียบให้ดูข้อความด้านล่างหน้า SEQUENCE และทดสอบ SAMPLE (KICK) ก่อน

## ขอบเขตการตรวจ
ตรวจ JavaScript syntax และไฟล์ ZIP ในเครื่อง แต่ไม่ได้ build ด้วย Android SDK หรือทดลองบน Android จริง
