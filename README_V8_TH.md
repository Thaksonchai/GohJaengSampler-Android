# Goh-Jaeng Sampler Android — Direct Audio v8 (ทดลองลดความหน่วง)

เริ่มจาก v7 ที่ใช้ได้แล้ว ไม่เปลี่ยน UI และ MIDI MAP

แก้ 2 ไฟล์เท่านั้น:
- app/src/main/java/com/gohjaeng/sampler/MainActivity.java
- app/src/main/java/com/gohjaeng/sampler/AudioService.java

สิ่งที่เปลี่ยน:
1. MainActivity bind เข้ากับ AudioService ที่กำลังทำงาน และส่ง Pad / Play / Stop / Restart / Tempo โดยตรงเมื่อเชื่อมสำเร็จ ไม่ต้อง startForegroundService() ทุกครั้ง; ถ้ายังไม่เชื่อมใช้วิธีเดิม
2. เพิ่มความถี่ตัวตรวจจับจังหวะจาก 5 ms เป็น 2 ms (แลกกับการใช้ CPU เพิ่ม)

ข้อจำกัดสำคัญ:
- ยังคงใช้ SoundPool สำหรับเล่นเสียง และ ScheduledExecutorService สำหรับ Sequencer; จึงไม่รับประกันความหน่วงระดับเล่นสด
- การหน่วงจากหูฟัง/ลำโพง Bluetooth หรือความเงียบช่วงต้นไฟล์ WAV ไม่ได้แก้ด้วยแพตช์นี้
- ทดสอบ Build ผ่าน GitHub Actions และบน Android จริงก่อนใช้บนเวที
- ถ้าเสียงกระตุกหรือกินแบตมากขึ้น ให้กลับไป v7; ขั้นต่อไปคือ Oboe/AAudio แบบ low latency

แนะนำทดสอบ 3 กรณี: กด Pad จากจอผ่านลำโพงเครื่อง, MIDI ผ่านลำโพงเครื่อง, และเล่น Sequence ต่อเนื่องขณะดับจอ
