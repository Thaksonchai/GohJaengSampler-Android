# Goh-Jaeng Sampler Android - Sequence diagnostics v5

ปัญหาที่แก้: กด Pad มีเสียง แต่ PLAY จังหวะเงียบ / เลือก Pattern แล้วช่องสีส้มค้าง

- เมื่อแตะ Step ใน SEQUENCE จะส่งตารางจังหวะไป Native Service ทันที (เดิมทำเฉพาะ renderAll)
- ก่อน PLAY ส่ง Pattern ปัจจุบันไป Native ก่อนส่งคำสั่งเล่น
- แสดงจำนวน Step และแจ้งว่าช่องเสียงที่ต้องใช้ยังไม่มีไฟล์ หรือ Native ยังโหลดไม่ครบ
- หาก Pattern ไม่มี Step จะแจ้งข้อผิดพลาดแทนการเงียบ
- ไม่เปลี่ยนรูปลักษณ์ปุ่มและเมนูเดิม

วิธีใช้: สร้าง APK ใหม่จาก ZIP นี้ (หรืออัปเดตแค่ 2 ไฟล์ native.js และ AudioService.java)

ทดสอบ: เปิด SAMPLE -> แตะ Pad ที่มีเสียง -> เปิด SEQUENCE -> แตะ Step ของ Track ที่มีเสียงให้สว่าง -> กด PLAY -> เลือก Pattern ใหม่แล้วตรวจการเปลี่ยนที่ปลาย BAR -> กด Home/ดับหน้าจอ

ข้อจำกัด: ไม่ได้คอมไพล์ด้วย Android SDK หรือทดสอบกับเครื่องจริง, ไม่รับประกันการทำงานเบื้องหลังหรือ MIDI จนกว่าจะทดสอบ Android และ BLE จริง

ไฟล์แก้ไข:
- app/src/main/assets/native.js
- app/src/main/java/com/gohjaeng/sampler/AudioService.java
