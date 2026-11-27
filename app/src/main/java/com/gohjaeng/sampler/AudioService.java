package com.gohjaeng.sampler;

import android.app.*;
import android.bluetooth.*;
import android.bluetooth.le.*;
import android.content.*;
import android.media.*;
import android.os.*;
import android.util.Base64;
import org.json.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;


/** Owns MIDI and sequencer transport independently of WebView lifecycle. */
public final class AudioService extends Service {
 public static final String STATE="com.gohjaeng.sampler.STATE";
 private static final String CHANNEL="gj_audio", SERVICE="03b80e5a-ede8-4b33-a751-6ce34ec4c700", IO="7772e5db-3868-4112-a1a9-f2669d106bf3";
 private final Object lock=new Object(); private FrameAudioEngine engine;
 private final boolean[] soundReady=new boolean[99];
 private final File[] files=new File[99]; private final Map<Integer,FileOutputStream> transfers=new HashMap<>();
 private int step=0, active=0, queued=-1, bank=0, bpm=120; private boolean playing=false, uiVisible=false, bleReady=false, foregroundStarted=false;
 private volatile boolean midiLearning=false;
 private volatile boolean bleConnecting=false;
 private final ExecutorService midiWorker=Executors.newSingleThreadExecutor(r->{Thread t=new Thread(r,"GJ-MIDI-Input");t.setPriority(Thread.MAX_PRIORITY);return t;});
 private static final String PREFS="gj_native_recovery";
 private JSONObject snapshot=new JSONObject(); private volatile JSONObject fastMap=new JSONObject();
 private final float[] trimStart=new float[99], trimEnd=new float[99], releaseAmount=new float[99]; private int[][] steps=new int[99][200], doubles=new int[99][200]; private int bars=4;
 private final float[] gains=new float[99], pitches=new float[99], pans=new float[99]; private float master=1f;
 private BluetoothAdapter adapter; private BluetoothLeScanner scanner; private BluetoothGatt gatt; private String deviceName="Goh-Jaeng";
 private PowerManager.WakeLock wakeLock; private AudioManager audioManager;
 private final UUID midiService=UUID.fromString(SERVICE), midiIO=UUID.fromString(IO);
 private final Handler main=new Handler(Looper.getMainLooper());
 @Override public void onCreate(){super.onCreate();
  Arrays.fill(gains,1);Arrays.fill(pitches,1);Arrays.fill(trimEnd,1);
  int rate=48000;
  AudioManager am=(AudioManager)getSystemService(AUDIO_SERVICE);
  try{String prop=am.getProperty(AudioManager.PROPERTY_OUTPUT_SAMPLE_RATE);if(prop!=null)rate=Integer.parseInt(prop);}catch(Exception ignored){}
  engine=new FrameAudioEngine(rate,new FrameAudioEngine.Listener(){
   @Override public void loaded(int t,boolean ok,String detail){soundReady[t]=ok;notifyState(ok?"sampleReady":"sampleError",String.valueOf(t));if(!ok)notifyState("error","Sample "+(t+1)+": "+detail);}
   @Override public void patternChanged(int index){main.post(()->{synchronized(lock){active=index;bank=index/12;queued=-1;}persistNativeSelection();status();});}
   @Override public void error(String detail){notifyState("error",detail);}
  });
  for(int i=0;i<99;i++){files[i]=new File(getFilesDir(),"sample_"+i+".audio");if(files[i].exists())loadSample(i);}
  audioManager=(AudioManager)getSystemService(AUDIO_SERVICE);
  NotificationChannel c=new NotificationChannel(CHANNEL,"Goh-Jaeng Background Audio",NotificationManager.IMPORTANCE_LOW);getSystemService(NotificationManager.class).createNotificationChannel(c);
  wakeLock=((PowerManager)getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"GohJaeng:SamplerAudio");wakeLock.setReferenceCounted(false);
  restorePlaybackState();try{fastMap=new JSONObject(getSharedPreferences(PREFS,MODE_PRIVATE).getString("fastMap","{}"));fastMap.put("learning",false);}catch(Exception ignored){}
  main.postDelayed(new Runnable(){public void run(){if(isDestroyed)return;if(uiVisible&&playing)status();main.postDelayed(this,100);}},100);
 }
 private void notifyState(String key,String value){Intent i=new Intent(STATE);i.setPackage(getPackageName());i.putExtra(key,value);sendBroadcast(i);}
 private void status(){engine.setPrimed(bleReady);if(wakeLock!=null){if((playing||bleReady)&&!wakeLock.isHeld())wakeLock.acquire();else if(!playing&&!bleReady&&wakeLock.isHeld())wakeLock.release();}Intent i=new Intent(STATE);i.setPackage(getPackageName());i.putExtra("playing",playing);i.putExtra("bank",bank);i.putExtra("active",active);i.putExtra("bpm",bpm);i.putExtra("ble",bleReady);i.putExtra("queued",queued);i.putExtra("step",engine.playStep);sendBroadcast(i);}
 @Override public int onStartCommand(Intent i,int flags,int id){
  if(!foregroundStarted){if(Build.VERSION.SDK_INT>=29)startForeground(11,notification(),android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
  else startForeground(11,notification());foregroundStarted=true;}
  if(i!=null)try{String cmd=i.getStringExtra("cmd");if(cmd!=null)switch(cmd){
   case "state": receiveState(i.getStringExtra("json"));break;
   case "fastMap":fastMap=new JSONObject(i.getStringExtra("json"));midiLearning=fastMap.optBoolean("learning");getSharedPreferences(PREFS,MODE_PRIVATE).edit().putString("fastMap",fastMap.toString()).apply();break;
   case "metronome":updateMetro(new JSONObject(i.getStringExtra("json")));break;
   case "padChangeMode":engine.setChangeMode(i.getStringExtra("mode"));break;
   case "selectPattern":selectNative(i.getIntExtra("index",0));break;
   case "cancelQueuedPattern":queued=-1;engine.queuePattern(null);break;
   case "sampleRelease":int ti=i.getIntExtra("track",-1);if(ti>=0&&ti<99){trimStart[ti]=i.getFloatExtra("start",0);trimEnd[ti]=i.getFloatExtra("end",1);releaseAmount[ti]=i.getFloatExtra("release",0);engine.updateTrim(trimStart,trimEnd,releaseAmount);}break;
   case "factoryResetAudio":for(int t=0;t<99;t++){engine.clear(t);soundReady[t]=false;files[t].delete();}break;
   case "query":status();break;
   case "play": start();break; case "stop":stop();break;
   case "toggle":if(playing)stop();else start();break;
   case "restart":engine.restart();status();break;
   case "pad":hit(i.getIntExtra("track",0));break;
   case "visible":uiVisible=i.getBooleanExtra("visible",false);break;
   case "learn":midiLearning=i.getBooleanExtra("enabled",false);break;
   case "scan":startBle();break;case "autoMidi":autoConnectMidi();break;case "disconnect":getSharedPreferences(PREFS,MODE_PRIVATE).edit().putBoolean("autoMidi",false).apply();disconnectBle();break;
   case "sample":acceptChunk(i.getIntExtra("track",-1),i.getStringExtra("part"),i.getBooleanExtra("done",false),i.getBooleanExtra("first",false));break;
   case "tempo":synchronized(lock){bpm=Math.max(50,Math.min(200,i.getIntExtra("bpm",120)));if(i.getBooleanExtra("atBar",false)&&playing)engine.setTempoDeferred(bpm);else engine.setTempo(bpm);}status();break;
   case "exit":stop();disconnectBle();stopForeground(STOP_FOREGROUND_REMOVE);foregroundStarted=false;stopSelf();break;
  }}catch(Exception e){notifyState("error",String.valueOf(e.getMessage()));}
  if(i==null && playing){engine.play();updateNotification();}
  if(i==null)autoConnectMidi();
  return START_STICKY;
 }
 private Notification notification(){
  PendingIntent open=PendingIntent.getActivity(this,1,new Intent(this,MainActivity.class),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
  Intent stop=new Intent(this,AudioService.class).putExtra("cmd","stop");
  PendingIntent stopPi=PendingIntent.getService(this,2,stop,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
  return new Notification.Builder(this,CHANNEL).setSmallIcon(android.R.drawable.ic_media_play).setContentTitle("Goh-Jaeng Sampler")
   .setContentText((playing?"PLAY":"STOP")+" · "+bpm+" BPM · MIDI "+(bleReady?"connected":"waiting"))
   .setOngoing(playing||bleReady).setContentIntent(open)
   .addAction(new Notification.Action.Builder(android.R.drawable.ic_media_pause,"STOP",stopPi).build()).build();
 }
 private void updateNotification(){main.post(()->{try{getSystemService(NotificationManager.class).notify(11,notification());}catch(Exception ignored){}});}
 private void receiveState(String s){if(s==null)return;try{
  JSONObject j=new JSONObject(s);synchronized(lock){snapshot=j;bank=j.optInt("bank",0);active=j.optInt("active",0);bpm=Math.max(50,Math.min(200,j.optInt("bpm",120)));master=(float)j.optDouble("master",100)/100;
   JSONArray tracks=j.optJSONArray("tracks");for(int t=0;t<99;t++){JSONObject tr=tracks==null?null:tracks.optJSONObject(t);if(tr!=null){gains[t]=(float)tr.optDouble("vol",100)/100f;pitches[t]=(float)Math.pow(2,tr.optDouble("pitch",0)/12.);pans[t]=(float)tr.optDouble("pan",0)/100f;trimStart[t]=(float)tr.optDouble("sampleStart",0)/100f;trimEnd[t]=(float)tr.optDouble("release",100)/100f;releaseAmount[t]=(float)tr.optDouble("releaseAmount",0)/100f;}}
   queued=j.optInt("_queued",-1);applyPattern();
   engine.updateMix(gains,pitches,pans,master);engine.updateTrim(trimStart,trimEnd,releaseAmount);engine.setOutputPan((float)j.optDouble("allPadOutputPan",0)/100f);engine.setChangeMode(j.optString("padChangeMode","nextLoop"));if(j.optBoolean("tempoAtBar")&&playing)engine.setTempoDeferred(bpm);else engine.setTempo(bpm);
   engine.queuePattern(queued>=0 && queued!=active ? readPattern(queued) : null);
  }
  getSharedPreferences(PREFS,MODE_PRIVATE).edit().putString("state",s).apply();
 }catch(Exception e){notifyState("error","Bad sampler state: "+e.getMessage());}}
 // Read sparse patterns delivered by native.js. Empty rows are explicitly zeroed.
 private FrameAudioEngine.Pattern readPattern(int index){
  byte[][] hit=new byte[99][200],dbl=new byte[99][200],vol=new byte[99][200];for(byte[] row:vol)Arrays.fill(row,(byte)100);int size=4;boolean ret=false;
  try{
   JSONObject patterns=snapshot.optJSONObject("patterns");
   JSONObject p=patterns==null?null:patterns.optJSONObject(String.valueOf(index));
   if(p!=null){ret=p.optBoolean("returnAfterPlay");size=Math.max(1,Math.min(50,p.optInt("bars",4)));
    JSONArray rows=p.optJSONArray("rows");if(rows!=null)for(int r=0;r<rows.length();r++){
     JSONObject row=rows.optJSONObject(r);if(row==null)continue;
     int track=row.optInt("t",-1);if(track<0||track>=99)continue;
     JSONArray hits=row.optJSONArray("h"),ds=row.optJSONArray("d");
     if(hits!=null)for(int k=0;k<hits.length();k++){int pos=hits.optInt(k,-1);if(pos>=0&&pos<200){hit[track][pos]=1;JSONArray vs=row.optJSONArray("v");if(vs!=null)vol[track][pos]=(byte)Math.max(0,Math.min(100,vs.optInt(k,100)));}}
     if(ds!=null)for(int k=0;k<ds.length();k++){int pos=ds.optInt(k,-1);if(pos>=0&&pos<200)dbl[track][pos]=1;}
    }
   }
  }catch(Exception e){notifyState("error","Pattern decode: "+e.getMessage());}
  return new FrameAudioEngine.Pattern(index,size,hit,dbl,vol,ret);
 }
 private void applyPattern(){
  FrameAudioEngine.Pattern p=readPattern(active);bars=p.bars;
  for(int t=0;t<99;t++)for(int k=0;k<200;k++){steps[t][k]=p.hits[t][k];doubles[t][k]=p.doubles[t][k];}
  engine.setPattern(p);
 }
 private void start(){synchronized(lock){if(playing)return;
  int enabled=0,missing=0;
  for(int t=0;t<99;t++)for(int k=0;k<bars*4;k++)if(steps[t][k]!=0){enabled++;if(!soundReady[t])missing++;}
  if(enabled==0)notifyState("error","Pattern นี้ไม่มี Step");
  else if(missing>0)notifyState("error","Pattern มี Step แต่ Sample ยังไม่พร้อม");
  playing=true;if(!wakeLock.isHeld())wakeLock.acquire();engine.play();
  getSharedPreferences(PREFS,MODE_PRIVATE).edit().putBoolean("playing",true).apply();}
  audioManager.requestAudioFocus(null,AudioManager.STREAM_MUSIC,AudioManager.AUDIOFOCUS_GAIN);status();updateNotification();
 }
 private void stop(){synchronized(lock){playing=false;queued=-1;engine.stop();if(wakeLock.isHeld()&&!bleReady)wakeLock.release();}
  getSharedPreferences(PREFS,MODE_PRIVATE).edit().putBoolean("playing",false).apply();status();updateNotification();}
 private void hit(int t){engine.hit(t);}
 private void hitLocked(int t){engine.hit(t);}
 private void acceptChunk(int t,String part,boolean done,boolean first) throws Exception{if(t<0||t>=99||part==null)return;
  if(first&&done&&part.isEmpty()){synchronized(lock){FileOutputStream prev=transfers.remove(t);if(prev!=null)prev.close();files[t].delete();soundReady[t]=false;engine.clear(t);}return;}
  synchronized(lock){if(first){FileOutputStream old=transfers.remove(t);if(old!=null)old.close();transfers.put(t,new FileOutputStream(files[t],false));}
   FileOutputStream out=transfers.get(t);if(out==null)return;out.write(Base64.decode(part,Base64.DEFAULT));if(done){out.close();transfers.remove(t);loadSample(t);}}
 }
 private void loadSample(int n){soundReady[n]=false;engine.load(n,files[n]);}
 // BLE-MIDI: Goh-Jaeng advertises standard service UUID in scan response.
 private void startBle(){try{if(bleReady||bleConnecting||scanner!=null)return;adapter=((BluetoothManager)getSystemService(BLUETOOTH_SERVICE)).getAdapter();if(adapter==null||!adapter.isEnabled()){notifyState("error","กรุณาเปิด Bluetooth");return;}scanner=adapter.getBluetoothLeScanner();if(scanner==null)return;
  ScanFilter filter=new ScanFilter.Builder().setServiceUuid(new ParcelUuid(midiService)).build();
  ScanSettings settings=new ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build();
  scanner.startScan(Collections.singletonList(filter),settings,scanCallback);notifyState("midi","กำลังค้นหา Goh-Jaeng BLE MIDI…");
 }catch(SecurityException e){notifyState("error","ต้องอนุญาต Bluetooth Nearby devices ก่อน");}catch(Exception e){notifyState("error",e.getMessage());}}
 private final ScanCallback scanCallback=new ScanCallback(){@Override public void onScanResult(int type,ScanResult r){try{BluetoothDevice d=r.getDevice();String name=d.getName();if(name==null&&r.getScanRecord()!=null)name=r.getScanRecord().getDeviceName();if(name==null)name="Bluetooth MIDI";
    if(scanner!=null)scanner.stopScan(this);scanner=null; bleConnecting=true; if(gatt!=null){try{gatt.close();}catch(Exception ignored){}gatt=null;}gatt=d.connectGatt(AudioService.this,false,gattCallback,BluetoothDevice.TRANSPORT_LE);
    notifyState("midi","กำลังเชื่อมต่อ "+name);
   }catch(Exception e){notifyState("error",e.getMessage());}}
  @Override public void onScanFailed(int code){notifyState("error","BLE scan error "+code);}};
 private final BluetoothGattCallback gattCallback=new BluetoothGattCallback(){
  @Override public void onConnectionStateChange(BluetoothGatt g,int result,int newState){if(newState==BluetoothProfile.STATE_CONNECTED && result==BluetoothGatt.GATT_SUCCESS){try{g.requestConnectionPriority(BluetoothGatt.CONNECTION_PRIORITY_HIGH);g.discoverServices();}catch(Exception e){bleConnecting=false;notifyState("error","MIDI discover: "+e.getMessage());}}else{bleReady=false;bleConnecting=false;if(gatt==g)gatt=null;try{g.close();}catch(Exception ignored){}status();notifyState("midi","Bluetooth MIDI หลุดการเชื่อมต่อ");main.postDelayed(()->{if(!isDestroyed)autoConnectMidi();},2000);}}
  @Override public void onServicesDiscovered(BluetoothGatt g,int result){
   if(result!=BluetoothGatt.GATT_SUCCESS){notifyState("error","MIDI discover failed: "+result);return;}
   BluetoothGattService service=g.getService(midiService);
   BluetoothGattCharacteristic c=service==null?null:service.getCharacteristic(midiIO);
   if(c==null){notifyState("error","ไม่พบ BLE MIDI characteristic");return;}
   try{
    if(!g.setCharacteristicNotification(c,true)){notifyState("error","เปิด BLE MIDI notify ไม่สำเร็จ");return;}
    BluetoothGattDescriptor desc=c.getDescriptor(UUID.fromString("00002902-0000-1000-8000-00805f9b34fb"));
    if(desc==null){notifyState("error","ไม่พบ BLE MIDI CCCD");return;}
    int resultCode;
    if(Build.VERSION.SDK_INT>=33)resultCode=g.writeDescriptor(desc,BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE);
    else{desc.setValue(BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE);resultCode=g.writeDescriptor(desc)?BluetoothStatusCodes.SUCCESS:-1;}
    if(resultCode!=BluetoothStatusCodes.SUCCESS)notifyState("error","MIDI subscribe ไม่สำเร็จ: "+resultCode);
    else notifyState("midi","กำลังยืนยันการรับข้อมูล MIDI…");
   }catch(Exception e){notifyState("error","MIDI subscribe: "+e.getMessage());}
  }
  @Override public void onDescriptorWrite(BluetoothGatt g,BluetoothGattDescriptor d,int result){
   if(result==BluetoothGatt.GATT_SUCCESS){bleConnecting=false;bleReady=true;getSharedPreferences(PREFS,MODE_PRIVATE).edit().putBoolean("autoMidi",true).apply();status();notifyState("midi","BLE MIDI เชื่อมต่ออัตโนมัติพร้อมรับคำสั่ง");updateNotification();}
   else{bleReady=false;status();notifyState("error","MIDI notify ไม่สำเร็จ GATT "+result+" · ลองจับคู่อุปกรณ์ใหม่");}
  }
  @Override public void onCharacteristicChanged(BluetoothGatt g,BluetoothGattCharacteristic c,byte[] value){if(Build.VERSION.SDK_INT>=33)enqueueBle(value);}
  @SuppressWarnings("deprecation") @Override public void onCharacteristicChanged(BluetoothGatt g,BluetoothGattCharacteristic c){if(Build.VERSION.SDK_INT<33)enqueueBle(c.getValue());}
 };
 private void enqueueBle(byte[] bytes){
  if(bytes==null||bytes.length==0)return;
  final byte[] packet=bytes.clone();
  try{midiWorker.execute(()->decodeBle(packet));}catch(RejectedExecutionException ignored){}
 }
 private void startBleIfAllowed(){
  try{if(Build.VERSION.SDK_INT>=31 && (checkSelfPermission("android.permission.BLUETOOTH_SCAN")!=android.content.pm.PackageManager.PERMISSION_GRANTED || checkSelfPermission("android.permission.BLUETOOTH_CONNECT")!=android.content.pm.PackageManager.PERMISSION_GRANTED))return;startBle();}catch(Exception ignored){}
 }
 private void autoConnectMidi(){
  if(getSharedPreferences(PREFS,MODE_PRIVATE).getBoolean("autoMidi",false))startBleIfAllowed();
 }
 private void persistNativeSelection(){
  try{
   JSONObject obj=new JSONObject(getSharedPreferences(PREFS,MODE_PRIVATE).getString("state","{}"));
   obj.put("active",active);obj.put("bank",bank);obj.put("bpm",bpm);
   getSharedPreferences(PREFS,MODE_PRIVATE).edit().putString("state",obj.toString()).apply();
  }catch(Exception ignored){}
 }
 private void restorePlaybackState(){
  android.content.SharedPreferences prefs=getSharedPreferences(PREFS,MODE_PRIVATE);
  String state=prefs.getString("state",null);
  if(state!=null)receiveState(state);
  if(prefs.getBoolean("playing",false)){
   synchronized(lock){playing=true;if(!wakeLock.isHeld())wakeLock.acquire();engine.play();}
  }
 }
 private boolean isDestroyed=false;
 private long lastMidiNoticeMs=0;
 private void disconnectBle(){bleConnecting=false;try{if(scanner!=null){scanner.stopScan(scanCallback);scanner=null;}if(gatt!=null){BluetoothGatt old=gatt;gatt=null;old.disconnect();old.close();}}catch(Exception ignored){}bleReady=false;status();}
 private void decodeBle(byte[] data){if(data==null||data.length<3||(data[0]&0xc0)!=0x80)return;int pos=2,status=0;while(pos<data.length){int b=data[pos]&255;if(b>=0xf8){pos++;continue;}if((b&128)!=0)status=data[pos++]&255;if(status<0x80||status>=0xf0)return;int type=status&0xf0,n=(type==0xc0||type==0xd0)?1:2;if(pos+n>data.length)return;int a=data[pos++]&255, v=n==2?data[pos++]&255:0;if(a>=128||v>=128)return;if(type==0x90||type==0xb0){if(v>0 || (type==0xb0&&(a==0||a==32)))handleMidi(status,a,v);}if(pos<data.length&&(data[pos]&128)!=0)pos++;}}
 private void updateMetro(JSONObject m){double[] freq=new double[4];float[] l=new float[4],r=new float[4];JSONArray beats=m.optJSONArray("beats");String pan=m.optString("pan","center"),sound=m.optString("sound","classic");for(int b=0;b<4;b++){JSONObject beat=beats==null?null:beats.optJSONObject(b);String voice=beat==null?(b==0?"tic":"toc"):beat.optString("sound","toc");String bp=beat==null?"center":beat.optString("pan","center");freq[b]="mute".equals(voice)?0:"tic".equals(voice)?("wood".equals(sound)?1050:1450):"wood".equals(voice)?770:"digital".equals(voice)?1450:820;l[b]=("right".equals(pan)||"right".equals(bp))?0:1;r[b]=("left".equals(pan)||"left".equals(bp))?0:1;}engine.updateMetro(new FrameAudioEngine.Metro(m.optBoolean("enabled"),(float)m.optDouble("volume",100)*.0048f,freq,l,r));}
 private boolean matches(JSONObject m,int kind,int number,int ch){return m!=null && m.optInt("number",-1)==number && m.optInt("channel",-1)==ch && (kind==0x90?"note":"cc").equals(m.optString("type"));}
 private void deliverMidi(int st,int n,int v){Intent i=new Intent(STATE);i.setPackage(getPackageName());i.putExtra("midiStatus",st);i.putExtra("midiNumber",n);i.putExtra("midiValue",v);sendBroadcast(i);}
 private void selectNative(int selected){if(selected<0||selected>=120)return;synchronized(lock){if(playing){queued=selected;engine.queuePattern(readPattern(selected));}else{active=selected;bank=selected/12;applyPattern();persistNativeSelection();}}status();}
 private void handleMidi(int st,int number,int value){
  if(midiLearning){if(uiVisible)deliverMidi(st,number,value);return;}
  int kind=st&0xf0,ch=(st&15)+1;if(kind!=0x90&&kind!=0xb0)return;
  JSONObject fm=fastMap; synchronized(lock){
   if(st==0xB9&&number==0){bpm=50+Math.round(value*150f/127);engine.setTempo(bpm);persistNativeSelection();status();return;}
   if(st==0xB9&&number==32&&value>=0&&value<9){bank=value;if(!playing){active=value*12;applyPattern();}persistNativeSelection();status();return;}
   if(value==0)return;
   JSONObject actions=fm.optJSONObject("actions");if(actions!=null){Iterator<String> keys=actions.keys();while(keys.hasNext()){String k=keys.next();if(matches(actions.optJSONObject(k),kind,number,ch)){runMidiAction(k);return;}}}
   if(kind==0x90&&ch==10&&number==8&&!fm.optBoolean("customPlay")){if(playing)stop();else start();return;}
   if(kind==0x90&&ch==10&&number==110&&!fm.optBoolean("customRestart")){engine.restart();return;}
   for(String group:new String[]{"samples","pads","bpm","fx"}){JSONArray list=fm.optJSONArray(group);if(list==null)continue;for(int k=0;k<list.length();k++){JSONObject m=list.optJSONObject(k);if(!matches(m,kind,number,ch))continue;
    switch(group){case "samples":if(fm.optBoolean("samplePlaybackAllowed",true))hitLocked(m.optInt("index",-1));return;case "pads":selectNative(m.optInt("index",-1));return;case "bpm":bpm=Math.max(50,Math.min(200,m.optInt("bpm",120)));if(m.optBoolean("atBar")&&playing)engine.setTempoDeferred(bpm);else engine.setTempo(bpm);persistNativeSelection();status();return;case "fx":if(uiVisible)deliverMidi(st,number,value);return;}
   }}
  }
 }
 private void runMidiAction(String key){if("play".equals(key)){if(playing)stop();else start();}else if("restart".equals(key)){engine.restart();}else if("bankPrev".equals(key)){bank=(bank+9)%10;if(!playing){active=bank*12;applyPattern();}}else if("bankNext".equals(key)){bank=(bank+1)%10;if(!playing){active=bank*12;applyPattern();}}else if(key.startsWith("pattern")){try{int n=Integer.parseInt(key.substring(7));if(n>=0&&n<12){if(playing){queued=bank*12+n;engine.queuePattern(readPattern(queued));}else{active=bank*12+n;applyPattern();}}}catch(Exception ignored){}}else if(key.startsWith("sample")){try{hitLocked(Integer.parseInt(key.substring(6)));}catch(Exception ignored){}}persistNativeSelection();status();}
 @Override public void onDestroy(){isDestroyed=true;disconnectBle();midiWorker.shutdownNow();for(FileOutputStream f:transfers.values())try{f.close();}catch(Exception ignored){}if(wakeLock.isHeld())wakeLock.release();engine.release();super.onDestroy();}
 public final class LocalBinder extends Binder {
  public AudioService getService(){return AudioService.this;}
 }
 private final IBinder localBinder=new LocalBinder();
 public void executeDirect(Intent i){onStartCommand(i,0,0);}
 @Override public IBinder onBind(Intent i){return localBinder;}
}