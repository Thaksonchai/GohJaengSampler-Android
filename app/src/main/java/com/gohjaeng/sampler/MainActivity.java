package com.gohjaeng.sampler;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.os.*;
import android.webkit.*;
import android.bluetooth.*;
import android.net.Uri;
import android.view.*;
import java.io.*;
import org.json.*;

public final class MainActivity extends Activity {
 private WebView web; private File exportFile; private FileOutputStream exportStream; private String exportName; private static final int EXPORT_REQUEST=19; private ValueCallback<Uri[]> fileCallback; private static final int FILE_REQUEST=7,PERMISSIONS=8;
 private volatile AudioService audioService;
 private boolean serviceBound=false;
 private final ServiceConnection audioConnection=new ServiceConnection(){
  @Override public void onServiceConnected(android.content.ComponentName name,IBinder binder){
   if(binder instanceof AudioService.LocalBinder) audioService=((AudioService.LocalBinder)binder).getService();
  }
  @Override public void onServiceDisconnected(android.content.ComponentName name){audioService=null;}
 };
 private final BroadcastReceiver receiver=new BroadcastReceiver(){@Override public void onReceive(Context context,Intent i){
  if(i.hasExtra("sampleReady"))js("window.GJNativeSampleReady("+i.getStringExtra("sampleReady")+")");
  if(i.hasExtra("sampleError"))js("window.GJNativeSampleError("+i.getStringExtra("sampleError")+")");
  if(i.hasExtra("midiStatus"))js("window.GJAndroidMidi("+i.getIntExtra("midiStatus",0)+","+i.getIntExtra("midiNumber",0)+","+i.getIntExtra("midiValue",0)+")");
  if(i.hasExtra("midi"))js("window.GJAndroidStatus("+JSONObject.quote(i.getStringExtra("midi"))+")");
  if(i.hasExtra("error"))js("window.GJAndroidStatus("+JSONObject.quote("ผิดพลาด: "+i.getStringExtra("error"))+")");
  if(i.hasExtra("playing"))js("window.GJNativeState("+i.getBooleanExtra("playing",false)+","+i.getIntExtra("active",0)+","+i.getIntExtra("bank",0)+","+i.getIntExtra("bpm",120)+","+i.getBooleanExtra("ble",false)+","+i.getIntExtra("queued",-1)+","+i.getIntExtra("step",-1)+")");
 }};
 @Override public void onCreate(Bundle b){super.onCreate(b);getWindow().setStatusBarColor(0xff171415);getWindow().setNavigationBarColor(0xff171415);
  web=new WebView(this);setContentView(web);WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setDatabaseEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(true);s.setMediaPlaybackRequiresUserGesture(false);
  web.addJavascriptInterface(new Bridge(),"AndroidBridge");
  web.setWebChromeClient(new WebChromeClient(){@Override public boolean onShowFileChooser(WebView w,ValueCallback<Uri[]> callback,FileChooserParams params){if(fileCallback!=null)fileCallback.onReceiveValue(null);fileCallback=callback;try{startActivityForResult(params.createIntent(),FILE_REQUEST);return true;}catch(Exception e){fileCallback=null;return false;}}});
  web.setWebViewClient(new WebViewClient(){@Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req){return !"appassets.androidplatform.net".equals(req.getUrl().getHost());}@Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest r){if(!"appassets.androidplatform.net".equals(r.getUrl().getHost()))return new WebResourceResponse("text/plain","UTF-8",new java.io.ByteArrayInputStream(new byte[0]));String path=r.getUrl().getPath();if(path==null)return null;String name=path.equals("/")||path.equals("/play")?"play.html":path.equals("/play.js")?"play.js":path.equals("/native.js")?"native.js":path.equals("/play.css")?"play.css":path.equals("/gj-theme.css")?"gj-theme.css":path.equals("/gjsampler-file-icon-320.png")?"gjsampler-file-icon-320.png":path.equals("/gjsampler-file-icon-64.png")?"gjsampler-file-icon-64.png":null;
   if(name==null)return null;try{InputStream in=getAssets().open(name);String mime=name.endsWith(".js")?"application/javascript":name.endsWith(".css")?"text/css":name.endsWith(".png")?"image/png":"text/html";return new WebResourceResponse(mime,"UTF-8",in);}catch(Exception e){return null;}}
  });
  command("visible",null);
  try{serviceBound=bindService(new Intent(this,AudioService.class),audioConnection,Context.BIND_AUTO_CREATE);}catch(Exception ignored){}
  web.loadUrl("https://appassets.androidplatform.net/play");askPermissions();
 }
 private void askPermissions(){if(Build.VERSION.SDK_INT>=31){java.util.ArrayList<String> p=new java.util.ArrayList<>();for(String s:new String[]{Manifest.permission.BLUETOOTH_SCAN,Manifest.permission.BLUETOOTH_CONNECT})if(checkSelfPermission(s)!=PackageManager.PERMISSION_GRANTED)p.add(s);if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)p.add(Manifest.permission.POST_NOTIFICATIONS);if(!p.isEmpty())requestPermissions(p.toArray(new String[0]),PERMISSIONS);}else if(checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)!=PackageManager.PERMISSION_GRANTED)requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION},PERMISSIONS);}
 @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] results){super.onRequestPermissionsResult(request,permissions,results);if(request==PERMISSIONS)command("autoMidi",null);}
 private void js(String code){runOnUiThread(()->{if(web!=null)web.evaluateJavascript(code,null);});}
 private void command(String cmd,Intent extra){Intent i=extra==null?new Intent(this,AudioService.class):extra;i.setClass(this,AudioService.class);i.putExtra("cmd",cmd);
  AudioService direct=audioService;
  if(direct!=null && ("pad".equals(cmd)||"play".equals(cmd)||"stop".equals(cmd)||"toggle".equals(cmd)||"restart".equals(cmd)||"tempo".equals(cmd)||"state".equals(cmd)||"fastMap".equals(cmd)||"selectPattern".equals(cmd)||"sampleRelease".equals(cmd)||"sample".equals(cmd))) {
   try{direct.executeDirect(i);return;}catch(Exception e){android.util.Log.w("GJ-Audio","Direct command failed",e);}
  }
  try{if(Build.VERSION.SDK_INT>=26)startForegroundService(i);else startService(i);}catch(Exception e){js("window.GJAndroidStatus("+JSONObject.quote("เริ่มบริการไม่ได้: "+e.getMessage())+")");}}
 @Override protected void onResume(){super.onResume();IntentFilter f=new IntentFilter(AudioService.STATE);if(Build.VERSION.SDK_INT>=33)registerReceiver(receiver,f,Context.RECEIVER_NOT_EXPORTED);else registerReceiver(receiver,f);command("visible",new Intent().putExtra("visible",true));command("query",null);command("autoMidi",null);}
 @Override protected void onPause(){command("visible",new Intent().putExtra("visible",false));try{unregisterReceiver(receiver);}catch(Exception ignored){}super.onPause();}
 @Override protected void onActivityResult(int request,int result,Intent data){super.onActivityResult(request,result,data);if(request==EXPORT_REQUEST){if(result==RESULT_OK&&data!=null&&data.getData()!=null&&exportFile!=null){File f=exportFile;Uri u=data.getData();new Thread(()->{try(InputStream in=new FileInputStream(f);OutputStream out=getContentResolver().openOutputStream(u)){if(out==null)throw new IOException("Cannot open destination");byte[] buf=new byte[65536];int n;while((n=in.read(buf))!=-1)out.write(buf,0,n);projectReply("saved","");}catch(Exception e){projectReply("error",e.toString());}finally{f.delete();}}).start();}else{if(exportFile!=null)exportFile.delete();projectReply("cancelled","");}return;}if(request==FILE_REQUEST&&fileCallback!=null){fileCallback.onReceiveValue(result==RESULT_OK?WebChromeClient.FileChooserParams.parseResult(result,data):null);fileCallback=null;}}
 @Override protected void onDestroy(){if(serviceBound){try{unbindService(audioConnection);}catch(Exception ignored){}serviceBound=false;}audioService=null;if(web!=null){web.destroy();web=null;}super.onDestroy();}
 @Override public void onBackPressed(){if(web.canGoBack())web.goBack();else super.onBackPressed();}
 private void projectReply(String kind,String msg){js("window.gjProjectExportResult({kind:"+JSONObject.quote(kind)+",message:"+JSONObject.quote(msg)+"})");}
 final class Bridge {
  @JavascriptInterface public void fastMap(String json){MainActivity.this.command("fastMap",new Intent().putExtra("json",json));}
  @JavascriptInterface public void message(String json){try{JSONObject m=new JSONObject(json);String action=m.optString("action");switch(action){case "command":command(m.optString("name"));break;case "selectPattern":MainActivity.this.command(action,new Intent().putExtra("index",m.optInt("index")));break;case "metronome":MainActivity.this.command(action,new Intent().putExtra("json",json));break;case "padChangeMode":MainActivity.this.command(action,new Intent().putExtra("mode",m.optString("mode")));break;case "cancelQueuedPattern":case "factoryResetAudio":MainActivity.this.command(action,null);break;case "setTempo":MainActivity.this.command("tempo",new Intent().putExtra("bpm",m.optInt("bpm",120)).putExtra("atBar",m.optBoolean("atBar")));break;case "sampleRelease":MainActivity.this.command(action,new Intent().putExtra("track",m.optInt("track",-1)).putExtra("start",(float)m.optDouble("sampleStart",0)/100).putExtra("end",(float)m.optDouble("release",100)/100).putExtra("release",(float)m.optDouble("releaseAmount",0)/100));break;}}catch(Exception e){js("window.GJAndroidStatus("+JSONObject.quote(e.toString())+")");}}
  @JavascriptInterface public synchronized void project(String json){try{JSONObject m=new JSONObject(json);switch(m.optString("action")){case "begin":if(exportStream!=null)exportStream.close();if(exportFile!=null)exportFile.delete();exportFile=File.createTempFile("gjproject-",".tmp",getCacheDir());exportStream=new FileOutputStream(exportFile);exportName=m.optString("filename","GJ-Sampler.gjsampler");break;case "chunk":if(exportStream==null)throw new IOException("No export stream");exportStream.write(android.util.Base64.decode(m.optString("data"),android.util.Base64.DEFAULT));break;case "finish":if(exportStream==null)throw new IOException("No export stream");exportStream.close();exportStream=null;runOnUiThread(()->{try{Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE,exportName);startActivityForResult(intent,EXPORT_REQUEST);projectReply("ready","");}catch(Exception e){projectReply("error",e.toString());}});break;}}catch(Exception e){projectReply("error",e.toString());}}
  @JavascriptInterface public void command(String cmd){if(!cmd.matches("play|stop|toggle|restart|scan|disconnect|exit|query"))return;MainActivity.this.command(cmd,null);}
  @JavascriptInterface public void sync(String json){if(json==null||json.length()>24000000)return;MainActivity.this.command("state",new Intent().putExtra("json",json));}
  @JavascriptInterface public void playSample(int index){if(index>=0&&index<99)MainActivity.this.command("pad",new Intent().putExtra("track",index));}
  @JavascriptInterface public void soundChunk(int index,String part,boolean first,boolean done){if(index<0||index>=99||part==null||part.length()>100000)return;MainActivity.this.command("sample",new Intent().putExtra("track",index).putExtra("part",part).putExtra("first",first).putExtra("done",done));}
  @JavascriptInterface public void midiLearn(boolean enabled){MainActivity.this.command("learn",new Intent().putExtra("enabled",enabled));}
  @JavascriptInterface public void tempo(int value){MainActivity.this.command("tempo",new Intent().putExtra("bpm",value));}
 }
}
