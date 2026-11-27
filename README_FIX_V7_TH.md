# Goh-Jaeng Sampler Android — MIDI + Latency Fix v7

แก้ไขจากเวอร์ชัน v6 โดยคง UI HTML/CSS เดิมทั้งหมด

## จุดที่แก้
- JavaScript ส่งข้อมูล Step เฉพาะ Pattern ที่กำลังเล่น และ Pattern ที่เข้าคิว แทน 120 Pattern ทุกครั้ง
- ลดการคำนวณและส่งข้อมูลซ้ำในรอบการอัปเดต UI เดียวกัน
- รอผล GATT CCCD subscription ก่อนแสดงว่า BLE MIDI พร้อมรับข้อมูล
- แสดง MIDI RX / CH / NOTE / CC เพื่อทดสอบว่าอุปกรณ์ส่งข้อมูลเข้าจริง
- ขอ high connection priority เพื่อปรับปรุงการตอบสนอง Bluetooth (ขึ้นกับมือถือและอุปกรณ์)
- แก้ขอบเขต CC32 เลือก BANK 1–10

## วิธีอัปเดต GitHub
แทนไฟล์ 3 รายการ:
- app/src/main/assets/native.js
- app/src/main/java/com/gohjaeng/sampler/AudioService.java
- app/build.gradle (อัปเดตเวอร์ชัน เป็นตัวเลือก)
Commit แล้วให้ Actions Build APK ใหม่

## วิธีวิเคราะห์ MIDI
เข้า ☰ > MIDI MAP แล้วกดเชื่อมต่อ Goh-Jaeng BLE MIDI
รอขึ้น BLE MIDI พร้อมรับคำสั่ง แล้วกด P1 ดูข้อความ MIDI RX
ถ้าไม่มี MIDI RX ให้ตรวจการจับคู่/CCCD/permissions; ถ้ามี MIDI RX แต่ไม่เลือก PAT ให้ตรวจช่อง MIDI / MIDI LEARN

## การเล่นเสียง
ยังใช้ SoundPool + ScheduledExecutorService ตามต้นฉบับ v6; การลดภาระหน้าเว็บช่วยลดหน่วงจาก JS แต่ไม่ใช่ audio clock แบบ sample-accurate และยังต้องทดสอบบน Android จริง
ไฟล์ WAV ที่มีความยาวมาก, เครื่องประหยัดพลังงาน, Bluetooth stack และ Audio HAL มีผลต่อ latency
