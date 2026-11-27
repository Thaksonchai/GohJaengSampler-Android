# Goh-Jaeng Sampler v10 — Audio Frame Clock (ทดลอง)

เปลี่ยนจาก SoundPool + Java Clock เป็น AudioTrack แบบ PCM 16-bit stereo โดยเริ่มเสียงตาม frame index ในตัว mixer เดียวกัน

- FrameAudioEngine.java: PCM decoder (MediaCodec), AudioTrack mixer, 24 voices, Step/Double Step scheduling บน output frame count
- AudioService.java: คง Bluetooth MIDI, Foreground Service, WAKE_LOCK, UI bridge; เปลี่ยนตัวเล่นเสียงมาใช้ FrameAudioEngine
- จำกัดการ decode sample แต่ละช่องที่ 12 วินาที เพื่อจำกัดการใช้ RAM; **ไม่เหมาะกับ MD/ไฟล์เสียงยาว**
- ไฟล์ WAV/MP3/M4A ที่ Android MediaCodec รองรับสามารถใช้ได้; ยังไม่รับประกันทุกฟอร์แมต
- ไม่ใช่ Oboe/AAudio native callback, ยังมี AudioTrack buffer latency และอาจ underrun บนอุปกรณ์ที่ช้า
- ไม่ได้คอมไพล์หรือทดสอบบนอุปกรณ์จริง; เก็บ APK v9 ไว้ย้อนกลับ
- ห้ามอัปโหลดไฟล์ Java class ใหม่โดยเปลี่ยนนามสกุลชื่อ ไม่งั้น compile ไม่ผ่าน

## อัปเดต GitHub
1. แทนที่ app/src/main/java/com/gohjaeng/sampler/AudioService.java
2. เพิ่ม app/src/main/java/com/gohjaeng/sampler/FrameAudioEngine.java
3. Commit และ Build APK; ถ้า Build ไม่ผ่านดู Error แรก

## ทดสอบ
เลือก KICK WAV สั้น เล่น SEQUENCE 120 BPM 2 นาที เปรียบเทียบ v9; เพิ่มหลายเสียง, MIDI และล็อกหน้าจอ. ฟังจากลำโพงหรือ USB audio แบบสาย (หลีกเลี่ยง Bluetooth audio).
