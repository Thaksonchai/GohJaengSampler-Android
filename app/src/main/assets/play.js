const BASE_TRACK_NAMES=["KICK","SNARE","C.HAT","O.HAT","CLAP","TOM","PERC","FX"];
const SHORT_NAMES=["KIK","SNR","CH","OH","CLP","TOM","PRC","FX"],BANKS=10,PADS=12,LEGACY_PADS=8,LEGACY_TRACKS=8,PREVIOUS_TRACKS=36,TRACKS=99,SAMPLE_PAGE_SIZE=12,MIXER_PAGE_SIZE=8,SEQ_PAGE_SIZE=4,PROJECT_VERSION=5,MAX_BARS=50,STEPS_BAR=4,BARS_PAGE=4;
const TRACK_NAMES=Array.from({length:TRACKS},(_,i)=>BASE_TRACK_NAMES[i]||`S${String(i+1).padStart(2,'0')}`);
const trackPageCount=size=>Math.ceil(TRACKS/size);
const trackPageOptions=size=>Array.from({length:trackPageCount(size)},(_,i)=>`<option value="${i}">T${i*size+1}-${Math.min((i+1)*size,TRACKS)}</option>`).join('');
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const escapeHtml=v=>String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const DEFAULT_BARS=4;
const gjNormalizePadChange=value=>['immediate','nextBar','nextMeasure','nextLoop'].includes(value)?value:'nextLoop';
const freshPattern=n=>({name:`PAT ${n+1}`,bars:DEFAULT_BARS,bpm:120,bpmOn:false,returnAfterPlay:false,steps:Array.from({length:TRACKS},()=>Array(DEFAULT_BARS*STEPS_BAR).fill(0)),doubleSteps:Array.from({length:TRACKS},()=>Array(DEFAULT_BARS*STEPS_BAR).fill(0)),stepVolumes:Array.from({length:TRACKS},()=>Array(DEFAULT_BARS*STEPS_BAR).fill(100))});
const freshState=()=>({padChangeMode:"nextLoop",padsPerBank:PADS,bank:0,active:0,bpm:120,page:"sequence",barPage:0,trackPage:0,samplePage:0,master:100,tracks:TRACK_NAMES.map(name=>({name,file:"Long press to select a file",vol:100,pitch:0,pan:0,sampleStart:0,release:100,releaseAmount:0})),banks:Array.from({length:BANKS},()=>Array.from({length:PADS},(_,i)=>freshPattern(i))),bankBpm:Array(BANKS).fill(120),bankBpmOn:Array(BANKS).fill(false),performBpm:[50,60,70,80,90,100,110,120,130,140,150,160,170,180,190,200],midiMap:{},sampleMidiMap:{},padMidiOverrides:{}});
// Compact only serialized pattern rows; runtime patterns remain ordinary arrays.
// Empty/default rows are null, populated rows use one character per step.
function gjPackRows(rows,defaultValue){
  const packed=rows.map(row=>{
    let end=row.length;
    while(end>0&&row[end-1]===defaultValue)end--;
    return end===0?null:String.fromCharCode(...row.slice(0,end).map(v=>256+Number(v)));
  });
  while(packed.length&&packed[packed.length-1]===null)packed.pop();
  return packed;
}
function gjPackState(s){
  return {...s,banks:s.banks.map(bank=>bank.map(p=>({...p,
    steps:gjPackRows(p.steps,0),doubleSteps:gjPackRows(p.doubleSteps,0),stepVolumes:gjPackRows(p.stepVolumes,100)})))};
}
function gjRowValue(row,k,fallback){
  if(typeof row==='string'){
    const v=row.charCodeAt(k)-256;
    return Number.isFinite(v)&&v>=0&&v<=100?v:fallback;
  }
  return row?.[k]??fallback;
}
function gjResizePatternRows(p){
  const size=p.bars*STEPS_BAR;
  for(const [key,def] of [['steps',0],['doubleSteps',0],['stepVolumes',100]]){
    for(const row of p[key]){
      if(row.length<size){const old=row.length;row.length=size;row.fill(def,old);}
    }
  }
}
function gjMigrateRow(row,size,def){
  const length=Math.min(MAX_BARS*STEPS_BAR,Math.max(size,Array.isArray(row)||typeof row==='string'?row.length:0));
  return Array.from({length},(_,k)=>def===100?clamp(Math.round(Number(gjRowValue(row,k,def))),0,100):gjRowValue(row,k,def)?1:0);
}
function migrate(raw){const s=raw&&typeof raw==="object"?raw:freshState();const d=freshState();s.bank=clamp(Number.isInteger(s.bank)?s.bank:0,0,9);const oldWidth=s.padsPerBank===PADS?PADS:LEGACY_PADS;const oldActive=clamp(s.active,0,BANKS*oldWidth-1);s.active=Number.isInteger(s.active)?Math.floor(oldActive/oldWidth)*PADS+oldActive%oldWidth:s.bank*PADS+clamp(Number.isInteger(s.pattern)?s.pattern:0,0,oldWidth-1);s.padsPerBank=PADS;s.padChangeMode=gjNormalizePadChange(s.padChangeMode);s.bpm=clamp(+s.bpm||120,50,200);s.page=["sample","sequence","perform"].includes(s.page)?s.page:"sequence";s.barPage=clamp(Math.floor((+s.barPage||0)/BARS_PAGE)*BARS_PAGE,0,Math.floor((MAX_BARS-1)/BARS_PAGE)*BARS_PAGE);s.trackPage=clamp(Math.trunc(+s.trackPage||0) ,0,trackPageCount(SEQ_PAGE_SIZE)-1);s.samplePage=clamp(Math.trunc(+s.samplePage||0),0,trackPageCount(SAMPLE_PAGE_SIZE)-1);s.master=clamp(+s.master||100,1,100);s.tracks=Array.from({length:TRACKS},(_,i)=>({...d.tracks[i],...(s.tracks?.[i]||{}),vol:clamp(+(s.tracks?.[i]?.vol??100),1,100),pitch:clamp(+(s.tracks?.[i]?.pitch??0),-12,12),pan:clamp(Math.round(Number(s.tracks?.[i]?.pan)||0),-100,100),sampleStart:clamp(Number(s.tracks?.[i]?.sampleStart)||0,0,clamp(Number(s.tracks?.[i]?.release)||100,0.1,100)-0.1),release:clamp(Number(s.tracks?.[i]?.release)||100,0.1,100),releaseAmount:clamp(Number(s.tracks?.[i]?.releaseAmount)||0,0,100)}));s.banks=Array.from({length:BANKS},(_,b)=>Array.from({length:PADS},(_,p)=>{const x=s.banks?.[b]?.[p]||d.banks[b][p],bars=clamp(Math.trunc(+x.bars||DEFAULT_BARS),1,MAX_BARS),size=bars*STEPS_BAR;return {name:`PAT ${p+1}`,...x,bars,bpm:clamp(+x.bpm||120,50,200),bpmOn:!!x.bpmOn,returnAfterPlay:x.returnAfterPlay===true,steps:Array.from({length:TRACKS},(_,t)=>gjMigrateRow(x.steps?.[t],size,0)),doubleSteps:Array.from({length:TRACKS},(_,t)=>gjMigrateRow(x.doubleSteps?.[t],size,0)),stepVolumes:Array.from({length:TRACKS},(_,t)=>gjMigrateRow(x.stepVolumes?.[t],size,100))}}));s.bankBpm=Array.from({length:10},(_,i)=>clamp(+(s.bankBpm?.[i]??120),50,200));s.bankBpmOn=Array.from({length:10},(_,i)=>!!s.bankBpmOn?.[i]);s.performBpm=Array.from({length:16},(_,i)=>clamp(+(s.performBpm?.[i]??d.performBpm[i]),50,200));s.midiMap=s.midiMap||{};s.padMidiOverrides=s.padMidiOverrides&&typeof s.padMidiOverrides==="object"&&!Array.isArray(s.padMidiOverrides)?s.padMidiOverrides:{};s.sampleMidiMap=Object.fromEntries(Object.entries(s.sampleMidiMap&&typeof s.sampleMidiMap==='object'?s.sampleMidiMap:{}).filter(([i,m])=>/^\d+$/.test(i)&&+i<TRACKS&&m&&['note','cc'].includes(m.type)&&Number.isInteger(m.number)&&m.number>=0&&m.number<=127&&Number.isInteger(m.channel)&&m.channel>=1&&m.channel<=16));delete s.pattern;return s}
function gjSafeSavedState(){
  try{return JSON.parse(localStorage.getItem('gjSamplerState')||'null')}
  catch(error){console.error('[GJ BOOT] Invalid saved settings, leaving stored data untouched',error);return null}
}
const state=migrate(gjSafeSavedState());
let gjUnifiedMapActive=false,gjSampleMapMode=false,gjSampleMapTarget=null;
let page='perform',selectedTrack=state.samplePage*SAMPLE_PAGE_SIZE,mixerPage=0,doubleEdit=false,running=false,startPending=false,queued=null,step=0,nextTime=0,timer=null,transportEpoch=0;
let gjWebReturnPad=null,gjWebQueuedMode="nextLoop",gjWebGridPhase=0;
// Existing nextBar key meant 4 sixteenth steps (one musical beat).
// Keep that persisted key; nextMeasure is a full 4/4 bar.
function gjPadChangeDue(mode,phase,loopEnded){
  return mode==='immediate'||(mode==='nextLoop'&&loopEnded)||
    (mode==='nextBar'&&phase%4===0)||(mode==='nextMeasure'&&phase===0);
}
let gjTempoSerial=0,gjTempoAtBar=false,gjPendingTempo=null,gjWebPendingTempo=null;
let ctx,masterGain,buffers=Array(TRACKS).fill(null),activeSources=new Set(),soundsLoaded=false,soundsReady=Promise.resolve(),projectBusy=false,pendingImport=null,fileTrack=0,numberAction=null,numberValue=120,numberFresh=true,midiAccess=null,midiLearning=null;
const activePattern=()=>state.banks[Math.floor(state.active/PADS)][state.active%PADS],persist=()=>localStorage.setItem("gjSamplerState",JSON.stringify(gjPackState(state)));
// iOS: the Native Audio Engine supplies the clock and sample mixing in background.
// Settings are persisted locally and included in project export. Default: silent.
const GJ_METRO_KEY='gjSamplerMetronomeSoundV1',GJ_METRO_SETTINGS_KEY='gjSamplerMetroSettingsV2';
let gjMetronomeEnabled=false;
let gjMetroSound='digital',gjMetroVolume=100,gjMetroSelectedBeat=0,gjMetroPan='center';
const gjMetroDefaultBeats=()=>[{sound:'tic',pan:'center'},{sound:'toc',pan:'center'},{sound:'toc',pan:'center'},{sound:'toc',pan:'center'}];
let gjMetroBeats=gjMetroDefaultBeats();
function gjMetroNormalizeBeats(raw){
  const defaults=gjMetroDefaultBeats();
  return defaults.map((d,i)=>{const b=raw?.[i]||{};return {
    sound:['tic','toc','wood','digital','mute'].includes(b.sound)?b.sound:d.sound,
    pan:['left','center','right'].includes(b.pan)?b.pan:d.pan
  }});
}

try { const saved=JSON.parse(localStorage.getItem(GJ_METRO_SETTINGS_KEY)||'{}');
  if(['classic','wood','digital'].includes(saved.sound))gjMetroSound=saved.sound;
  if(Number.isFinite(saved.volume))gjMetroVolume=Math.max(0,Math.min(100,Math.round(saved.volume)));
  gjMetroBeats=gjMetroNormalizeBeats(saved.beats);
  gjMetroPan=['left','center','right'].includes(saved.pan)?saved.pan:(['left','center','right'].includes(saved.beats?.[0]?.pan)?saved.beats[0].pan:'center');
} catch(_) {}
try{gjMetronomeEnabled=localStorage.getItem(GJ_METRO_KEY)==='on'}catch(_){}
function gjMetroPaint(){
  const on=document.getElementById('gjMetroOn'),off=document.getElementById('gjMetroOff');
  if(on)on.setAttribute('aria-pressed',String(gjMetronomeEnabled));
  if(off)off.setAttribute('aria-pressed',String(!gjMetronomeEnabled));
}
function gjSetMetronome(enabled){
  gjMetronomeEnabled=!!enabled;
  try{localStorage.setItem(GJ_METRO_KEY,gjMetronomeEnabled?'on':'off')}catch(_){}
  gjMetroPaint();
  gjMetroSendSettings();
}
function gjMetroSendSettings(){
  if(GJ_IOS_NATIVE)gjIOSMessage('metronome',{enabled:gjMetronomeEnabled,sound:gjMetroSound,volume:gjMetroVolume,pan:gjMetroPan,beats:gjMetroBeats});
}
function gjMetroSaveSettings(){
  try{localStorage.setItem(GJ_METRO_SETTINGS_KEY,JSON.stringify({sound:gjMetroSound,volume:gjMetroVolume,pan:gjMetroPan,beats:gjMetroBeats}))}catch(_){}
  gjMetroSendSettings();
}
function gjMetroPlayClick(at,beatIndex){
  if(!ctx||!masterGain)return;
  const beat=gjMetroBeats[beatIndex%4];
  if(!beat||beat.sound==='mute'||!gjMetroVolume)return;
  const base={classic:{tic:1450,toc:820,wood:770,digital:1450},wood:{tic:1050,toc:570,wood:710,digital:1400},digital:{tic:1750,toc:1100,wood:850,digital:1750}};
  const frequency=(base[gjMetroSound]||base.classic)[beat.sound];
  const o=ctx.createOscillator(),g=ctx.createGain();
  const split=ctx.createChannelMerger(2);
  const leftGain=ctx.createGain(),rightGain=ctx.createGain();
  const beatPan=beat.pan||'center';
  const leftOn=gjMetroPan!=='right'&&beatPan!=='right';
  const rightOn=gjMetroPan!=='left'&&beatPan!=='left';
  o.type=beat.sound==='wood'?'triangle':beat.sound==='digital'?'square':gjMetroSound==='wood'?'triangle':gjMetroSound==='digital'?'square':'sine';
  o.frequency.setValueAtTime(frequency,at);
  const length=beat.sound==='digital'?0.055:0.035;
  const gain=(gjMetroVolume/100)*0.48;
  g.gain.setValueAtTime(0.0001,at);
  g.gain.linearRampToValueAtTime(Math.max(0.0001,gain),at+0.002);
  g.gain.exponentialRampToValueAtTime(0.0001,at+length);
  o.connect(g);
  // Hard channel masks: no equal-power pan leakage into a muted output.
  leftGain.gain.setValueAtTime(leftOn?1:0,at);
  rightGain.gain.setValueAtTime(rightOn?1:0,at);
  g.connect(leftGain);g.connect(rightGain);
  leftGain.connect(split,0,0);rightGain.connect(split,0,1);
  split.connect(masterGain);
  o.start(at);
  o.stop(at+length+0.005);
  o.onended=()=>{try{o.disconnect();g.disconnect();leftGain.disconnect();rightGain.disconnect();split.disconnect()}catch(_){} };
}
async function gjMetroPreview(singleBeat=null){
  if(GJ_IOS_NATIVE){
    gjMetroSendSettings();
    if(singleBeat!==null)gjIOSMessage('metronomeBeatPreview',{beat:singleBeat});
    else gjIOSMessage('metronomePreview',{bpm:state.bpm});
    return;
  }
  try{await initAudio()}catch(_){return}
  if(!ctx||!masterGain)return;
  const first=ctx.currentTime+0.06,beat=60/Math.max(50,Math.min(200,state.bpm));
  if(singleBeat!==null)gjMetroPlayClick(first,singleBeat);
  else for(let n=0;n<4;n++)gjMetroPlayClick(first+n*beat,n);
}
function gjMetroPaintBeats(){
  document.querySelectorAll('#gjMetroBeats button').forEach((button,i)=>{
    const beat=gjMetroBeats[i];
    const soundLabel=({tic:'TIC',toc:'TOC',wood:'WOOD',digital:'BEEP',mute:'MUTE'})[beat.sound];
    button.innerHTML=`<span class="gj-metro-beat-index">BEAT ${i+1}</span><strong>${soundLabel}</strong><small>${({left:'L',center:'C',right:'R'})[beat.pan||'center']}</small>`;
    button.classList.toggle('accent',i===gjMetroSelectedBeat);
    button.setAttribute('aria-pressed',String(i===gjMetroSelectedBeat));
  });
  const b=gjMetroBeats[gjMetroSelectedBeat];
  document.getElementById('gjMetroBeatSound').value=b.sound;
  document.querySelectorAll('#gjMetroGlobalPan button').forEach(button=>{
    const active=button.dataset.pan===gjMetroPan;
    button.classList.toggle('active',active);
    button.setAttribute('aria-pressed',String(active));
  });
}
// Browser fallback uses WebAudio scheduled against the sequencer clock.
function gjScheduleMetro(at,beatIndex){
  if(gjMetronomeEnabled)gjMetroPlayClick(at,beatIndex);
}
const GJ_IOS_NATIVE = !!window.webkit?.messageHandlers?.gjAudio;
function gjIOSMessage(action, data={}) {
  if (GJ_IOS_NATIVE) window.webkit.messageHandlers.gjAudio.postMessage({action,...data});
}

// Splash only on a fresh WebView launch. The native sequencer keeps running in background.
const gjBoot={ready:false,failed:false,nativeLoaded:new Set(),nativePrepared:false,expected:[],lastStage:0,startedAt:performance.now(),minimumVisibleMs:2600};
function gjBootProgress(percent,message){
  const fill=document.getElementById('gjBootFill');
  const text=document.getElementById('gjBootText');
  if(fill)fill.style.width=Math.max(0,Math.min(100,Math.round(percent)))+'%';
  if(text)text.textContent=message;
}
async function gjBootFinish(){
  // Readiness is a real prerequisite; minimum display time is only for a smooth brand reveal.
  // Never hide the screen before saved samples have finished preparing.
  const remaining=Math.max(0,gjBoot.minimumVisibleMs-(performance.now()-gjBoot.startedAt));
  if(remaining>0){
    gjBootProgress(99,'FINALIZING SETUP');
    await new Promise(resolve=>setTimeout(resolve,remaining));
  }
  gjBoot.ready=true;gjBoot.failed=false;
  gjBootProgress(100,'READY TO PLAY');
  document.getElementById('gjBootSplash')?.classList.remove('gj-boot-error');
  const splash=document.getElementById('gjBootSplash');
  if(splash){
    await new Promise(resolve=>setTimeout(resolve,300));
    splash.classList.add('gj-boot-done');
    setTimeout(()=>splash.remove(),800);
  }
}
function gjBootError(error){
  gjBoot.failed=true;
  const splash=document.getElementById('gjBootSplash');
  splash?.classList.add('gj-boot-error');
  gjBootProgress(0,'ERROR: '+String(error?.message||error||'Audio load failed').slice(0,130));
  console.error('[GJ-BOOT] loading failed',error);
  window.gjBootShowError?.(error?.message||String(error));
}
function gjBootTimeout(promise,ms,detail){
  let timer;
  return Promise.race([Promise.resolve(promise),new Promise((_,reject)=>{
    timer=setTimeout(()=>reject(new Error(detail)),ms);
  })]).finally(()=>clearTimeout(timer));
}
function gjNativeWaitForTracks(expected,timeoutMs=45000){
  const started=Date.now();
  if(!expected.length)return Promise.resolve();
  return new Promise((resolve,reject)=>{
    function check(){
      const count=expected.filter(i=>gjBoot.nativeLoaded.has(i)).length;
      gjBootProgress(75+Math.round(count/expected.length*24),`PREPARING AUDIO  ${count}/${expected.length}`);
      if(count===expected.length){resolve();return;}
      if(Date.now()-started>timeoutMs){reject(new Error(`Audio ready ${count}/${expected.length}; retry available`));return;}
      setTimeout(check,120);
    }
    check();
  });
}
function gjNativeWaitUntilPrepared(timeoutMs=30000){
  const started=Date.now();
  return new Promise((resolve,reject)=>{
    function check(){
      if(gjBoot.nativePrepared){resolve();return;}
      gjBootProgress(99,'PREPARING PLAYBACK');
      if(Date.now()-started>timeoutMs){reject(new Error('Native audio preflight timed out'));return;}
      setTimeout(check,60);
    }
    check();
  });
}
async function gjBootLoad(){
  gjBoot.failed=false; gjBoot.nativeLoaded.clear(); gjBoot.nativePrepared=false;
  document.getElementById('gjBootSplash')?.classList.remove('gj-boot-error');
  try{
    gjBootProgress(4,'LOADING PROJECT');
    const blobs=await gjBootTimeout(loadSounds(),90000,'Reading or decoding saved samples timed out'); // Preserve all source audio
    const expected=blobs.flatMap((b,i)=>b?[i]:[]);
    gjBoot.expected=expected;
    if(GJ_IOS_NATIVE){
      gjBootProgress(60,'PREPARING AUDIO ENGINE');
      gjIOSSyncNow();
      let sent=0;
      for(const i of expected){
        await gjBootTimeout(gjIOSUpload(i,blobs[i]),15000,`Sample ${i+1} native transfer timed out`);
        ++sent;
        gjBootProgress(60+Math.round(sent/expected.length*15),`SYNCING SAMPLES  ${sent}/${expected.length}`);
      }
      await gjNativeWaitForTracks(expected);
      // Allocate the native voices/delayed-hit buffers before the first PLAY.
      gjIOSMessage('preparePlayback');
      await gjNativeWaitUntilPrepared();
    }
    await gjBootFinish();
  }catch(e){gjBootError(e);}
}
// A bad or unsupported audio file can be managed without deleting app data.
document.getElementById('gjBootRetry')?.addEventListener('click',()=>{soundsLoaded=false;soundsReady=gjBootLoad();});
document.getElementById('gjBootContinue')?.addEventListener('click',()=>{
  const splash=document.getElementById('gjBootSplash');splash?.remove();
  gjBoot.ready=false; // Do not claim audio is ready if loading failed.
});

// iOS: durable FX samples are stored as real app files and played via AVAudioPlayer.
// Browser / Android retain IndexedDB + WebAudio behaviour.
const GJ_IOS_FX = !!window.webkit?.messageHandlers?.gjFx;
const gjFxPending = new Map();
let gjFxRequestSeq = 0;
window.gjFXNativeReply = function(reply) {
  if(reply.action === 'fxEnded') {
    const voice = quickVoices.get(reply.id);
    if(voice?.native) quickVoices.delete(reply.id);
    if(gjQuickPreviewId===reply.id){gjQuickPreviewId=null;gjQuickPreviewButton(false);}
    return;
  }
  const pending=gjFxPending.get(reply.request);
  if(!pending)return;
  gjFxPending.delete(reply.request);
  clearTimeout(pending.timer);
  if(reply.ok)pending.resolve(reply);
  else pending.reject(new Error(reply.message || 'Native FX operation failed'));
};
function gjFxMessage(action, data={}) {
  window.webkit.messageHandlers.gjFx.postMessage({action,...data});
}
function gjFxRequest(action, data={}, timeout=25000) {
  if(!GJ_IOS_FX)return Promise.reject(new Error('FX Native bridge unavailable'));
  const request='FX'+(++gjFxRequestSeq);
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{
      gjFxPending.delete(request);
      reject(new Error('FX storage timeout'));
    },timeout);
    gjFxPending.set(request,{resolve,reject,timer});
    try{gjFxMessage(action,{...data,request});}
    catch(error){clearTimeout(timer);gjFxPending.delete(request);reject(error);}
  });
}
async function gjFxSaveFileNative(id,file) {
  const total=file.size;
  if(!total)throw new Error('Audio file is empty');
  if(total>128*1024*1024)throw new Error('FX file exceeds 128 MB');
  // Each chunk is acknowledged by native iOS before sending the next one.
  // This prevents flooding WKWebView with uploads and reports the exact failure.
  await gjFxRequest('fxBegin',{id,fileName:file.name},30000);
  const chunkSize=64*1024;
  let uploaded=0;
  for(let offset=0;offset<total;offset+=chunkSize){
    const part=new Uint8Array(await file.slice(offset,Math.min(total,offset+chunkSize)).arrayBuffer());
    let binary='';
    for(let i=0;i<part.length;i+=8192)binary+=String.fromCharCode(...part.subarray(i,i+8192));
    const result=await gjFxRequest('fxChunk',{id,base64:btoa(binary)},60000);
    uploaded+=part.length;
    if(result.bytes!==uploaded)throw new Error(`FX transfer mismatch: ${result.bytes??0}/${uploaded} bytes`);
    const percent=Math.min(99,Math.floor(uploaded/total*100));
    const progress=document.querySelector('#quickError');
    if(progress)progress.textContent=`Saving FX: ${percent}% (${(uploaded/1048576).toFixed(1)}/${(total/1048576).toFixed(1)} MB)`;
  }
  const progress=document.querySelector('#quickError');
  if(progress)progress.textContent='Verifying saved FX file...';
  const saved=await gjFxRequest('fxFinish',{id},120000);
  if(!saved.exists||saved.bytes!==total)throw new Error(`FX disk check failed: ${saved.bytes??0}/${total} bytes`);
  const verified=await gjFxRequest('fxHas',{id},30000);
  if(!verified.exists||verified.bytes!==total)throw new Error(`FX file lookup failed: ${verified.bytes??0}/${total} bytes`);
}

async function gjFxNativeEnsure(id) {
  const status=await gjFxRequest('fxHas',{id});
  if(status.exists)return true;
  // Preserve FX installed before v36: migrate their existing IndexedDB Blob.
  const old=await dbGet(quickBlob(id));
  if(!(old instanceof Blob)||!old.size)return false;
  await gjFxSaveFileNative(id,new File([old],quick.fx.find(x=>x.id===id)?.file||'fx.wav', {type:old.type}));
  return true;
}

function gjIOSSnapshot() {
  const patterns={};
  for(let b=0;b<BANKS;b++)for(let p=0;p<PADS;p++){
    const pat=state.banks[b][p],rows=[];
    for(let t=0;t<TRACKS;t++){
      const h=[],d=[],v=[];
      for(let k=0;k<Math.min(MAX_BARS*STEPS_BAR,pat.bars*STEPS_BAR);k++){
        if(pat.steps[t][k]){h.push(k);v.push(clamp(Math.round(Number(pat.stepVolumes?.[t]?.[k]??100)),0,100));}
        if(pat.doubleSteps[t][k])d.push(k);
      }
      if(h.length||d.length)rows.push({t,h,d,v});
    }
    patterns[b*PADS+p]={bars:pat.bars,returnAfterPlay:pat.returnAfterPlay===true,rows};
  }
  return {padChangeMode:state.padChangeMode,bpm:state.bpm,tempoSerial:gjTempoSerial,tempoAtBar:gjTempoAtBar&&gjPendingTempo===state.bpm,active:state.active,master:state.master,allPadOutputPan:gjAllPadOutput,
    tracks:state.tracks.map(t=>({vol:t.vol,pitch:t.pitch,pan:t.pan,sampleStart:t.sampleStart??0,release:t.release??100,releaseAmount:t.releaseAmount??0})),patterns};
}
// Native playback is the authoritative transport clock on iOS.
let gjLastNativeBeat = -1;
// SAMPLE indicators use the mixer voice state, independent of the selected editor PAD.
let gjSamplePlaying=new Set(),gjSampleHitSerials=Array(TRACKS).fill(0);
const gjWebSampleVoices=new Map();
function gjPaintSampleActivity(changed=new Set()){
  if(page!=='sample')return;
  document.querySelectorAll('#samplePads .sample-pad').forEach(pad=>{
    const track=Number(pad.dataset.track);
    pad.classList.toggle('gj-sample-playing',gjSamplePlaying.has(track));
    if(changed.has(track)){
      // Alternate animations so repeated hits restart without forcing layout.
      const next=pad.classList.contains('gj-sample-hit-a')?'gj-sample-hit-b':'gj-sample-hit-a';
      pad.classList.remove('gj-sample-hit-a','gj-sample-hit-b');pad.classList.add(next);
    }
  });
}
function gjReadNativeSampleActivity(status){
  if(!Array.isArray(status.samplePlayingTracks)||!Array.isArray(status.sampleHitSerials))return;
  const changed=new Set();
  status.sampleHitSerials.forEach((v,i)=>{if(i<TRACKS&&v!==gjSampleHitSerials[i])changed.add(i)});
  gjSampleHitSerials=status.sampleHitSerials;
  gjSamplePlaying=new Set(status.engineRunning===false?[]:status.samplePlayingTracks);
  gjPaintSampleActivity(changed);
}
function gjWebSampleActivity(hit){
  gjSamplePlaying=new Set([...gjWebSampleVoices.values()].filter(v=>v.started).map(v=>v.track));
  gjPaintSampleActivity(hit===undefined?new Set():new Set([hit]));
}
// iOS Native Engine owns the audio clock; this only paints the visible step column.
let gjLastNativeStep = -1;
function gjPaintNativePlayhead(currentStep) {
  const container = document.getElementById('sequencer');
  if (!container) return;
  const p = activePattern();
  const firstBar = state.barPage;
  const firstStep = firstBar * STEPS_BAR;
  const visibleStep = Number.isInteger(currentStep) && currentStep >= firstStep &&
    currentStep < Math.min(p.bars * STEPS_BAR, firstStep + 4 * STEPS_BAR) ? currentStep : -1;
  // Use the real native step index, not a JavaScript timer, to stay in time with audio.
  container.querySelectorAll('.step.now').forEach(el => {
    if (Number(el.dataset.step) !== visibleStep) el.classList.remove('now');
  });
  if (visibleStep >= 0) {
    container.querySelectorAll('.step[data-step="' + visibleStep + '"]').forEach(el => el.classList.add('now'));
  }
}
window.gjReceiveNativeStatus = function(status) {
  if (!GJ_IOS_NATIVE || !status) return;
  if(Array.isArray(status.loadedTracks)) gjBoot.nativeLoaded=new Set(status.loadedTracks.map(Number));
  if(status.playbackPrepared === true) gjBoot.nativePrepared=true;
  gjReadNativeSampleActivity(status);
  const isPlaying = !!status.playing;
  const hadDeferredTempo=gjPendingTempo!==null;
  if(status.tempoFromBackground===true && status.tempoSerial===gjTempoSerial && Number.isFinite(status.bpmTarget) && status.bpmTarget!==state.bpm){
    state.bpm=status.bpmTarget;gjPendingTempo=status.tempoPending===true?state.bpm:null;
    gjTempoAtBar=!!status.tempoPending;persist();gjIOSSync();
  }
  if(status.tempoSerial===gjTempoSerial && Number(status.bpmTarget)===state.bpm){
    gjPendingTempo=status.tempoPending===true?state.bpm:null;
    gjTempoAtBar=!!status.tempoPending;
    gjPaintTempo(status.bpm);
  }
  // The status comes from the audio render thread. Paint every row in the active column.
  const nativeStep = isPlaying && Number.isInteger(status.step) ? status.step : -1;
  if (nativeStep !== gjLastNativeStep || !isPlaying) {
    gjLastNativeStep = nativeStep;
    gjPaintNativePlayhead(nativeStep);
  }
  // The native transport owns queued PAD changes and automatic fill returns.
  if(isPlaying && running){
    const nextQueued=Number.isInteger(status.queued)&&status.queued>=0?status.queued:null;
    const changed=Number.isInteger(status.active)&&status.active>=0&&status.active<BANKS*PADS&&status.active!==state.active;
    const queueChanged=queued!==nextQueued;
    queued=nextQueued;
    if(changed){
      state.active=status.active;state.bank=Math.floor(status.active/PADS);state.barPage=0;
      const pat=activePattern();
      // A saved NEXT LOOP tempo takes priority over the PAD's own saved BPM.
      if(pat.bpmOn && gjPendingTempo===null && !status.tempoPending && !hadDeferredTempo)state.bpm=pat.bpm;
      renderAll();
    }else if(queueChanged){renderPatterns();}
  }
  if (isPlaying && running && Number.isInteger(status.beat) && status.beat !== gjLastNativeBeat) {
    gjLastNativeBeat = status.beat;
    const play = $('#playToggle');
    if(play) {
      play.classList.remove('beat-pulse');
      void play.offsetWidth;
      play.classList.add('beat-pulse');
    }
  }
  if (!isPlaying || !running) gjLastNativeBeat = -1;
  if (!isPlaying) gjLastNativeStep = -1;
};
let gjSyncPending=false;
function gjIOSSyncNow(){
  if(!GJ_IOS_NATIVE)return;
  gjIOSMessage('sync',{snapshot:gjIOSSnapshot()});
  gjSendFastMidiMap();
}
function gjSendFastMidiMap(){
  if(!GJ_IOS_MIDI)return;
  const pads=[];
  for(let bank=0;bank<BANKS;bank++)for(let pad=0;pad<PADS;pad++){
    const m=gjPadMidi(bank,pad);
    if(m)pads.push({...m,index:bank*PADS+pad});
  }
  const learning=!!(gjSampleMapMode||gjPadMapMode||gjFxMapMode||midiLearning||gjPadMapTarget||gjFxMapTarget||gjBpmMapTarget);
  const snapshot={pads,actions:state.midiMap,bank:state.bank,page,samplePlaybackAllowed:!projectBusy,samples:Object.entries(state.sampleMidiMap).filter(([,m])=>!gjSampleMidiConflict(m)).map(([index,m])=>({...m,index:Number(index)})),
    customPlay:!!state.midiMap.play,customRestart:!!state.midiMap.restart,
    fx:Object.values(gjFxMidiMap||{}).filter(Boolean),
    bpm:quick.bpm.filter(p=>gjBpmMidiMap[p.id]).map(p=>({...gjBpmMidiMap[p.id],bpm:p.bpm,atBar:p.atBar===true})),learning};
  window.webkit.messageHandlers.gjMidi.postMessage({action:'fastMap',snapshot});
}
window.gjNativeFastReconcile=function(status){
  if(!status)return;
  if(Number.isInteger(status.active)&&status.active>=0&&status.active<BANKS*PADS){
    state.active=status.active;state.bank=Math.floor(status.active/PADS);
  }
  queued=Number.isInteger(status.queued)&&status.queued>=0?status.queued:null;
  running=!!status.playing;
  if(Number.isFinite(status.bpmTarget)&&status.bpmTarget>=50&&status.bpmTarget<=200){
    state.bpm=status.bpmTarget;gjPendingTempo=status.tempoPending?state.bpm:null;
    gjTempoAtBar=!!status.tempoPending;
  }
  renderAll();gjPaintTempo(status.bpm);
};
function gjIOSSync(){
  if(!GJ_IOS_NATIVE||gjSyncPending)return;
  gjSyncPending=true;
  setTimeout(()=>{gjSyncPending=false;gjIOSSyncNow()},30);
}
async function gjIOSUpload(track,blob){
  if(!GJ_IOS_NATIVE||!blob)return;
  const bytes=new Uint8Array(await blob.arrayBuffer()),size=12000;
  for(let at=0;at<bytes.length;at+=size){
    const part=bytes.subarray(at,at+size);
    let binary='';for(let i=0;i<part.length;i++)binary+=String.fromCharCode(part[i]);
    gjIOSMessage('chunk',{track,base64:btoa(binary),first:at===0,last:at+size>=bytes.length});
    if(at%(size*16)===0)await new Promise(resolve=>setTimeout(resolve,0));
  }
}


let gjAllPadBus=null;
function prepareAudio(){if(!ctx){ctx=new(window.AudioContext||window.webkitAudioContext)({latencyHint:"interactive"});masterGain=ctx.createGain();masterGain.connect(ctx.destination);if(ctx.createStereoPanner){gjAllPadBus=ctx.createStereoPanner();gjAllPadBus.pan.value=gjAllPadOutput/100;gjAllPadBus.connect(masterGain);}ctx.onstatechange=updateAudioStatus}return ctx}
function initAudio(){prepareAudio();masterGain.gain.setTargetAtTime(state.master/100,ctx.currentTime,.004);if(ctx.state==="running"){updateAudioStatus();return Promise.resolve()}const p=ctx.resume();p.then(updateAudioStatus,updateAudioStatus);updateAudioStatus();return p}
function updateAudioStatus(){const ready=ctx?.state==="running";$("#audioUnlock").textContent=ready?(soundsLoaded?"AUDIO READY":"LOADING AUDIO..."):"ENABLE AUDIO";$("#audioUnlock").classList.toggle("ready",ready&&soundsLoaded);updateControllerStatus()}
const scheduledHits=new Map(),trackPanners=Array(TRACKS).fill(null);
function trackAudioOutput(i){
  if(!ctx.createStereoPanner)return gjAllPadBus||masterGain;
  if(!trackPanners[i]){
    const node=ctx.createStereoPanner();
    node.pan.value=state.tracks[i].pan/100;
    node.connect(gjAllPadBus||masterGain);
    trackPanners[i]=node;
  }
  return trackPanners[i];
}
function updateTrackPan(i){
  trackPanners[i]?.pan.setTargetAtTime(state.tracks[i].pan/100,ctx.currentTime,.008);
}
function gjRemoveWebSampleVoice(src){const voice=gjWebSampleVoices.get(src);if(voice){clearTimeout(voice.timer);gjWebSampleVoices.delete(src);gjWebSampleActivity();}}
function stopAllSources(){for(const src of activeSources)try{src.stop()}catch{}activeSources.clear();scheduledHits.clear();for(const v of gjWebSampleVoices.values())clearTimeout(v.timer);gjWebSampleVoices.clear();if(!GJ_IOS_NATIVE)gjWebSampleActivity()}
function cancelFutureHits(now){for(const [src,at] of scheduledHits){if(at<=now)continue;try{src.stop()}catch{}scheduledHits.delete(src);activeSources.delete(src);gjRemoveWebSampleVoice(src)}}
function playTrack(i,when=0,preview=false,sequenced=false,stepVolume=100){
  if(projectBusy||!Number.isInteger(i)||i<0||i>=TRACKS)return;
  if(GJ_IOS_NATIVE){if(buffers[i]||gjBoot.nativeLoaded.has(i))gjIOSMessage('sample',{track:i});return;}
  if(!buffers[i])return;
  if(ctx?.state!=='running')void initAudio().catch(()=>{});
  // Each tap owns its own source; never stop the other playing samples.
  const src=ctx.createBufferSource(),gain=ctx.createGain();
  src.buffer=buffers[i];src.playbackRate.value=2**(state.tracks[i].pitch/12);
  gain.gain.value=(state.tracks[i].vol/100)*(stepVolume/100);
  const amount=clamp(Number(state.tracks[i].releaseAmount)||0,0,100)/100;
  const envelope=amount>0?ctx.createGain():null;
  src.connect(gain);if(envelope){gain.connect(envelope).connect(trackAudioOutput(i));}else gain.connect(trackAudioOutput(i));
  activeSources.add(src);const at=when||ctx.currentTime;if(sequenced)scheduledHits.set(src,at);
  if(envelope){const rate=115.12925464970229*amount**3;envelope.gain.setValueAtTime(1,at);envelope.gain.setTargetAtTime(0,at+.0015,1/rate);}
  const voice={track:i,started:false,timer:null};gjWebSampleVoices.set(src,voice);
  src.onended=()=>{scheduledHits.delete(src);activeSources.delete(src);gjRemoveWebSampleVoice(src);try{src.disconnect();gain.disconnect();envelope?.disconnect()}catch{}};
  const startVisual=()=>{if(gjWebSampleVoices.has(src)){voice.started=true;gjWebSampleActivity(i)}};
  try{
    const release=clamp(Number(state.tracks[i].release)||100,0.1,100)/100;
    const start=clamp(Number(state.tracks[i].sampleStart)||0,0,Math.max(0,release*100-.1))/100;
    if(start>0||release<1){
      const offset=src.buffer.duration*start,length=src.buffer.duration*(release-start),end=at+length/src.playbackRate.value;
      const fade=Math.min(.005,(end-at)*.5),level=gain.gain.value;
      if(start>0){gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(level,at+Math.min(.0015,fade));}
      else gain.gain.setValueAtTime(level,at);
      if(release<1){gain.gain.setValueAtTime(level,end-fade);gain.gain.linearRampToValueAtTime(0,end);}
      src.start(at,offset,length);
    }else src.start(at);
  }catch(e){scheduledHits.delete(src);activeSources.delete(src);gjRemoveWebSampleVoice(src);try{src.disconnect();gain.disconnect();envelope?.disconnect()}catch{}return;}
  if(at<=ctx.currentTime)startVisual();else voice.timer=setTimeout(startVisual,Math.max(0,(at-ctx.currentTime)*1000));
}
function gjWebSwitchPad(target,manual){
  if(manual&&state.banks[Math.floor(target/PADS)][target%PADS].returnAfterPlay){
    if(gjWebReturnPad===null&&target!==state.active)gjWebReturnPad=state.active;
  }else gjWebReturnPad=null;
  state.active=target;state.bank=Math.floor(target/PADS);state.barPage=0;step=0;if(manual)gjWebGridPhase=0;
  const np=activePattern();if(np.bpmOn&&gjWebPendingTempo===null)state.bpm=np.bpm;
  renderAll();
}
function schedule(){if(!running||!ctx)return;while(nextTime<ctx.currentTime+.1){
  const loopEnded=step>=activePattern().bars*STEPS_BAR;
  const switchDue=queued!==null&&gjPadChangeDue(gjWebQueuedMode,gjWebGridPhase,loopEnded);
  if(loopEnded){
    step=0;
    if(switchDue){const target=queued;queued=null;gjWebSwitchPad(target,true);}
    else if(gjWebReturnPad!==null)gjWebSwitchPad(gjWebReturnPad,false);
    if(gjWebPendingTempo!==null){state.bpm=gjWebPendingTempo;gjWebPendingTempo=null;gjPendingTempo=null;gjPaintTempo();persist();}
  }else if(switchDue){
    const target=queued;queued=null;gjWebSwitchPad(target,true);
  }
  const pat=activePattern(),s=step;
  const stepDuration=60/state.bpm/4;
  if(s%4===0)gjScheduleMetro(nextTime,Math.floor(s/4)%4);
  for(let t=0;t<TRACKS;t++)if(pat.steps[t][s]){playTrack(t,nextTime,false,true,pat.stepVolumes?.[t]?.[s]??100);if(pat.doubleSteps[t][s])playTrack(t,nextTime+stepDuration/2,false,true,pat.stepVolumes?.[t]?.[s]??100)};
  markPlayhead(s,nextTime);step++;gjWebGridPhase=(gjWebGridPhase+1)%16;nextTime+=stepDuration;
}}

function markPlayhead(s,when){const token=transportEpoch,set=Math.max(0,(when-ctx.currentTime)*1000);setTimeout(()=>{if(!running||token!==transportEpoch)return;if(s%STEPS_BAR===0)$('#playToggle').classList.add('beat-pulse');$$('.step.now').forEach(x=>x.classList.remove('now'));$(`.step[data-step="${s}"]`)?.classList.add('now')},set)}
function beginStart(token){if(projectBusy||running||token!==transportEpoch||(!GJ_IOS_NATIVE&&ctx.state!=="running"))return;startPending=false;running=true;step=0;gjWebGridPhase=0;if(GJ_IOS_NATIVE){
  // Background-capable Native Engine already has the latest state from edits/STOP.
  // Send PLAY immediately: avoid rebuilding all 120 patterns before every start.
  gjIOSMessage("command",{name:"play"});
  // The full project was already synchronized at boot and on edits.
  // Do not serialize/re-sync all banks just after the first audio beat starts.
  // Updating only the transport labels avoids a main-thread spike at PLAY.
  const playButton=$('#playToggle');
  playButton.textContent='STOP';
  playButton.classList.add('is-playing');
  $('#bpmButton').textContent=`${state.bpm} BPM`;
  $('#bankButton').textContent=`BANK ${state.bank+1}`;
  return;
}nextTime=ctx.currentTime;schedule();timer=setInterval(schedule,20);renderTop()}
function start(){if(!gjBoot.ready && !soundsLoaded)return;if(projectBusy||running||startPending)return;const token=++transportEpoch;startPending=true;try{if(GJ_IOS_NATIVE){
  if(soundsLoaded){beginStart(token);return}
  Promise.resolve(soundsReady).then(()=>beginStart(token)).catch(()=>{if(token===transportEpoch){startPending=false;renderTop()}});
  return;
}if(ctx?.state==="running"&&soundsLoaded){beginStart(token);return}Promise.all([initAudio(),soundsReady]).then(()=>beginStart(token)).catch(()=>{if(token===transportEpoch){startPending=false;renderTop()}})}catch(error){startPending=false;renderTop()}}
function stop(){if(gjWebPendingTempo!==null){state.bpm=gjWebPendingTempo;gjWebPendingTempo=null;persist();}gjPendingTempo=null;gjTempoAtBar=false;if(GJ_IOS_NATIVE){gjIOSMessage("command",{name:"stop"});gjLastNativeStep=-1;}transportEpoch++;startPending=false;running=false;clearInterval(timer);timer=null;queued=null;gjWebReturnPad=null;if(!GJ_IOS_NATIVE&&ctx)cancelFutureHits(ctx.currentTime);$$('.step.now').forEach(x=>x.classList.remove('now'));renderTop();renderPatterns()}
// MIDI messages are discrete actions. Do not discard fast legitimate presses.
// A second press also cancels an asynchronous start before audio is ready.
function toggleTransport(){(running||startPending)?stop():start()}
function restart(){gjWebGridPhase=0;if(GJ_IOS_NATIVE){gjIOSMessage("command",{name:"restart"});step=0;$$(`.step.now`).forEach(x=>x.classList.remove("now"));return;}step=0;if(running){transportEpoch++;clearInterval(timer);nextTime=ctx.currentTime;cancelFutureHits(nextTime);$('#playToggle').classList.remove('beat-pulse');schedule();timer=setInterval(schedule,20)}$$('.step.now').forEach(x=>x.classList.remove('now'))}

function gjPaintTempo(actual){
  const b=$('#bpmButton');if(!b)return;
  const pending=gjPendingTempo!==null&&((GJ_IOS_NATIVE&&gjPendingTempo===state.bpm)||(!GJ_IOS_NATIVE&&gjWebPendingTempo!==null));
  const label=pending?(Number.isFinite(actual)?`${actual}→${gjPendingTempo} BPM`:`${gjPendingTempo} · NEXT LOOP`):`${state.bpm} BPM`;
  if(b.textContent!==label)b.textContent=label;
  b.classList.toggle('gj-tempo-pending',pending);
}
function gjCancelDeferredTempo(){
  if(gjPendingTempo===null&&gjWebPendingTempo===null)return;
  gjTempoSerial++;gjTempoAtBar=false;gjPendingTempo=null;gjWebPendingTempo=null;
}
function gjApplySavedBpm(p){
  const value=clamp(Math.round(Number(p.bpm)||120),50,200),atBar=p.atBar===true;
  gjTempoSerial++;gjTempoAtBar=atBar;
  if(GJ_IOS_NATIVE){
    state.bpm=value;gjPendingTempo=running&&atBar?value:null;
    // Send only the tempo immediately, not a full project snapshot.
    gjIOSMessage('setTempo',{bpm:value,atBar,tempoSerial:gjTempoSerial});
  }else if(running&&atBar){gjWebPendingTempo=value;gjPendingTempo=value;}
  else{state.bpm=value;gjWebPendingTempo=null;gjPendingTempo=null;}
  renderTop();persist();
}
function renderTop(){gjIOSSync();const play=$('#playToggle');play.textContent=running?'STOP':'PLAY';play.classList.toggle('is-playing',running);if(!running)play.classList.remove('beat-pulse');gjPaintTempo();$("#bankButton").textContent=`BANK ${state.bank+1}`}
function setPage(next){if(gjUnifiedMapActive&&next!==page){gjUnifiedMapActive=next==='sample'||next==='perform';gjSampleMapMode=gjUnifiedMapActive&&next==='sample';gjPadMapMode=gjFxMapMode=gjUnifiedMapActive&&next==='perform';gjSampleMapTarget=gjPadMapTarget=gjFxMapTarget=gjBpmMapTarget=null;}page=next;state.page=next;$('#pageTitle').textContent=next.toUpperCase();$$('.page,.tab').forEach(x=>x.classList.remove('active'));$(`#${next}Page`).classList.add('active');$(`.tab[data-page="${next}"]`).classList.add('active');$('.app').classList.toggle('sample-mode',next==='sample');renderAll();gjSendFastMidiMap()}
function renderSamplePan(){
  const pan=state.tracks[selectedTrack].pan;
  const value=pan===0?'C':`${pan<0?'L':'R'}${Math.abs(pan)}`;
  $('#panButton').textContent=`PAN ${value}`;
  $('#samplePan').value=pan;
  $('#samplePan').setAttribute('aria-valuetext',pan===0?'Center':`${pan<0?'Left':'Right'} ${Math.abs(pan)}`);
  $('#samplePanValue').textContent=value;
  const label=document.getElementById('gjPadPanTrack');
  if(label)label.textContent=`PAD ${selectedTrack+1} ยท ${state.tracks[selectedTrack].name||'SAMPLE'}`;
}
function sampleFileName(track){
  const file=track.file;
  if(typeof file!=='string'||!file||file==='Long press to select a file'||file==='\u0e01\u0e14\u0e04\u0e49\u0e32\u0e07\u0e40\u0e1e\u0e37\u0e48\u0e2d\u0e40\u0e25\u0e37\u0e2d\u0e01\u0e44\u0e1f\u0e25\u0e4c')return track.name;
  return file.replace(/\.[^.]+$/,'')||file;
}
const sampleDisplayName=track=>track.sampleName||sampleFileName(track);
let gjSampleGridSignature=null;
function renderSamples(){
  renderSamplePan();const start=state.samplePage*SAMPLE_PAGE_SIZE;$('#sampleTracksPage').value=state.samplePage;
  const visible=state.tracks.slice(start,start+SAMPLE_PAGE_SIZE).map((t,offset)=>{const i=start+offset;return {i,loaded:!!buffers[i],name:buffers[i]||t.sampleName?sampleDisplayName(t):'',file:buffers[i]?t.file:''};});
  const grid=$('#samplePads'),signature=JSON.stringify([visible,gjSampleMapMode,gjSampleMapMode?Object.entries(state.sampleMidiMap).map(([i,m])=>[i,m,gjSampleMidiConflict(m)]):null,gjSampleMapMode?gjSampleMapTarget:null]);
  // Do not replace touch targets during a native sequence transition or volume edit.
  if(gjSampleGridSignature!==signature){
    gjSampleGridSignature=signature;
    grid.innerHTML=visible.map(({i,loaded,name,file})=>`<button class="sample-pad ${loaded?'':'missing'} ${i===selectedTrack?'selected':''} ${gjSamplePlaying.has(i)?'gj-sample-playing':''} ${gjSampleMapMode&&gjSampleMapTarget===i?'gj-sample-map-waiting':''}" data-track="${i}"><span class="sample-name" title="${escapeHtml(name)}">${escapeHtml(name)}</span>${loaded?`<span class="file-pill">${escapeHtml(file)}</span>`:''}${gjSampleMapMode?gjSampleMidiChip(i):''}</button>`).join('');
  }else grid.querySelectorAll('.sample-pad').forEach(pad=>{const i=Number(pad.dataset.track);pad.classList.toggle('selected',i===selectedTrack);pad.classList.toggle('gj-sample-playing',gjSamplePlaying.has(i));});
  const t=state.tracks[selectedTrack];$('#volButton').textContent=`VOL ${t.vol}%`;$('#pitchButton').textContent=`PITCH ${t.pitch>=0?'+':''}${t.pitch}`;refreshSequenceTrackNames();
}
// Keep SEQUENCE row labels in sync with SAMPLE names and imported file names.
// One MIDI address (type + number + channel) has one owner across all pages.
function gjExplicitMidiOwners(){
  const out=[];
  for(const [id,m] of Object.entries(gjBpmMidiMap))out.push({kind:'bpm',id,m,label:'BPM '+(quick.bpm.find(p=>p.id===id)?.bpm??id)});
  for(const [id,m] of Object.entries(gjFxMidiMap))out.push({kind:'fx',id,m,label:'FX '+(quick.fx.find(p=>p.id===id)?.name??id)});
  for(const [id,m] of Object.entries(state.midiMap))out.push({kind:'action',id,m,label:MIDI_ACTIONS.find(a=>a.id===id)?.label??id});
  for(const [id,m] of Object.entries(state.padMidiOverrides)){
    const [b,p]=id.split(':').map(Number);
    out.push({kind:'pad',id,m,label:`BANK ${b+1} / PAT ${p+1}`});
  }
  for(const [id,m] of Object.entries(state.sampleMidiMap))out.push({kind:'sample',id,m,label:`SAMPLE ${Number(id)+1}`});
  return out.filter(x=>x.m);
}
function gjReservedMidi(m){
  if(m?.channel!==10)return null;
  if(m.type==='cc'&&m.number===0)return {kind:'control',id:'tempo',label:'BPM CONTROL'};
  if(m.type==='cc'&&m.number===32)return {kind:'control',id:'bank',label:'BANK CONTROL'};
  if(m.type==='note'&&m.number===8)return {kind:'action',id:'play',label:'PLAY / STOP'};
  if(m.type==='note'&&m.number===110)return {kind:'action',id:'restart',label:'RESTART'};
  return null;
}
function gjMidiConflictPrompt(message){
  const prompt=document.getElementById('gjPadMapPrompt');
  if(gjUnifiedMapActive&&prompt)prompt.textContent=message;
  else window.alert(message);
}
// The transport/top strip is protected; the latest ordinary assignment wins.
function gjIsProtectedMidiOwner(x){
  return !!x&&(x.kind==='control'||(x.kind==='action'&&['play','restart','bankPrev','bankNext','tap','tapTempo','bpm','bpmMinus','bpmPlus','bank','bankButton'].includes(x.id)));
}
function gjRemoveMidiOwner(x){
  if(x.kind==='pad')state.padMidiOverrides[x.id]=null;
  else delete ({bpm:gjBpmMidiMap,fx:gjFxMidiMap,action:state.midiMap,sample:state.sampleMidiMap})[x.kind][x.id];
}
function gjClaimMidi(m,kind,id){
  id=String(id);
  const target={kind,id};
  const others=gjExplicitMidiOwners().filter(x=>gjMidiSame(x.m,m)&&!(x.kind===kind&&x.id===id));
  const reserved=gjReservedMidi(m);
  const protectedConflict=(reserved&&!(reserved.kind===kind&&reserved.id===id)?reserved:null)||others.find(gjIsProtectedMidiOwner);
  // Never steal from the top strip, or let a top-strip assignment steal an existing mapping.
  const conflict=protectedConflict||(gjIsProtectedMidiOwner(target)?others[0]:null);
  if(conflict){gjMidiConflictPrompt(`MIDI USED: ${conflict.label} - PRESS ANOTHER`);return false;}
  const factory=[];
  for(let b=0;b<BANKS;b++)for(let p=0;p<PADS;p++){
    const key=gjPadKey(b,p);
    if(kind==='pad'&&id===key)continue;
    if(!Object.prototype.hasOwnProperty.call(state.padMidiOverrides,key)&&gjMidiSame(gjPadFactory(b,p),m))factory.push({kind:'pad',id:key,label:`BANK ${b+1} / PAT ${p+1}`});
  }
  if(gjIsProtectedMidiOwner(target)&&factory.length){gjMidiConflictPrompt(`MIDI USED: ${factory[0].label} - PRESS ANOTHER`);return false;}
  // Only mutate after all protected conflicts have been checked.
  for(const x of [...others,...factory])gjRemoveMidiOwner(x);
  if(others.some(x=>x.kind==='fx'))gjFxMidiSave();
  if(others.some(x=>x.kind==='bpm'))gjBpmMidiSave();
  // Callers persist the complete state and sync the native fast MIDI snapshot after assignment.
  return true;
}
function gjSampleMidiConflict(m){
  return !!m&&(!!gjReservedMidi(m)||gjExplicitMidiOwners().some(x=>x.kind!=='sample'&&gjMidiSame(x.m,m)));
}
function gjNormalizeMidiOwners(){
  // Imported legacy projects have no assignment timestamps; keep top controls first,
  // then the existing PERFORM/SAMPLE priority for historical duplicates only.
  let changed=false;
  const owners=gjExplicitMidiOwners().sort((a,b)=>Number(gjIsProtectedMidiOwner(b))-Number(gjIsProtectedMidiOwner(a)));
  const seen=[];
  for(const x of owners){
    const reserved=gjReservedMidi(x.m);
    if((reserved&&!(reserved.kind===x.kind&&reserved.id===x.id))||seen.some(m=>gjMidiSame(m,x.m))){
      gjRemoveMidiOwner(x);changed=true;continue;
    }
    seen.push(x.m);
  }
  // A removed custom transport mapping can reactivate its factory note.
  for(const x of gjExplicitMidiOwners()){
    const reserved=gjReservedMidi(x.m);
    if(reserved&&!(reserved.kind===x.kind&&reserved.id===x.id)){gjRemoveMidiOwner(x);changed=true;}
  }
  const active=gjExplicitMidiOwners().map(x=>x.m);
  for(let b=0;b<BANKS;b++)for(let p=0;p<PADS;p++){
    const id=gjPadKey(b,p),m=gjPadFactory(b,p);
    if(!Object.prototype.hasOwnProperty.call(state.padMidiOverrides,id)&&(gjReservedMidi(m)||active.some(x=>gjMidiSame(x,m)))){
      state.padMidiOverrides[id]=null;changed=true;
    }
  }
  if(changed){persist();gjFxMidiSave();gjBpmMidiSave();}
}
function gjSampleMidiChip(i){
  const m=state.sampleMidiMap[i];
  return `<span class="gj-sample-midi-chip">${m?`${m.type==='note'?'NOTE':'CC'} ${m.number} · CH ${m.channel}${gjSampleMidiConflict(m)?' · CONFLICT':''}`:'NO MIDI'}</span>${m?'<span class="gj-sample-midi-clear" role="button" aria-label="Clear MIDI mapping">×</span>':''}`;
}
function gjRenderSampleMapBar(){
  gjPadMapBanner();
}
function gjSampleMapSelect(target){
  const pad=target.closest?.('.sample-pad');if(!pad)return;
  const i=Number(pad.dataset.track);if(!Number.isInteger(i)||i<0||i>=TRACKS)return;
  if(target.closest('.gj-sample-midi-clear')){delete state.sampleMidiMap[i];if(gjSampleMapTarget===i)gjSampleMapTarget=null;persist();}
  else {gjSampleMapTarget=i;selectedTrack=i;}
  gjRenderSampleMapBar();renderSamples();gjSendFastMidiMap();
}
function gjSampleMapAssign(m){
  if(gjSampleMapTarget===null)return;
  if(!gjClaimMidi(m,'sample',gjSampleMapTarget))return;
  state.sampleMidiMap[gjSampleMapTarget]=m;gjSampleMapTarget=null;
  persist();gjRenderSampleMapBar();renderSamples();renderPatterns();renderQuick();renderMidi();gjSendFastMidiMap();
}
function sequenceTrackName(index){
  const track=state.tracks[index];
  if(!track)return TRACK_NAMES[index]||`S${index+1}`;
  const custom=typeof track.sampleName==='string'?track.sampleName.trim():'';
  if(custom)return custom;
  if(buffers[index])return sampleFileName(track);
  return TRACK_NAMES[index]||track.name||`S${index+1}`;
}
function refreshSequenceTrackNames(){
  document.querySelectorAll('[data-seq-preview]').forEach(button=>{
    const index=Number(button.dataset.seqPreview);
    if(!Number.isInteger(index)||index<0||index>=TRACKS)return;
    const name=sequenceTrackName(index);
    if(button.textContent!==name)button.textContent=name;
    button.setAttribute('aria-label',`Preview ${name}`);
  });
}
function renderSequence(){gjIOSSync();const p=activePattern(),firstBar=clamp(state.barPage,0,Math.floor((p.bars-1)/4)*4);state.barPage=firstBar;const shown=Math.min(4,p.bars-firstBar),count=shown*4,start=firstBar*4;$("#sequencer").style.setProperty('--steps',count);$("#sequencer").innerHTML=Array.from({length:Math.min(SEQ_PAGE_SIZE,TRACKS-state.trackPage*SEQ_PAGE_SIZE)},(_,row)=>{const t=state.trackPage*SEQ_PAGE_SIZE+row;return `<div class="seq-row" style="--steps:${count}"><button type="button" class="track-name seq-track-preview" data-seq-preview="${t}" title="Tap to preview sample" aria-label="Preview ${escapeHtml(sequenceTrackName(t))}" style="font:inherit;color:inherit;cursor:pointer;appearance:none;-webkit-appearance:none;min-width:0;min-height:0;width:100%;height:100%;overflow:hidden;overflow-wrap:anywhere;line-height:1.15;padding:3px;">${escapeHtml(sequenceTrackName(t))}</button>${Array.from({length:count},(_,k)=>{const s=start+k;return `<button class="step ${p.steps[t][s]?'on':''} ${p.doubleSteps[t][s]?'double':''}" data-track="${t}" data-step="${s}" data-vol="${p.stepVolumes?.[t]?.[s]??100}" title="Hold for step volume: ${p.stepVolumes?.[t]?.[s]??100}%" style="${p.steps[t][s]&& (p.stepVolumes?.[t]?.[s]??100)!==100?`opacity:${0.34+0.66*(p.stepVolumes[t][s]/100)}`:""}">${p.steps[t][s]&& (p.stepVolumes?.[t]?.[s]??100)!==100?`<span class="gj-step-volume-label">${p.stepVolumes[t][s]}%</span>`:""}</button>`}).join('')}</div>`}).join('');$("#tracksPage").value=state.trackPage;const last=firstBar+shown;$("#barsButton").textContent=shown===1?`BAR ${firstBar+1}/${p.bars}`:`${firstBar+1}-${last}/${p.bars} BARS`;if(GJ_IOS_NATIVE&&running)gjPaintNativePlayhead(gjLastNativeStep)}
// Per-bank PAD MIDI. An absent override is the factory Note/Channel mapping; null means unassigned.
// Factory Note 8 is reserved for PLAY/STOP. Bank 10 has no legacy factory MIDI note.
function gjPadKey(bank,pad){return `${bank}:${pad}`}
function gjPadFactory(bank,pad){
  if(bank<0||bank>=9||pad<0||pad>=PADS)return null;
  const index=bank*PADS+pad;
  return {type:'note',number:index<=6?index+1:index+2,channel:10};
}
function gjPadMidi(bank,pad){
  const key=gjPadKey(bank,pad);
  return Object.prototype.hasOwnProperty.call(state.padMidiOverrides,key)
    ?state.padMidiOverrides[key]:gjPadFactory(bank,pad);
}
function gjMidiSame(a,b){return !!a&&!!b&&a.type===b.type&&a.number===b.number&&a.channel===b.channel}
let gjPadMapMode=false,gjPadMapTarget=null,gjBpmMapTarget=null;
function gjPadChip(bank,pad){
  // Normal PERFORM view stays clean. Show MIDI values and X only after MIDI MAP > MAP PAD.
  if(!gjPadMapMode)return "";
  const mapping=gjPadMidi(bank,pad),factory=!Object.prototype.hasOwnProperty.call(state.padMidiOverrides,gjPadKey(bank,pad));
  // Always show the effective, saved Note/CC assignment. No long FACTORY prefix or ellipsis.
  // Missing assignment means the user explicitly cleared the mapping (null).
  const label=mapping?`${mapping.type==='note'?'N':'CC'}${Number(mapping.number)} CH${Number(mapping.channel)}`:'NO MIDI';
  return `<span class="gj-pad-midi-chip ${mapping?'':'gj-pad-midi-empty'}" aria-label="PAD MIDI mapping: ${escapeHtml(label)}">${escapeHtml(label)}</span>`+
    (mapping?`<span class="gj-pad-midi-x" data-pad-midi-clear="${pad}" role="button" tabindex="0" aria-label="Clear MIDI mapping PAD ${pad+1}" title="Remove MIDI mapping"></span>`:'');
}
function renderPatterns(){
  $("#patternPads").classList.toggle("gj-pad-map-mode",gjPadMapMode);
  $("#patternPads").innerHTML=state.banks[state.bank].map((p,i)=>{
    const g=state.bank*PADS+i;
    return `<button class="pattern-pad ${p.returnAfterPlay&&!gjPadMapMode?'gj-fill-return':''} ${g===state.active?'current':''} ${g===queued?'queued':''} ${gjPadMapMode&&gjPadMapTarget?.pad===i?'gj-pad-learn-active':''}" data-pad="${i}"><span class="gj-pad-title">${escapeHtml(p.name)}</span>${gjPadChip(state.bank,i)}</button>`;
  }).join('');
  gjPadMapBanner();
}
function gjRenderPadMidiPreview(){
  const host=document.querySelector('#gjPadFactoryPreview');
  if(!host)return;
  host.innerHTML=`<div class="gj-pad-preview-label">BANK ${state.bank+1} - CURRENT MIDI VALUES</div><div class="gj-pad-preview-grid">`+
    Array.from({length:PADS},(_,i)=>{
      const m=gjPadMidi(state.bank,i);
      const isFactory=!Object.prototype.hasOwnProperty.call(state.padMidiOverrides,gjPadKey(state.bank,i));
      const desc=m?`${m.type==='note'?'NOTE':'CC'} ${m.number} / CH ${m.channel}${isFactory?' - FACTORY':''}`:'NO MIDI';
      return `<div class="gj-pad-preview-item"><b>PAD ${i+1}</b><span>${escapeHtml(desc)}</span></div>`;
    }).join('')+'</div>';
}
function gjPadMapBanner(){
  let banner=document.getElementById('gjPadMapBanner');
  if(!banner){
    banner=document.createElement('div');banner.id='gjPadMapBanner';
    // Place the MIDI learn controls in the existing bottom footer between
    // AUDIO READY (left) and the menu button (right), rather than on the pads.
    const mapLayout=document.createElement('style');
    mapLayout.id='gjMidiMapFooterStyle';
    mapLayout.textContent=`
      .app.gj-midi-map-layout .brand-plaque { visibility: hidden !important; }
      #gjPadMapBanner {
        position: fixed; bottom: max(6px, env(safe-area-inset-bottom));
        left: 50%; transform: translateX(-50%);
        box-sizing: border-box;
        width: min(640px, calc(100vw - 220px));
        min-height: 40px; max-height: 49px;
        background: #101f29; border: 1px solid #3ee5ec;
        border-radius: 9px; padding: 4px 8px;
        z-index: 40; align-items: center; justify-content: space-between;
        gap: 8px; color: #f3fbff;
        font-size: clamp(10px, 1.9vmin, 14px); font-weight: 700;
        box-shadow: 0 3px 10px #000a;
      }
      #gjPadMapPrompt { flex: 1; min-width: 0; overflow-wrap: anywhere; }
      #gjPadMapBanner > button { flex-shrink: 0; min-height: 30px;
        padding: 3px 9px; font-size: 11px; }
      @media (orientation: portrait) and (max-width: 600px) {
        #gjPadMapBanner { width: calc(100vw - 180px);
          font-size: 10px; padding: 3px 5px; gap: 4px; }
        #gjPadMapBanner > button { min-height: 28px; padding: 2px 5px; font-size: 10px; }
      }`;
    document.head.appendChild(mapLayout);
    banner.style.display='flex';
    const prompt=document.createElement('span');prompt.id='gjPadMapPrompt';
    Object.assign(prompt.style,{flex:'1',minWidth:'0',overflowWrap:'anywhere'});
    banner.appendChild(prompt);
    const done=document.createElement('button');done.type='button';done.textContent='DONE';done.onclick=gjEndPadMap;
    Object.assign(done.style,{flexShrink:'0',minHeight:'32px',padding:'3px 13px',fontSize:'12px'});
    banner.appendChild(done);document.body.appendChild(banner);
  }
  document.querySelector('.app')?.classList.toggle('gj-midi-map-layout',gjUnifiedMapActive);
  banner.style.display=gjUnifiedMapActive?'flex':'none';
  if(gjSampleMapMode)banner.querySelector('#gjPadMapPrompt').textContent=gjSampleMapTarget===null?'MIDI MAP: TAP A SAMPLE':`T${gjSampleMapTarget+1}: PRESS MIDI NOTE / CC`;
  else if(gjPadMapMode)banner.querySelector('#gjPadMapPrompt').textContent=gjPadMapTarget
    ?`BANK ${gjPadMapTarget.bank+1} / PAD ${gjPadMapTarget.pad+1}: PRESS MIDI NOTE / CC`
    :gjBpmMapTarget ? 'BPM: PRESS MIDI NOTE / CC'
    :gjFxMapTarget ? 'FX: PRESS MIDI NOTE / CC'
    :'MIDI MAP: TAP A PAD, FX OR BPM TO LEARN';
}
function gjStartPadMap(){
  if(projectBusy)return;
  // Shared MIDI MAP entry: keep the current SAMPLE or PERFORM page.
  const target=page==='sample'?'sample':'perform';
  gjUnifiedMapActive=true;gjSampleMapMode=target==='sample';gjPadMapMode=gjFxMapMode=target==='perform';
  gjSampleMapTarget=gjPadMapTarget=gjFxMapTarget=gjBpmMapTarget=null;midiLearning=null;
  const modal=$('#midiDialog');if(modal?.open)modal.close();
  const fxBanner=document.getElementById('gjFxMapBanner');if(fxBanner)fxBanner.style.display='none';
  if(page!==target)setPage(target);else {renderSamples();renderPatterns();renderQuick();}
  gjPadMapBanner();gjSendFastMidiMap();
}
function gjEndPadMap(){
  gjUnifiedMapActive=false;gjSampleMapMode=gjPadMapMode=gjFxMapMode=false;
  gjSampleMapTarget=gjPadMapTarget=gjFxMapTarget=gjBpmMapTarget=null;
  gjSendFastMidiMap();gjPadMapBanner();gjFxMapBanner();renderSamples();renderPatterns();renderQuick();renderMidi();
}
function gjUnmapPad(bank,pad){
  state.padMidiOverrides[gjPadKey(bank,pad)]=null;
  if(gjPadMapTarget?.bank===bank&&gjPadMapTarget?.pad===pad)gjPadMapTarget=null;
  persist();renderPatterns();renderMidi();
}
function gjAssignPadMidi(m){
  if(!gjPadMapTarget)return;
  const {bank,pad}=gjPadMapTarget;
  if(!gjClaimMidi(m,'pad',gjPadKey(bank,pad)))return;
  state.padMidiOverrides[gjPadKey(bank,pad)]=m;
  gjPadMapTarget=null;persist();renderPatterns();renderMidi();renderQuick();gjSendFastMidiMap();
}

function renderBanks(){const seq=page==='sequence';$("#bankTitle").textContent=seq?'SELECT BANK / BANK BPM':'SELECT BANK';$("#bankSettings").hidden=!seq;$("#bankGrid").innerHTML=Array.from({length:10},(_,i)=>`<button type="button" class="${i===state.bank?'active':''}" data-bank="${i}">BANK ${i+1}</button>`).join('');$("#bankBpmToggle").textContent=`BPM ${state.bankBpmOn[state.bank]?'ON':'OFF'}`;$("#bankBpmToggle").classList.toggle('off',!state.bankBpmOn[state.bank]);$("#bankBpmValue").textContent=`${state.bankBpm[state.bank]} BPM`;$("#bankBpmValue").disabled=!state.bankBpmOn[state.bank]}
function renderPadBpm(){const base=state.bank*PADS;$("#padBpmTitle").textContent=`BANK ${state.bank+1} / SELECT PAD`;$("#padBpmGrid").innerHTML=state.banks[state.bank].map((p,i)=>`<button type="button" data-bpm-pad="${i}" class="${base+i===state.active?'active':''}">${escapeHtml(p.name)}</button>`).join('');const p=activePattern();$("#padBpmToggle").textContent=`BPM ${p.bpmOn?'ON':'OFF'}`;$("#padBpmToggle").classList.toggle('off',!p.bpmOn);$("#padBpmValue").textContent=`${p.bpm} BPM`;$("#padBpmValue").disabled=!p.bpmOn}
const mixerSizeObserver=new ResizeObserver(([entry])=>{
  if(entry.contentRect.height>0){
    $('#mixerChannels').style.setProperty('--fader-length',entry.contentRect.height+'px');
  }
});
const mixerLevel=value=>`${(value-1)*100/99}%`;
function renderMixer(){
  const start=mixerPage*MIXER_PAGE_SIZE;
  $('#mixerTracksPage').value=mixerPage;
  const tracks=state.tracks.slice(start,start+MIXER_PAGE_SIZE).map((track,offset)=>{
    const index=start+offset;
    // Use exactly the same custom name / file name as SAMPLE; keep a slot ID for empty channels.
    const name=(buffers[index]||track.sampleName)?sampleDisplayName(track):(SHORT_NAMES[index]||TRACK_NAMES[index]);
    return {name,label:name,value:track.vol,index};
  });
  tracks.push({name:'MST',label:'MASTER',value:state.master,index:TRACKS});
  $('#mixerChannels').innerHTML=tracks.map(({name,label,value,index})=>`
    <label class="channel ${index===TRACKS?'master':''}" style="--level:${mixerLevel(value)}">
      <output for="mixer-fader-${index}">${value}%</output>
      <span class="fader-slot">
        <span class="fader-rail" aria-hidden="true"></span>
        <input id="mixer-fader-${index}" class="mixer-fader" type="range" min="1" max="100" step="1"
          value="${value}" data-mix="${index}" aria-label="${escapeHtml(label)}" aria-orientation="vertical">
      </span>
      <span class="channel-name" title="${escapeHtml(label)}">${escapeHtml(name)}</span>
    </label>`).join('');
  mixerSizeObserver.disconnect();
  mixerSizeObserver.observe($('#mixerChannels .fader-slot'));
}
function renderAll(save=true){renderTop();renderSamples();renderSequence();renderPatterns();renderBanks();renderPadBpm();if(save)persist();gjIOSSync()}

let remoteRenderPending=false, remoteSaveTimer=null;
function flushRemoteSave(){
  if(remoteSaveTimer===null)return;
  clearTimeout(remoteSaveTimer);
  remoteSaveTimer=null;
  if(!projectBusy)persist();
}
window.addEventListener('pagehide',flushRemoteSave);
function renderRemotePattern(){gjIOSSync();
  renderTop();
  renderPatterns();
  if(!remoteRenderPending){
    remoteRenderPending=true;
    requestAnimationFrame(()=>{remoteRenderPending=false;renderSequence();renderBanks();renderPadBpm()});
  }
  clearTimeout(remoteSaveTimer);
  remoteSaveTimer=setTimeout(flushRemoteSave,250);
}
function selectPattern(local,bank=state.bank,remote=false){const bankChanged=bank!==state.bank;state.bank=bank;const bankTempo=bankChanged&&state.bankBpmOn[bank];if(bankTempo)state.bpm=state.bankBpm[bank];const global=bank*PADS+local;if(running){
  queued=global;
  if(GJ_IOS_NATIVE)gjIOSMessage("selectPattern",{index:global});
  else if(state.padChangeMode==='immediate'&&ctx){
    transportEpoch++;cancelFutureHits(ctx.currentTime);queued=null;
    gjWebSwitchPad(global,true);nextTime=ctx.currentTime;schedule();
  }else gjWebQueuedMode=state.padChangeMode;
}else{state.active=global;gjWebReturnPad=null;if(GJ_IOS_NATIVE)gjIOSMessage("selectPattern",{index:global});const p=activePattern();if(!bankTempo&&p.bpmOn)state.bpm=p.bpm;state.barPage=0;queued=null}if(remote)renderRemotePattern();else renderAll()}
function selectBank(bank){const same=bank===state.bank;state.bank=bank;if(state.bankBpmOn[bank])state.bpm=state.bankBpm[bank];if(page==='sequence'&&same){renderPadBpm();$("#bankDialog").close();$("#padBpmDialog").showModal();return}if(!running){state.active=bank*PADS;const p=activePattern();if(!state.bankBpmOn[bank]&&p.bpmOn)state.bpm=p.bpm;state.barPage=0;queued=null}renderAll();if(page==='perform')$("#bankDialog").close()}
function changeBpm(delta){gjCancelDeferredTempo();state.bpm=clamp(state.bpm+delta,50,200);if(page==='sequence'&&activePattern().bpmOn)activePattern().bpm=state.bpm;renderAll()}
let lastTempoTap=null;
const tempoTapIntervals=[];
function tapTempo(time){
  const interval=lastTempoTap===null?Infinity:time-lastTempoTap;
  if(interval<300)return;
  lastTempoTap=time;
  if(interval>1200){tempoTapIntervals.length=0;return}
  tempoTapIntervals.push(interval);
  if(tempoTapIntervals.length>4)tempoTapIntervals.shift();
  const bpm=Math.round(60000*tempoTapIntervals.length/tempoTapIntervals.reduce((sum,ms)=>sum+ms,0));
  if(bpm!==state.bpm)changeBpm(bpm-state.bpm);
}
function adjustSound(kind,delta){const t=state.tracks[selectedTrack];if(kind==='vol')t.vol=clamp(t.vol+delta,1,100);else t.pitch=clamp(t.pitch+delta,-12,12);persist();gjIOSSync();renderSamples();if(!GJ_IOS_NATIVE)playTrack(selectedTrack,0,true)}

function openNumber(title,value,suffix,callback){numberAction=callback;numberValue=value;numberFresh=true;$("#numberTitle").textContent=title;$("#numberDisplay").dataset.suffix=suffix;renderNumber();$("#numberDialog").showModal()}
function renderNumber(){$("#numberDisplay").textContent=`${numberValue}${$("#numberDisplay").dataset.suffix||''}`}
function numberKey(k){if(k==='DEL'){numberFresh=false;numberValue=Math.floor(numberValue/10)}else{const n=numberFresh?+k:numberValue*10+(+k);numberFresh=false;if(n<=200)numberValue=n}renderNumber()}
function openBpm(mode,slot=-1){let title='ENTER BPM (50-200)',value=state.bpm,cb=v=>{if(mode==='bank'){state.bankBpm[state.bank]=v;if(!running&&Math.floor(state.active/PADS)===state.bank&&!activePattern().bpmOn)state.bpm=v}else{gjCancelDeferredTempo();state.bpm=v;if(mode==='live'&&page==='sequence'&&activePattern().bpmOn)activePattern().bpm=v;else if(mode==='pad')activePattern().bpm=v;else if(mode==='slot')state.performBpm[slot]=v}renderAll()};if(mode==='bank'){title='SET BANK BPM (50-200)';value=state.bankBpm[state.bank]}if(mode==='slot'){title='SET BPM SLOT (50-200)';value=state.performBpm[slot]}openNumber(title,value,' BPM',cb)}

function renderPerformBpm(){$("#performBpmGrid").innerHTML=state.performBpm.map((v,i)=>`<button type="button" data-bpm-slot="${i}" class="${v===state.bpm?'active':''}">${v} BPM</button>`).join('')}
function applyBpmSlot(i){gjCancelDeferredTempo();state.bpm=state.performBpm[i];persist();renderAll();$("#performBpmDialog").close()}

// iOS WKWebView has no navigator.requestMIDIAccess. Use the CoreMIDI bridge.
const GJ_IOS_MIDI = !!window.webkit?.messageHandlers?.gjMidi;
let nativeMidiSources=0;
function gjNativeMidiSend(action){
  if(GJ_IOS_MIDI)window.webkit.messageHandlers.gjMidi.postMessage({action});
}
window.gjReceiveNativeMidi=function(event){
  if(!event)return;
  if(event.kind==='message'&&Array.isArray(event.data)){
    onMidi({data:event.data});
    return;
  }
  if(event.kind==='error'){
    $('#midiStatus').textContent=String(event.message||'NATIVE MIDI ERROR');
    return;
  }
  if(event.kind==='status'){
    nativeMidiSources=Number(event.count)||0;
    controllerOnline=nativeMidiSources>0;
    updateControllerStatus();
    const names=Array.isArray(event.names)?event.names:[];
    $('#midiStatus').textContent=nativeMidiSources
      ?`CONNECTED: ${nativeMidiSources} MIDI INPUT(S) - ${names.join(', ')}`
      :'NO MIDI INPUT - TAP CONNECT MIDI';
  }
};

// FX-only MIDI Learn workflow: MIDI MAP -> FX LEARN MODE -> PERFORM -> tap FX -> press controller.
// Stored by the FX's persistent ID, not its screen position; no changes to SAMPLE/PATTERN MIDI maps.
const gjFxMidiStorage='gjSamplerFXMidiMapV1';
let gjFxMidiMap={};
try { const saved=JSON.parse(localStorage.getItem(gjFxMidiStorage)||'{}');
  if(saved&&typeof saved==='object'&&!Array.isArray(saved))gjFxMidiMap=saved;
} catch {}
let gjFxMapMode=false,gjFxMapTarget=null;
const gjFxMidiSave=()=>localStorage.setItem(gjFxMidiStorage,JSON.stringify(gjFxMidiMap));
function gjFxMidiLabel(m){return m?`${m.type.toUpperCase()} ${m.number} - CH ${m.channel}`:'NOT ASSIGNED';}
function gjFxMapBanner(){
  let banner=document.getElementById('gjFxMapBanner');
  if(!banner){
    banner=document.createElement('div');banner.id='gjFxMapBanner';
    Object.assign(banner.style,{position:'fixed',left:'50%',bottom:'max(7px, env(safe-area-inset-bottom))',transform:'translateX(-50%)',
      zIndex:'9',background:'#09141deb',border:'1px solid #20d6e8',borderRadius:'10px',
      color:'#b9f5ff',padding:'3px 5px',fontSize:'10px',textAlign:'center',
      maxWidth:'calc(100vw - 180px)',minHeight:'38px',boxShadow:'0 2px 12px #000b',display:'flex',gap:'5px',alignItems:'center',justifyContent:'center'});
    const label=document.createElement('span');label.id='gjFxMapPrompt';banner.appendChild(label);
    const exit=document.createElement('button');exit.type='button';exit.textContent='DONE';
    Object.assign(exit.style,{padding:'3px 5px',fontSize:'10px',minHeight:'29px'});
    exit.onclick=()=>gjExitFxMapMode();banner.appendChild(exit);document.body.appendChild(banner);
  }
  banner.style.display=gjFxMapMode&&!gjPadMapMode?'flex':'none';
  if(gjFxMapMode){
    const target=gjFxMapTarget&&typeof quick!=='undefined'?quick.fx.find(x=>x.id===gjFxMapTarget):null;
    banner.querySelector('#gjFxMapPrompt').textContent=target
      ?`FX: PRESS MIDI BUTTON`
      :'MAP FX: TAP FX';
  }
}
function gjExitFxMapMode(){gjEndPadMap();}
function gjStartFxMapMode(){gjStartPadMap();}
function gjSelectFxForMidi(p){
  if(!gjFxMapMode||!p?.id)return false;
  gjFxMapTarget=p.id;gjPadMapTarget=null;gjBpmMapTarget=null;gjFxMapBanner();gjPadMapBanner();renderPatterns();renderQuick();return true;
}
function gjFxMidiAssign(m){
  const id=gjFxMapTarget;if(!id)return false;
  if(!gjClaimMidi(m,'fx',id))return false;
  gjFxMidiMap[id]=m;gjFxMidiSave();persist();gjFxMapTarget=null;gjFxMapBanner();gjPadMapBanner();renderQuick();renderMidi();renderPatterns();gjSendFastMidiMap();
  return true;
}
function gjFxMidiRun(m){
  for(const [id,x] of Object.entries(gjFxMidiMap)){
    if(x?.type===m.type&&x.number===m.number&&x.channel===m.channel){
      const p=quick.fx.find(v=>v.id===id);
      if(p)playQuickFx(p);
      return true;
    }
  }
  return false;
}
function gjRenderFxMidiMaps(){
  const list=$('#gjFxMidiMappings');if(!list)return;
  list.innerHTML=quick.fx.map((p,i)=>`<div class="midi-row"><b>FX ${i+1}: ${escapeHtml(safeQuickLabel(p.name,'fx',i))}</b>`+
    `<span class="midi-value">${escapeHtml(gjFxMidiLabel(gjFxMidiMap[p.id]))}</span>`+
    `<button type="button" data-fx-midi-clear="${escapeHtml(p.id)}">CLEAR</button></div>`).join('')||
    '<p>NO FX BUTTONS YET - ADD AN FX ON THE MAIN SCREEN</p>';
}
const MIDI_ACTIONS=[...TRACK_NAMES.map((n,i)=>({id:`sample${i}`,label:`SAMPLE ${i+1} - ${n}`})),...Array.from({length:PADS},(_,i)=>({id:`pattern${i}`,label:`PAD ${i+1}`})),{id:'play',label:'PLAY / STOP'},{id:'restart',label:'RESTART BAR 1'},{id:'bankPrev',label:'PREVIOUS BANK'},{id:'bankNext',label:'NEXT BANK'}];
function midiMapText(m,id){if(m)return `${m.type.toUpperCase()} ${m.number} - CH ${m.channel}`;if(id==='play')return 'NOTE 8 - CH 10 (PLAY / STOP)';if(id.startsWith('pattern'))return `P${+id.slice(7)+1} - BANK 1-9 - CH 10`;return 'NOT ASSIGNED'}
function renderMidi(){$("#midiMappings").innerHTML=MIDI_ACTIONS.map(a=>`<div class="midi-row"><b>${a.label}</b><span class="midi-value">${midiMapText(state.midiMap[a.id],a.id)}</span><button type="button" data-learn="${a.id}">${midiLearning===a.id?'WAITING...':'LEARN'}</button></div>`).join('');gjRenderFxMidiMaps();gjRenderPadMidiPreview()}
function runMidi(id){if(id.startsWith('sample'))playTrack(+id.slice(6),0,true);else if(id.startsWith('pattern'))selectPattern(+id.slice(7));else if(id==='play')toggleTransport();else if(id==='restart')restart();else if(id==='bankPrev')selectBank((state.bank+9)%10);else if(id==='bankNext')selectBank((state.bank+1)%10)}
let midiTempoSaveTimer;
function onMidi(e){
  const [st,n,v]=e.data;
  const type=(st&0xf0)===0x90&&v>0?'note':(st&0xf0)===0xb0&&v>0?'cc':null;
  const m=type?{type,number:n,channel:(st&15)+1}:null;
  if(gjSampleMapMode){if(m&&gjSampleMapTarget!==null)gjSampleMapAssign(m);return;}
  if(m&&!gjPadMapMode&&!gjFxMapMode&&!midiLearning){
    for(const [i,x] of Object.entries(state.sampleMidiMap))if(gjMidiSame(x,m)&&!gjSampleMidiConflict(m)){playTrack(Number(i),0,true);return;}
  }
  // Learning takes priority over preset CC 0/32 and NOTE 8, so FX can be mapped freely.
  if(m&&gjBpmMapTarget&&gjPadMapMode){gjBpmMidiAssign(m);return;}
  if(m&&gjPadMapMode&&gjPadMapTarget){gjAssignPadMidi(m);return;}
  if(m&&gjFxMapMode&&gjFxMapTarget){gjFxMidiAssign(m);return;}
  // While mapping, do not play any other PAD or FX from MIDI input.
  if(gjPadMapMode||gjFxMapMode)return;
  if(m&&midiLearning){
    if(!gjClaimMidi(m,'action',midiLearning))return;
    state.midiMap[midiLearning]=m;midiLearning=null;persist();renderMidi();renderPatterns();renderQuick();gjSendFastMidiMap();return;}
  // While picking an FX, never trigger an existing mapping by accident.
  if(gjFxMapMode)return;
  if(m&&gjBpmMidiRun(m))return;
  if(m&&gjFxMidiRun(m))return;
  if(m)for(const [id,x] of Object.entries(state.midiMap))if(gjMidiSame(x,m)){runMidi(id);return;}
  // PAD mappings take priority over factory fallback; do not send mapped notes twice.
  if(m){for(let b=0;b<BANKS;b++)for(let i=0;i<PADS;i++)if(gjMidiSame(gjPadMidi(b,i),m)){selectPattern(i,b,true);return;}}
  if((st&0xf0)===0xb0&&v===0&&gjExplicitMidiOwners().some(x=>gjMidiSame(x.m,{type:'cc',number:n,channel:(st&15)+1})))return;
  if(st===0xB9&&n===32&&Number.isInteger(v)&&v>=0&&v<9){
    if(v!==state.bank)selectBank(v);
    return;
  }
  if(st===0xB9&&n===0&&Number.isInteger(v)&&v>=0&&v<=127){
    const bpm=50+Math.round(v*150/127);
    if(bpm!==state.bpm||gjPendingTempo!==null){gjCancelDeferredTempo();state.bpm=bpm;renderTop();clearTimeout(midiTempoSaveTimer);midiTempoSaveTimer=setTimeout(persist,200)}
    return;
  }
  if(!type)return;
  if(type!=='note'||m.channel!==10)return;
  if(n===8){if(!state.midiMap.play)toggleTransport();return}
  if(n===110){if(!state.midiMap.restart)restart();return}
  if(!Number.isInteger(n)||n<1||n>9*PADS+1)return;
  const index=n-(n>8?2:1),local=index%PADS;
  const b=Math.floor(index/PADS);
  if(!state.midiMap[`pattern${local}`]&&gjMidiSame(gjPadMidi(b,local),m))selectPattern(local,b,true);
}
function midiInputs(access){
  const inputs=access&&access.inputs,ports=[];
  const add=p=>{if(p&&typeof p==='object'&&!ports.includes(p))ports.push(p)};
  if(!inputs)return ports;
  if(typeof inputs==='function'){Array.from(inputs.call(access)||[]).forEach(add);return ports}
  if(typeof inputs.forEach==='function')inputs.forEach(add);
  else if(typeof inputs.values==='function')Array.from(inputs.values()).forEach(add);
  else if(Array.isArray(inputs)||typeof inputs.length==='number')Array.from(inputs).forEach(add);
  else Object.keys(inputs).forEach(k=>add(inputs[k]));
  return ports.filter(p=>p.state!=='disconnected');
}
function bindMidiInputs(){
  const ports=midiInputs(midiAccess);
  controllerOnline=ports.length>0;
  updateControllerStatus();
  ports.forEach(input=>{
    input.onmidimessage=onMidi;
    if(typeof input.open==='function')Promise.resolve(input.open()).catch(error=>{
      $('#midiStatus').textContent=`MIDI OPEN FAILED: ${error.message||error.name||error}`;
    });
  });
  $('#midiStatus').textContent=ports.length?`CONNECTED: ${ports.length} DEVICE(S) - ${ports.map(p=>p.name||'MIDI Input').join(', ')}`:'NO MIDI DEVICES FOUND - PAIR BLUETOOTH MIDI AND RETRY';
  return ports.length>0;
}
let midiConnectPending=null;
function connectMidi(){
  if(!midiConnectPending)midiConnectPending=requestMidiConnection().finally(()=>{midiConnectPending=null});
  return midiConnectPending;
}
async function requestMidiConnection(){
  if(GJ_IOS_MIDI){
    $('#midiStatus').textContent=nativeMidiSources
      ?'CONNECTED - CHECKING MIDI DEVICES'
      :'SCANNING BLUETOOTH MIDI...';
    gjNativeMidiSend('pair');
    return nativeMidiSources>0;
  }
  if(typeof navigator.requestMIDIAccess!=='function'){controllerOnline=false;updateControllerStatus();$('#midiStatus').textContent='WEB MIDI NOT AVAILABLE IN THIS WEBVIEW. USE MIDI BRIDGE / WEB MIDI BROWSER';return false}
  $('#midiStatus').textContent='CONNECTING MIDI...';
  try{
    // Explicit options also support iOS Web MIDI bridges which expect an
    // options object. SysEx is unnecessary for CC/Note mapping.
    midiAccess=await navigator.requestMIDIAccess({sysex:false});
  }catch(error){
    controllerOnline=false;updateControllerStatus();
    midiLearning=null;renderMidi();
    $('#midiStatus').textContent=`MIDI CONNECTION FAILED: ${error.name||'Error'} - ${error.message||String(error)}`;
    return false;
  }
  try{midiAccess.onstatechange=bindMidiInputs;return bindMidiInputs()}
  catch(error){$('#midiStatus').textContent=`MIDI DEVICE READ FAILED: ${error.message||error}`;return false}
}
async function learnMidi(action){
  if(GJ_IOS_MIDI){
    midiLearning=action;renderMidi();gjSendFastMidiMap();
    $('#midiStatus').textContent='MIDI LEARN - PRESS A BUTTON ON YOUR CONTROLLER';
    if(!nativeMidiSources)$('#midiStatus').textContent='PAIR OR CONNECT A MIDI DEVICE FIRST, THEN PRESS LEARN';
    return;
  }
  if(!midiAccess||!midiInputs(midiAccess).length){if(!await connectMidi())return}
  midiLearning=action;renderMidi();gjSendFastMidiMap();
  $('#midiStatus').textContent='MIDI LEARN READY - PRESS A BUTTON ON YOUR CONTROLLER';
}

const dbp=new Promise((resolve,reject)=>{const r=indexedDB.open('gj-web-sampler',1);r.onupgradeneeded=()=>r.result.createObjectStore('sounds');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
async function dbGet(k){const db=await dbp;return new Promise((res,rej)=>{const r=db.transaction('sounds').objectStore('sounds').get(k);r.onsuccess=()=>res(r.result||null);r.onerror=()=>rej(r.error)})}
async function dbPut(k,v){const db=await dbp;return new Promise((res,rej)=>{const tx=db.transaction('sounds','readwrite');tx.objectStore('sounds').put(v,k);tx.oncomplete=res;tx.onerror=()=>rej(tx.error)})}
async function gjDbDelete(k){const db=await dbp;return new Promise((resolve,reject)=>{const tx=db.transaction('sounds','readwrite');tx.objectStore('sounds').delete(k);tx.oncomplete=()=>resolve();tx.onabort=tx.onerror=()=>reject(tx.error||new Error('Delete failed'));});}
const gjOldDbPut=dbPut;dbPut=async function(k,v){await gjOldDbPut(k,v);if(GJ_IOS_NATIVE&&Number.isInteger(k)&&k>=0&&k<TRACKS&&v)await gjIOSUpload(k,v);};
async function dbReplaceAll(values){const db=await dbp;return new Promise((res,rej)=>{const tx=db.transaction('sounds','readwrite'),store=tx.objectStore('sounds');values.forEach((v,i)=>v?store.put(v,i):store.delete(i));tx.oncomplete=res;tx.onabort=tx.onerror=()=>rej(tx.error||new Error('Could not save audio'))})}
const gjOldDbReplaceAll=dbReplaceAll;dbReplaceAll=async function(values){await gjOldDbReplaceAll(values);if(GJ_IOS_NATIVE)for(let t=0;t<TRACKS;t++){if(values[t])await gjIOSUpload(t,values[t]);else gjIOSMessage('chunk',{track:t,base64:'',first:true,last:true});}};
function bytesToBase64(buf){const b=new Uint8Array(buf);let x='';for(let i=0;i<b.length;i+=32768)x+=String.fromCharCode(...b.subarray(i,i+32768));return btoa(x)}
function base64ToBlob(data,type){const x=atob(data),b=new Uint8Array(x.length);for(let i=0;i<x.length;i++)b[i]=x.charCodeAt(i);return new Blob([b],{type:type||'audio/wav'})}
function projectStatus(x,bad=false){$("#projectStatus").textContent=x;$("#projectStatus").style.color=bad?'#ff92aa':''}
// v1.0.8: use a real modal <dialog>. A z-index overlay cannot appear above
// the native HTML top layer occupied by the existing PROJECT <dialog>.
let gjProjectProgressVisible=false;
function gjProjectProgress(percent,description,heading){
  let dialog=document.getElementById('gjProjectProgressOverlay');
  if(!dialog){
    const css=document.createElement('style');css.id='gjProjectProgressStyle';
    css.textContent=`#gjProjectProgressOverlay{position:fixed;inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;border:0;padding:18px;box-sizing:border-box;background:rgba(0,0,0,.76);color:#fff;align-items:center;justify-content:center;overflow:auto}#gjProjectProgressOverlay[open]{display:flex}#gjProjectProgressOverlay::backdrop{background:rgba(0,0,0,.35)}#gjProjectProgressPanel{width:min(440px,94vw);padding:23px;border-radius:16px;border:1px solid #526575;background:#17222e;color:#fff;box-shadow:0 12px 40px #0009;font:600 15px -apple-system,BlinkMacSystemFont,sans-serif;box-sizing:border-box}#gjProjectProgressTitle{text-align:center;font-size:19px;margin-bottom:14px}#gjProjectProgressPercent{text-align:center;font-size:30px;font-variant-numeric:tabular-nums;margin:6px 0 12px}#gjProjectProgressRail{height:13px;border-radius:10px;background:#394653;overflow:hidden}#gjProjectProgressBar{width:0%;height:100%;background:linear-gradient(90deg,#00cfd9,#54ebad);transition:width .12s ease}`;
    document.head.appendChild(css);
    dialog=document.createElement('dialog');dialog.id='gjProjectProgressOverlay';
    dialog.setAttribute('aria-label','Project file progress');
    dialog.innerHTML='<div id="gjProjectProgressPanel"><div id="gjProjectProgressTitle"></div><div id="gjProjectProgressPercent"></div><div id="gjProjectProgressRail"><div id="gjProjectProgressBar"></div></div></div>';
    dialog.addEventListener('cancel',e=>e.preventDefault());
    document.body.appendChild(dialog);
  }
  const n=Math.max(0,Math.min(100,Math.round(Number(percent)||0)));
  document.getElementById('gjProjectProgressTitle').textContent=heading||'PROJECT';
  document.getElementById('gjProjectProgressPercent').textContent=n+'%';
  document.getElementById('gjProjectProgressBar').style.width=n+'%';
  if(!dialog.open)dialog.showModal();
  gjProjectProgressVisible=true;
}
function gjProjectProgressHide(){
  const dialog=document.getElementById('gjProjectProgressOverlay');
  if(dialog?.open)dialog.close();
  gjProjectProgressVisible=false;
}
// Yield twice to let WebKit paint the modal before heavy base64/JSON work.
function gjProjectPaint(){return new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(resolve,0))));}

// On iOS, WKWebView cannot reliably download blob: URLs to Files.
// Stream the existing JSON project format into the native document exporter.
const GJ_PROJECT_BRIDGE = !!window.webkit?.messageHandlers?.gjProject;
window.gjProjectExportResult = function(event) {
  if (!event || !event.kind) return;
  if (event.kind === 'saved') {gjProjectProgressHide();projectStatus('Project saved successfully');}
  else if (event.kind === 'cancelled') {gjProjectProgressHide();projectStatus('Save cancelled');}
  else if (event.kind === 'ready') {gjProjectProgressHide();projectStatus('Choose a save location in Files (Files)');}
  else if (event.kind === 'error') {gjProjectProgressHide();projectStatus('EXPORT failed: ' + (event.message || 'Unknown error'), true);}
};
async function gjExportToFiles(json, filename) {
  const bridge = window.webkit.messageHandlers.gjProject;
  const bytes = new TextEncoder().encode(json);
  const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  // Never submit one giant WebKit message: send bounded binary-safe chunks.
  bridge.postMessage({action:'begin', id, filename, size:bytes.length});
  const size = 24 * 1024;
  for (let offset=0; offset<bytes.length; offset+=size) {
    const part=bytes.subarray(offset,Math.min(offset+size,bytes.length));
    let binary='';
    for(let i=0;i<part.length;i++)binary+=String.fromCharCode(part[i]);
    bridge.postMessage({action:'chunk', id, data:btoa(binary)});
    gjProjectProgress(83+16*(offset+part.length)/Math.max(1,bytes.length),'เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเน€เธโ€ฆเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเน€เธโ€ฆเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเธขย Files...','EXPORT PROJECT');
    if((offset/size)%30===29)await new Promise(r=>setTimeout(r,0));
  }
  bridge.postMessage({action:'finish', id});
}
// v1.0.6: Export the PERFORM FX audio together with FX/BPM shortcut settings.
async function gjExportFxFile(p){
  const fallback=await dbGet(quickBlob(p.id));
  if(GJ_IOS_FX){
    const status=await gjFxRequest('fxHas',{id:p.id});
    if(status.exists){
      const chunks=[];let offset=0,total=status.bytes;
      if(total>128*1024*1024)throw Error('FX file too large: '+(p.name||p.id));
      while(offset<total){
        const r=await gjFxRequest('fxExportChunk',{id:p.id,offset},60000);
        if(!r.bytes||!r.data||r.total!==total)throw Error('FX export incomplete: '+(p.name||p.id));
        chunks.push(r.data);offset+=r.bytes;
      }
      // Native chunks are multiples of 3 bytes, so base64 segments can be concatenated.
      return {id:p.id,name:p.file||rNameFromFX(p),type:fallback?.type||'application/octet-stream',data:chunks.join('')};
    }
  }
  if(fallback instanceof Blob&&fallback.size){
    return {id:p.id,name:p.file||rNameFromFX(p),type:fallback.type||'application/octet-stream',data:bytesToBase64(await fallback.arrayBuffer())};
  }
  throw Error('FX audio missing: '+(p.name||p.file||p.id));
}
function rNameFromFX(p){return (p.name||'FX')+'.wav'}
async function gjImportFxData(p){
  const audio=p.fxSounds||[];
  if(!Array.isArray(audio))throw Error('Invalid FX audio list');
  const byId=new Map(audio.map(x=>[x.id,x]));
  for(const [fxIndex,fx] of p.perform.fx.entries()){
    gjProjectProgress(57+25*fxIndex/Math.max(1,p.perform.fx.length),`เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเน€เธโ€ฆเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเนยเธเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธโ€ FX ${fxIndex+1}/${p.perform.fx.length}`,'IMPORT PROJECT');
    await gjProjectPaint();
    const item=byId.get(fx.id);
    if(!item?.data)throw Error('FX audio missing in project: '+(fx.name||fx.id));
    const blob=base64ToBlob(item.data,item.type||'application/octet-stream');
    if(!blob.size||blob.size>128*1024*1024)throw Error('Invalid FX audio size: '+(fx.name||fx.id));
    if(GJ_IOS_FX){
      await gjFxSaveFileNative(fx.id,new File([blob],item.name||fx.file||'fx.wav',{type:blob.type}));
      await gjFxRequest('fxMetaSave',{id:fx.id,meta:fx});
    }
    await dbPut(quickBlob(fx.id),blob);
    quickBuffers.delete(fx.id);
  }
}
// Additive version-4 extension: older readers ignore this field, older backups
// without it retain the destination's local metronome/output settings.
// Bluetooth identifiers and permissions are intentionally device-local.
function gjProjectAudioSettings(){
  return {metronome:{enabled:gjMetronomeEnabled,sound:gjMetroSound,volume:gjMetroVolume,
    pan:gjMetroPan,beats:gjMetroBeats.map(b=>({...b}))},allPadOutput:gjAllPadOutput};
}
function gjValidateProjectAudioSettings(raw){
  if(raw===undefined)return null;
  const m=raw?.metronome;
  const pans=['left','center','right'],sounds=['tic','toc','wood','digital','mute'];
  if(!m||typeof m.enabled!=='boolean'||!['classic','wood','digital'].includes(m.sound)||
     !Number.isInteger(m.volume)||m.volume<0||m.volume>100||!pans.includes(m.pan)||
     !Array.isArray(m.beats)||m.beats.length!==4||m.beats.some(b=>!b||!sounds.includes(b.sound)||!pans.includes(b.pan))||
     ![-100,0,100].includes(raw.allPadOutput))throw Error('Invalid project audio settings');
  return {metronome:{enabled:m.enabled,sound:m.sound,volume:m.volume,pan:m.pan,
    beats:gjMetroNormalizeBeats(m.beats)},allPadOutput:raw.allPadOutput};
}
function gjStoreProjectAudioSettings(settings){
  const m=settings.metronome;
  const entries=[[GJ_METRO_KEY,m.enabled?'on':'off'],
    [GJ_METRO_SETTINGS_KEY,JSON.stringify({sound:m.sound,volume:m.volume,pan:m.pan,beats:m.beats})],
    [GJ_ALL_PAD_OUTPUT_KEY,String(settings.allPadOutput)]];
  const previous=entries.map(([key])=>[key,localStorage.getItem(key)]);
  try{for(const [key,value] of entries)localStorage.setItem(key,value);}
  catch(error){
    for(const [key,value] of previous){try{value===null?localStorage.removeItem(key):localStorage.setItem(key,value);}catch(_){}}
    throw error;
  }
}
function gjApplyProjectAudioSettings(settings){
  const m=settings.metronome;
  gjMetronomeEnabled=m.enabled;gjMetroSound=m.sound;gjMetroVolume=m.volume;
  gjMetroPan=m.pan;gjMetroBeats=m.beats.map(b=>({...b}));gjAllPadOutput=settings.allPadOutput;
  gjMetroPaint();gjMetroPaintBeats();gjMetroRenderPadPan();
  document.getElementById('gjMetroSound').value=gjMetroSound;
  document.getElementById('gjMetroVolume').value=gjMetroVolume;
  document.getElementById('gjMetroVolumeText').textContent=gjMetroVolume+'%';
  if(gjAllPadBus&&ctx)gjAllPadBus.pan.setTargetAtTime(gjAllPadOutput/100,ctx.currentTime,.008);
  gjMetroSendSettings();gjIOSSyncNow();
}
async function exportProject(){
  if(projectBusy)return;
  projectBusy=true;gjSendFastMidiMap();
  projectStatus('Preparing project file...');
  gjProjectProgress(0,'เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเน€เธโ€ฆเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเนยเธเน€เธโฌเน€เธยเนโฌเธเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเน€เธโ€ขเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเน€เธโ€ฆเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเนยเธเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเนโฌเธเน€เธโฌเน€เธยเธขย...','EXPORT PROJECT');
  await gjProjectPaint();
  try {
    const sounds=[];
    for(let i=0;i<TRACKS;i++){
      const b=await dbGet(i);
      sounds.push(b?{name:state.tracks[i].file,type:b.type,data:bytesToBase64(await b.arrayBuffer())}:null);
      gjProjectProgress(5+48*(i+1)/TRACKS,`เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเน€เธโ€ฆเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเน€เธย SAMPLE ${i+1}/${TRACKS}`,'EXPORT PROJECT');
      if(i%3===0)await gjProjectPaint();
    }
    // Version 4 supports 99 sample slots; the importer also accepts versions 1–3.
    const fxSounds=[];
    for(const [fxIndex,fx] of quick.fx.entries()){
      projectStatus('Packing FX: '+(fx.name||fx.file||'FX'));
      gjProjectProgress(53+24*fxIndex/Math.max(1,quick.fx.length),`เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเน€เธโ€ฆเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเน€เธย FX ${fxIndex+1}/${quick.fx.length}`,'EXPORT PROJECT');
      await gjProjectPaint();
      fxSounds.push(await gjExportFxFile(fx));
    }
    const perform={bpm:quick.bpm.map(x=>({...x})),fx:quick.fx.map(x=>({...x})),
      fxMidiMap:{...gjFxMidiMap},bpmMidiMap:{...gjBpmMidiMap}};
    gjProjectProgress(78,'เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเน€เธโ€ฆเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธโ€ฆเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเนยเธเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเนโฌเธเน€เธโฌเน€เธยเธขย...','EXPORT PROJECT');
    await gjProjectPaint();
    const json=JSON.stringify({format:'GJ-WEB-SAMPLER',version:PROJECT_VERSION,state:gjPackState(state),sounds,perform,fxSounds,audioSettings:gjProjectAudioSettings()});
    const filename=`GJ-Sampler-${new Date().toISOString().slice(0,10)}.gjsampler`;
    if(GJ_PROJECT_BRIDGE){
      projectStatus('Opening file save dialog...');
      gjProjectProgress(83,'เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเน€เธโ€ฆเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเนยเธเน€เธโฌเน€เธยเนโฌเธเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเน€เธโ€ขเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเนโฌโ€เน€เธโฌเน€เธยเน€เธโ€“เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธโ€ฆเน€เธโฌเน€เธยเธขย...','EXPORT PROJECT');
      await gjProjectPaint();
      await gjExportToFiles(json,filename);
    } else {
      const blob=new Blob([json],{type:'application/x-gjsampler+json'}),url=URL.createObjectURL(blob);
      const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
      gjProjectProgress(100,'เน€เธโฌเน€เธยเนโฌยเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเน€เธโ€ฆเน€เธโฌเน€เธยเนโฌยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธโ€ฆเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเนยเธเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขย','EXPORT PROJECT');
      projectStatus('Downloading project...');
    }
  }catch(e){projectStatus('EXPORT failed: '+(e.message||String(e)),true);gjProjectProgressHide()}
  finally{projectBusy=false;gjSendFastMidiMap();if(!GJ_PROJECT_BRIDGE)gjProjectProgressHide()}
}
async function inspectImport(file){gjProjectProgress(0,'เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเน€เธโ€ฆเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธโ€ฆเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเนยเธเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเนโฌเธเน€เธโฌเน€เธยเธขย...','IMPORT PROJECT');await gjProjectPaint();try{const p=JSON.parse(await file.text());gjProjectProgress(40,'เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเน€เธโ€ฆเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเนโฌเธเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเน€เธโ€ฆเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเนยเธเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเนโฌเธเน€เธโฌเน€เธยเธขย...','IMPORT PROJECT');await gjProjectPaint();if(p.format!=='GJ-WEB-SAMPLER'||![1,2,3,4,PROJECT_VERSION].includes(p.version)||!Array.isArray(p.sounds)||p.sounds.length!==(p.version>=4?TRACKS:p.version===3?PREVIOUS_TRACKS:LEGACY_TRACKS))throw Error('file PROJECT is invalid or unsupported');if(p.perform!==undefined){if(!p.perform||!Array.isArray(p.perform.bpm)||!Array.isArray(p.perform.fx)||!Array.isArray(p.fxSounds))throw Error('Invalid PERFORM FX/BPM backup');if(p.perform.fx.some(x=>!x||typeof x.id!=='string'||!p.fxSounds.some(f=>f.id===x.id&&typeof f.data==='string')))throw Error('FX file missing in backup');}const audioSettings=gjValidateProjectAudioSettings(p.audioSettings);pendingImport={...p,state:migrate(p.state),audioSettings};$("#projectActions").hidden=true;$("#importReview").hidden=false;$("#importFileName").textContent=file.name;$("#importSummary").textContent=`${BANKS} BANK - ${BANKS*PADS} PAD - Audio file ${p.sounds.filter(Boolean).length}/${TRACKS}`;projectStatus('File verified Confirm to import');gjProjectProgressHide()}catch(e){projectStatus(e.message,true);gjProjectProgressHide()}}
async function confirmImport(){
  if(!pendingImport||projectBusy)return;
  projectBusy=true;gjSendFastMidiMap();stop();
  gjProjectProgress(0,'เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเน€เธโ€ฆเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเนยเธเน€เธโฌเน€เธยเนโฌเธเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเน€เธโ€ขเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเนยเธเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเน€เธโ€ฆ...','IMPORT PROJECT');await gjProjectPaint();
  const oldSaved=localStorage.getItem('gjSamplerState');
  const oldQuick=localStorage.getItem(quickKey),oldFXMidi=localStorage.getItem(gjFxMidiStorage),oldBPMMidi=localStorage.getItem(gjBpmMidiStorage);
  const oldAudio=gjProjectAudioSettings();
  const oldAudioStorage=[GJ_METRO_KEY,GJ_METRO_SETTINGS_KEY,GJ_ALL_PAD_OUTPUT_KEY].map(key=>[key,localStorage.getItem(key)]);
  let staged=false,audioStaged=false;
  try{
    initAudio().catch(()=>{});await soundsReady;
    const p=pendingImport,next=p.state,newBuffers=Array(TRACKS).fill(null),blobs=Array(TRACKS).fill(null);
    for(let i=0;i<TRACKS;i++){
      if(p.sounds[i]){
        const x=p.sounds[i];blobs[i]=base64ToBlob(x.data,x.type);
        newBuffers[i]=await ctx.decodeAudioData(await blobs[i].arrayBuffer());
      }
      gjProjectProgress(5+52*(i+1)/TRACKS,`เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเน€เธโ€ฆเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเนยเธเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธโ€ SAMPLE ${i+1}/${TRACKS}`,'IMPORT PROJECT');
      if(i%3===0)await gjProjectPaint();
    }
    // Restore FX audio first. Never change PERFORM buttons until all audio is saved.
    if(p.perform)await gjImportFxData(p);
    gjProjectProgress(82,'เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเน€เธโ€ฆเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเนโฌโ€เน€เธโฌเน€เธยเน€เธโ€“เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเนยเธเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเนโฌเธเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธโ€ฆเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเนโฌเธเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธโ€...','IMPORT PROJECT');await gjProjectPaint();
    localStorage.setItem('gjSamplerState',JSON.stringify(gjPackState(next)));staged=true;
    if(p.audioSettings){gjStoreProjectAudioSettings(p.audioSettings);audioStaged=true;}
    try{await dbReplaceAll(blobs)}catch(e){
      oldSaved===null?localStorage.removeItem('gjSamplerState'):localStorage.setItem('gjSamplerState',oldSaved);
      throw e;
    }
    Object.keys(state).forEach(k=>delete state[k]);Object.assign(state,next);
    if(p.perform){
      quick={bpm:p.perform.bpm.map(x=>({...x})),fx:p.perform.fx.map(x=>({...x}))};
      gjFxMidiMap=p.perform.fxMidiMap&&typeof p.perform.fxMidiMap==='object'?{...p.perform.fxMidiMap}:{};
      gjBpmMidiMap=p.perform.bpmMidiMap&&typeof p.perform.bpmMidiMap==='object'?{...p.perform.bpmMidiMap}:{};
      saveQuick();gjFxMidiSave();gjBpmMidiSave();quickBuffers.clear();
    }
    gjNormalizeMidiOwners();
    trackPanners.forEach((_,i)=>updateTrackPan(i));buffers=newBuffers;
    selectedTrack=state.samplePage*SAMPLE_PAGE_SIZE;pendingImport=null;
    $('#importReview').hidden=true;$('#projectActions').hidden=false;
    renderAll(false);if(p.perform)renderQuick();
    if(masterGain&&ctx)masterGain.gain.setTargetAtTime(state.master/100,ctx.currentTime,.004);
    if(p.audioSettings)gjApplyProjectAudioSettings(p.audioSettings);
    gjProjectProgress(100,'เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเนยเธเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธโ€เน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเนยเธเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเนโฌเธเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเนยเธเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเน€เธโ€ขเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเธขยเน€เธโฌเน€เธยเน€เธยเน€เธโฌเน€เธยเน€เธย','IMPORT PROJECT');
    await gjProjectPaint();
    projectStatus('IMPORT complete');
  }catch(e){
    if(staged){
      const restore=(key,val)=>val===null?localStorage.removeItem(key):localStorage.setItem(key,val);
      restore('gjSamplerState',oldSaved);restore(quickKey,oldQuick);
      restore(gjFxMidiStorage,oldFXMidi);restore(gjBpmMidiStorage,oldBPMMidi);
      if(audioStaged){
        for(const [key,value] of oldAudioStorage)restore(key,value);
        gjApplyProjectAudioSettings(oldAudio);
      }
    }
    projectStatus('IMPORT failed: '+(e.message||String(e))+' เน€เธยเนยเธเนโฌย Check project data before retrying',true);
  }finally{projectBusy=false;gjSendFastMidiMap();gjProjectProgressHide();}
}
async function loadSounds(){
  const blobs=await gjBootTimeout(Promise.all(Array.from({length:TRACKS},(_,i)=>dbGet(i))),18000,'IndexedDB did not respond');
  const expected=blobs.flatMap((b,i)=>b?[i]:[]);
  if(expected.length){
    prepareAudio();
    let done=0;
    for(let start=0;start<TRACKS;start+=4){
      await Promise.all(blobs.slice(start,start+4).map(async (b,i)=>{
        if(!b)return;
        const index=start+i;
        try{
          const decoded=await gjBootTimeout(ctx.decodeAudioData(await b.arrayBuffer()),12000,`Audio decode timed out: sample ${index+1}`);
          buffers[index]=decoded;
        }catch(error){
          throw new Error(`SAMPLE ${index+1}: Cannot read audio file (${error?.message||error})`);
        }finally{
          ++done;
          gjBootProgress(8+Math.round(done/expected.length*50),`LOADING SAMPLES  ${done}/${expected.length}`);
        }
      }));
    }
  }
  soundsLoaded=true;updateAudioStatus();renderSamples();
  return blobs;
}

const patternGrid=$('#patternPads'),padClipboardDialog=$('#padClipboardDialog');
let patternPress=null,heldPatternButton=null,padClipboard=null,padClipboardTarget=null;

function cancelPatternHold(){
  if(patternPress)clearTimeout(patternPress.timer);
  patternPress=null;
}
patternGrid.addEventListener('pointerdown',e=>{
  const button=e.target.closest('[data-pad]');
  if(!button||!e.isPrimary||e.button!==0||gjPadMapMode||e.target.closest('[data-pad-midi-clear]'))return;
  cancelPatternHold();
  heldPatternButton=null;
  const bank=state.bank,index=Number(button.dataset.pad);
  const press={pointerId:e.pointerId,x:e.clientX,y:e.clientY};
  patternPress=press;
  press.timer=setTimeout(()=>{
    if(patternPress!==press||!button.isConnected||projectBusy||padClipboardDialog.open)return;
    heldPatternButton=button;
    padClipboardTarget={bank,index};
    $('#padClipboardTitle').textContent=`BANK ${bank+1} - PAD ${index+1}`;
    $('#padClipboardName').value=state.banks[bank][index].name;
    $('#padPlaybackMode').value=state.banks[bank][index].returnAfterPlay?'return':'loop';
    $('#padClipboardSource').textContent=padClipboard?`Copied: ${padClipboard.name}`:'';
    $('#pastePatternPad').disabled=!padClipboard;
    padClipboardDialog.showModal();
  },550);
});
patternGrid.addEventListener('pointermove',e=>{
  if(patternPress?.pointerId===e.pointerId&&Math.hypot(e.clientX-patternPress.x,e.clientY-patternPress.y)>10)cancelPatternHold();
});
for(const event of ['pointerup','pointercancel','pointerleave'])document.addEventListener(event,e=>{
  if(patternPress?.pointerId===e.pointerId)cancelPatternHold();
},true);
patternGrid.addEventListener('contextmenu',e=>{
  if(e.target.closest('[data-pad]'))e.preventDefault();
});
patternGrid.addEventListener('click',e=>{
  if(heldPatternButton&&e.target.closest('[data-pad]')===heldPatternButton){
    heldPatternButton=null;
    e.stopPropagation();
  }
});

const clonePattern=pattern=>JSON.parse(JSON.stringify(pattern));
function savePatternPadName(){
  if(projectBusy||!padClipboardTarget)return;
  const {bank,index}=padClipboardTarget;
  const input=$('#padClipboardName');
  const name=input.value.trim();
  if(!name){input.focus();return;}
  state.banks[bank][index].name=name;
  state.banks[bank][index].returnAfterPlay=$('#padPlaybackMode').value==='return';
  renderPatterns();
  persist();gjIOSSyncNow();
  $('#padClipboardTitle').textContent=`BANK ${bank+1} - PAD ${index+1}`;
  padClipboardDialog.close();
}
$('#savePatternPadName').onclick=savePatternPadName;
$('#padClipboardName').addEventListener('keydown',e=>{
  if(e.key==='Enter'){
    e.preventDefault();
    savePatternPadName();
  }
});
$('#copyPatternPad').onclick=()=>{
  if(projectBusy||!padClipboardTarget)return;
  const {bank,index}=padClipboardTarget;
  padClipboard=clonePattern(state.banks[bank][index]);
  padClipboardDialog.close();
};
// Delete only the selected BANK/PAD pattern, never its SAMPLE audio or other banks.
// Confirmation is required to prevent an accidental long-press deletion.
let gjPendingPatternDelete=null;
$('#deletePatternPad').onclick=()=>{
  if(projectBusy||!padClipboardTarget)return;
  gjPendingPatternDelete={...padClipboardTarget};
  const {bank,index}=gjPendingPatternDelete;
  $('#deletePatternPadConfirmText').textContent=`BANK ${bank+1} - PAD ${index+1}: Delete pattern and name? SAMPLE audio will be kept.`;
  padClipboardDialog.close();
  $('#deletePatternPadConfirm').showModal();
};
$('#deletePatternPadCancel').onclick=()=>{
  $('#deletePatternPadConfirm').close();
  gjPendingPatternDelete=null;
};
$('#deletePatternPadConfirm').addEventListener('close',()=>{gjPendingPatternDelete=null});
$('#deletePatternPadApply').onclick=()=>{
  if(projectBusy||!gjPendingPatternDelete)return;
  const {bank,index}=gjPendingPatternDelete;
  if(!state.banks?.[bank]?.[index])return;
  // Restore an empty pattern with the factory PAD name and default tempo.
  state.banks[bank][index]=freshPattern(index);
  if(queued===bank*PADS+index){queued=null;if(GJ_IOS_NATIVE)gjIOSMessage("cancelQueuedPattern",{index:bank*PADS+index});}
  if(state.active===bank*PADS+index){
    step=0;
    if(!running){state.bpm=120;}
  }
  $('#deletePatternPadConfirm').close();
  gjPendingPatternDelete=null;
  renderAll(); // Persists and updates Native audio sequencing.
};
$('#pastePatternPad').onclick=()=>{
  if(projectBusy||!padClipboard||!padClipboardTarget)return;
  const {bank,index}=padClipboardTarget;
  const pattern=clonePattern(padClipboard);
  state.banks[bank][index]=pattern;
  if(state.active===bank*PADS+index){
    if(step>=pattern.bars*STEPS_BAR)step=0;
    if(!running&&pattern.bpmOn)state.bpm=pattern.bpm;
  }
  renderAll();
  padClipboardDialog.close();
};

const sampleGrid=$('#samplePads'),sampleNameDialog=$('#sampleNameDialog');
// In mapping mode consume the gesture before the instant-hit and long-press handlers.
for(const type of ['touchstart','touchmove','touchend','touchcancel','pointerdown','pointerup','click','dblclick','contextmenu']){
  sampleGrid.addEventListener(type,e=>{
    if(!gjSampleMapMode)return;
    if(e.cancelable)e.preventDefault();e.stopImmediatePropagation();
    if(type==='touchstart')gjSampleMapSelect(e.changedTouches[0]?.target||e.target);
    else if(type==='pointerdown'&&e.pointerType!=='touch'&&!(GJ_IOS_NATIVE&&e.pointerType==='pen')&&e.button===0)gjSampleMapSelect(e.target);
    else if(type==='click'&&e.detail===0&&!e.pointerType)gjSampleMapSelect(e.target);
  },{capture:true,passive:false});
}
function gjTapSample(track){
  if(projectBusy||sampleNameDialog.open||document.getElementById('gjImportFallback')||!Number.isInteger(track)||track<0||track>=TRACKS)return;
  // Send the audio hit before any selection / mixer DOM work.
  playTrack(track,0,false);
  selectedTrack=track;
  sampleGrid.querySelectorAll('.sample-pad').forEach(p=>p.classList.toggle('selected',Number(p.dataset.track)===track));
  renderSamplePan();const t=state.tracks[track];
  $('#volButton').textContent=`VOL ${t.vol}%`;
  $('#pitchButton').textContent=`PITCH ${t.pitch>=0?'+':''}${t.pitch}`;
}
let samplePress=null,renameTrack=null;
const GJ_SAMPLE_LONG_PRESS_MS=550;
function cancelSampleHold(){
  if(samplePress?.timer)clearTimeout(samplePress.timer);
  if(samplePress?.pad)samplePress.pad.classList.remove('gj-sample-hold-ready');
  samplePress=null;
}
// A file input with the HTML hidden attribute may be rejected by older iOS WKWebView.
// Keep it rendered and visually invisible instead.
function gjPrepareSampleFileInput(){
  const picker=document.getElementById('fileInput');
  if(!picker)return null;
  picker.hidden=false;
  picker.style.cssText='position:fixed!important;width:1px!important;height:1px!important;opacity:0!important;pointer-events:none!important;left:0!important;top:0!important;z-index:-1!important;';
  return picker;
}
function startSampleFilePicker(trackIndex){
  if(projectBusy)return false;
  const picker=gjPrepareSampleFileInput();
  if(!picker)return false;
  fileTrack=trackIndex;
  picker.value='';
  try{picker.click();return true;}catch(err){console.warn('[GJ] file picker blocked',err);return false;}
}
// Remove only the audio of this track. Keep the track name, MIDI mapping,
// patterns, pan, pitch and volume settings unchanged.
async function gjDeleteSampleAudio(trackIndex){
  if(!Number.isInteger(trackIndex)||trackIndex<0||trackIndex>=TRACKS||projectBusy)return;
  await gjDbDelete(trackIndex); // Durable deletion first; don't corrupt state on DB errors.
  buffers[trackIndex]=null;
  state.tracks[trackIndex].file='';
  persist();
  if(GJ_IOS_NATIVE){
    // Explicit empty upload clears the native sample. Requires the paired v72 Swift file.
    gjIOSMessage('chunk',{track:trackIndex,base64:'',first:true,last:true});
  }
  renderSamples();
}
// Professional SAMPLE editor. A real user tap on the file input launches iPadOS Files.
// Reopening this editor does not modify the sample until SAVE NAME or a file is chosen.
function gjSampleEditorStyle(){
  if(document.getElementById('gjSampleEditorCss'))return;
  const css=document.createElement('style');css.id='gjSampleEditorCss';
  css.textContent=`
    #gjImportFallback{position:fixed;inset:0;z-index:2147483640;background:rgba(2,8,16,.82);
      display:flex;align-items:center;justify-content:center;padding:10px 16px;box-sizing:border-box;
      overflow:hidden;overscroll-behavior:contain;
      -webkit-user-select:none;user-select:none;-webkit-touch-callout:none;}
    #gjImportFallback .gj-editor{box-sizing:border-box;width:min(480px,94vw);max-height:calc(100% - 8px);overflow-y:auto;overflow-x:hidden;
      -webkit-overflow-scrolling:touch;overscroll-behavior:contain;flex-shrink:1;
      background:linear-gradient(155deg,#19374a 0%,#102334 55%,#091620 100%);
      border:1px solid #46cde3;border-radius:16px;padding:clamp(12px,2.5vh,22px);
      box-shadow:0 22px 60px #000b, inset 0 1px 0 #ffffff22;
      color:#edfaff;font-family:-apple-system,BlinkMacSystemFont,Arial,sans-serif;text-align:left;}
    #gjImportFallback .gj-heading{display:flex;justify-content:space-between;align-items:center;gap:12px;}
    #gjImportFallback .gj-heading-actions{display:flex;align-items:center;gap:9px;flex-shrink:0;}
    #gjImportFallback .gj-close{position:relative;flex:0 0 36px;width:36px;height:36px;
      border:1px solid #ff686b;border-radius:10px;background:linear-gradient(135deg,#8a2337,#521a2b);
      cursor:pointer;touch-action:manipulation;}
    #gjImportFallback .gj-close::before,#gjImportFallback .gj-close::after{
      content:'';position:absolute;left:9px;top:16px;width:16px;height:2.5px;
      background:#fff;border-radius:2px;transform:rotate(45deg);pointer-events:none;}
    #gjImportFallback .gj-close::after{transform:rotate(-45deg);}
    #gjImportFallback .gj-close:active{filter:brightness(1.25);}
    #gjImportFallback .gj-title{margin:0;font-size:21px;font-weight:800;letter-spacing:.6px;color:#fff;}
    #gjImportFallback .gj-index{color:#71e3f6;font-size:11px;font-weight:800;letter-spacing:1px;
      border:1px solid #4acde57a;background:#051c28;border-radius:99px;padding:6px 10px;white-space:nowrap;}
    #gjImportFallback .gj-sub{font-size:12px;color:#a5c6d5;line-height:1.4;margin:6px 0 13px;}
    #gjImportFallback .gj-field-label{display:block;color:#92dceb;font-size:11px;letter-spacing:1.1px;
      font-weight:800;margin:0 0 8px;}
    #gjImportFallback .gj-name-input{display:block;box-sizing:border-box;width:100%;height:45px;
      padding:0 13px;border-radius:10px;background:#061622;border:1px solid #426c80;color:#fff;
      font:600 17px -apple-system,BlinkMacSystemFont,Arial,sans-serif;
      outline:none;-webkit-user-select:text;user-select:text;-webkit-touch-callout:default;}
    #gjImportFallback .gj-name-input:focus{border-color:#4fe5f6;box-shadow:0 0 0 2px #4fe5f62b;}
    #gjImportFallback .gj-actions{display:flex;align-items:stretch;gap:10px;margin-top:10px;}
    #gjImportFallback .gj-btn{box-sizing:border-box;flex:1;min-width:0;min-height:48px;
      padding:8px 12px;border-radius:10px;font-size:12px;font-weight:800;letter-spacing:.4px;
      background:#213d51;border:1px solid #507f92;color:#e9faff;cursor:pointer;}
    #gjImportFallback .gj-btn-save{background:#087c92;border:1px solid #39d7eb;color:white;}
    #gjImportFallback .gj-btn-delete{background:#4c2131;border:1px solid #f17b86;color:#ffdce0;}
    #gjImportFallback .gj-btn-delete:disabled{opacity:.35;cursor:default;}
    #gjImportFallback .gj-btn-delete.gj-delete-confirm{background:#a6293e;border-color:#ff8291;color:white;}
    #gjImportFallback .gj-divider{height:1px;background:linear-gradient(90deg,transparent,#507b89,transparent);margin:14px 0;}
    #gjImportFallback .gj-file-target{position:relative;display:flex;align-items:center;justify-content:center;
      height:48px;border-radius:11px;border:1px solid #58e2f8;color:#f2ffff;
      background:linear-gradient(120deg,#146d92,#16a8ba);font-size:14px;font-weight:850;letter-spacing:.5px;
      box-shadow:inset 0 1px 0 #ffffff44;overflow:hidden;}
    #gjImportFallback .gj-file-target input{position:absolute;inset:0;width:100%;height:100%;opacity:0;
      cursor:pointer;z-index:2;font-size:0;}
    #gjImportFallback .gj-hint{font-size:11px;color:#8caebe;line-height:1.45;margin:10px 0 0;}
    #gjImportFallback .gj-hint{margin-top:6px;}
    @media (max-height:540px){
      #gjImportFallback .gj-editor{padding:11px 16px;}
      #gjImportFallback .gj-sub{margin:3px 0 8px;}
      #gjImportFallback .gj-title{font-size:17px;}
      #gjImportFallback .gj-actions{margin-top:7px;}
      #gjImportFallback .gj-btn{min-height:38px;padding:6px;}
      #gjImportFallback .gj-divider{margin:8px 0;}
      #gjImportFallback .gj-file-target{height:41px;}
      #gjImportFallback .gj-hint{margin:5px 0 0;}
      #gjImportFallback .gj-name-input{height:39px;}
    }
  `;
  document.head.appendChild(css);
}
// Per-track non-destructive trim and independent decay/release envelope. Legacy release field is the trim end.
function gjBindSampleRelease(overlay,index){
  const track=state.tracks[index], buffer=buffers[index];
  const canvas=overlay.querySelector('.gj-release-wave'), g=canvas.getContext('2d');
  const slider=overlay.querySelector('.gj-release-range input'),out=overlay.querySelector('.gj-release-range output');
  const buttons=overlay.querySelectorAll('.gj-release-minus,.gj-release-plus,.gj-release-preview');
  const w=canvas.width,h=canvas.height,peaks=[];
  // Calculate min/max per column once, outside the playback path.
  if(buffer){
    const channels=Array.from({length:buffer.numberOfChannels},(_,c)=>buffer.getChannelData(c));
    for(let x=0;x<w;x++){
      const a=Math.floor(x*buffer.length/w),b=Math.min(buffer.length,Math.max(a+1,Math.floor((x+1)*buffer.length/w)));
      let lo=0,hi=0;const stride=Math.max(1,Math.floor((b-a)/128));
      for(const data of channels)for(let j=a;j<b;j+=stride){const v=data[j];if(v<lo)lo=v;if(v>hi)hi=v;}
      peaks.push([lo,hi]);
    }
  }
  const minGap=0.1;
  let end=clamp(Number(track.release)||100,minGap,100),start=clamp(Number(track.sampleStart)||0,0,end-minGap),amount=clamp(Number(track.releaseAmount)||0,0,100),dirty=false;
  const round=n=>Math.round(n*100)/100;
  const startOut=overlay.querySelector('.gj-trim-start'),endOut=overlay.querySelector('.gj-trim-end');
  function draw(){
    slider.value=String(amount);
    out.textContent=amount===0?"OFF":`${Math.round(amount)}%`;
    startOut.textContent=start.toFixed(1)+'%';endOut.textContent=end.toFixed(1)+'%';
    g.fillStyle='#30121f';g.fillRect(0,0,w,h);
    if(!buffer){g.fillStyle='#a7b9c8';g.font='22px system-ui';g.textAlign='center';g.fillText('NO SAMPLE',w/2,h/2);return;}
    const left=w*start/100,right=w*end/100;
    g.fillStyle='#941d3e';g.fillRect(left,0,right-left,h);
    g.strokeStyle='#32d9f4';g.lineWidth=1;g.beginPath();
    for(let x=0;x<w;x++){const [lo,hi]=peaks[x];g.moveTo(x+.5,h/2-hi*h*.46);g.lineTo(x+.5,h/2-lo*h*.46);}
    g.stroke();
    g.fillStyle='#ff456e';g.fillRect(left,0,right-left,4);
    for(const x of [left,right]){
      const edge=clamp(x,3,w-3);g.fillRect(edge-3,0,6,h);
      g.fillRect(clamp(edge-9,0,w-18),h*.38,18,h*.24);
      g.fillStyle='#fff';g.fillRect(clamp(edge-2,6,w-10),h*.43,4,h*.14);g.fillStyle='#ff456e';
    }
  }
  function set(a,b){
    if(!buffer)return;
    b=clamp(round(b),minGap,100);a=clamp(round(a),0,round(b-minGap));
    if(a===start&&b===end)return;
    start=a;end=b;track.sampleStart=start;track.release=end;dirty=true;draw();
    if(GJ_IOS_NATIVE)gjIOSMessage('sampleRelease',{track:index,sampleStart:start,release:end,releaseAmount:amount});
  }
  function setRelease(value){
    if(!buffer)return;
    const next=clamp(Math.round(value),0,100);if(next===amount)return;
    amount=next;track.releaseAmount=amount;dirty=true;
    slider.value=String(amount);out.textContent=amount===0?'OFF':`${amount}%`;
    if(GJ_IOS_NATIVE)gjIOSMessage('sampleRelease',{track:index,sampleStart:start,release:end,releaseAmount:amount});
  }
  function commit(){if(dirty){dirty=false;persist();}}
  slider.disabled=!buffer;buttons.forEach(b=>b.disabled=!buffer);
  slider.addEventListener('input',()=>setRelease(Number(slider.value)));
  slider.addEventListener('change',commit);slider.addEventListener('blur',commit);
  let drag=null;
  function position(e){const r=canvas.getBoundingClientRect();return r.width?100*(e.clientX-r.left)/r.width:0;}
  canvas.addEventListener('pointerdown',e=>{
    if(!buffer||drag!==null||(e.pointerType==='mouse'&&e.button!==0))return;
    const x=position(e),r=canvas.getBoundingClientRect(),hit=100*22/Math.max(1,r.width);
    const dl=Math.abs(x-start),dr=Math.abs(x-end);
    const mode=Math.min(dl,dr)<=hit?(dl<=dr?'start':'end'):(x>start&&x<end?'range':(dl<=dr?'start':'end'));
    drag={id:e.pointerId,x,start,end,mode};
    try{canvas.setPointerCapture(e.pointerId)}catch{}e.preventDefault();
  });
  canvas.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const delta=position(e)-drag.x;
    if(drag.mode==='start')set(clamp(drag.start+delta,0,end-minGap),end);
    else if(drag.mode==='end')set(start,clamp(drag.end+delta,start+minGap,100));
    else {const d=clamp(delta,-drag.start,100-drag.end);set(drag.start+d,drag.end+d);}
    e.preventDefault();
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>{if(drag?.id===e.pointerId){drag=null;commit();}});
  overlay.querySelector('.gj-release-minus').onclick=()=>{setRelease(amount-1);commit();};
  overlay.querySelector('.gj-release-plus').onclick=()=>{setRelease(amount+1);commit();};
  overlay.querySelector('.gj-release-preview').onclick=()=>{commit();playTrack(index,0,true);};
  overlay.querySelector('.gj-trim-reset').onclick=()=>{set(0,100);commit();};
  overlay.addEventListener('click',e=>{if(e.target===overlay||e.target.closest('#gjSampleCloseEdit,#gjSampleSaveName'))commit();},true);
  overlay.addEventListener('keydown',e=>{if(e.key==='Escape')commit();},true);
  draw();
  return commit;
}
function showSampleImportFallback(trackIndex){
  document.getElementById('gjImportFallback')?.remove();
  if(!Number.isInteger(trackIndex)||trackIndex<0||trackIndex>=TRACKS)return;
  gjSampleEditorStyle();
  const track=state.tracks[trackIndex];
  const overlay=document.createElement('div');overlay.id='gjImportFallback';
  overlay.innerHTML=`<section class="gj-editor" role="dialog" aria-modal="true" aria-label="Edit sample">
    <div class="gj-heading"><h2 class="gj-title">EDIT SAMPLE</h2><button class="gj-close" type="button" id="gjSampleCloseEdit" aria-label="Close editor"></button></div>
    <label class="gj-field-label" for="gjSampleEditName">NAME</label>
    <input class="gj-name-input" id="gjSampleEditName" type="text" maxlength="80" autocomplete="off" spellcheck="false" placeholder="Sample name">
    <div class="gj-release-panel">
      <canvas class="gj-release-wave" width="720" height="180" aria-label="Sample waveform: drag left and right markers to trim, or drag the selected range"></canvas>
      <div class="gj-trim-info"><span>START <b class="gj-trim-start"></b></span><button type="button" class="gj-trim-reset">RESET</button><span>END <b class="gj-trim-end"></b></span></div><div class="gj-release-controls"><button type="button" class="gj-release-minus" aria-label="Reduce release">−</button><label class="gj-release-range"><span>RELEASE <output></output></span><input type="range" min="0" max="100" step="1" aria-label="Release: 0 natural, 100 fastest decay"></label><button type="button" class="gj-release-plus" aria-label="Increase release">+</button><button type="button" class="gj-release-preview" aria-label="Preview sample">▶</button></div>
    </div>
    <div class="gj-actions"><button class="gj-btn gj-btn-save" id="gjSampleSaveName" type="button">SAVE</button><button class="gj-btn gj-btn-delete" id="gjSampleDeleteAudio" type="button">DELETE AUDIO</button></div>
    <div class="gj-divider"></div>
    <div class="gj-file-target">SELECT FILE<input id="gjSamplePickFile" type="file" accept="audio/*,.wav,.mp3,.m4a,.ogg" aria-label="Select audio file"></div>
  </section>`;
  const input=overlay.querySelector('#gjSampleEditName');
  input.value=track.sampleName||((buffers[trackIndex]&&track.file)?sampleFileName(track):'');
  const commitRelease=gjBindSampleRelease(overlay,trackIndex);
  function saveName(){
    const value=input.value.trim();
    track.sampleName=value&&value!==sampleFileName(track)?value:'';
    persist();renderSamples();
  }
  overlay.querySelector('#gjSampleSaveName').addEventListener('click',()=>{saveName();closeEditor()});
  const deleteButton=overlay.querySelector('#gjSampleDeleteAudio');
  deleteButton.disabled=!buffers[trackIndex];
  let deleteArmed=false;
  deleteButton.addEventListener('click',async()=>{
    if(projectBusy||!buffers[trackIndex])return;
    if(!deleteArmed){
      deleteArmed=true;
      deleteButton.textContent='CONFIRM DELETE';
      deleteButton.classList.add('gj-delete-confirm');
      return;
    }
    deleteButton.disabled=true;
    try{
      await gjDeleteSampleAudio(trackIndex);
      closeEditor();
    }catch(error){
      console.error('[GJ-SAMPLE] Delete audio failed',error);
      deleteArmed=false;
      deleteButton.textContent='DELETE AUDIO';
      deleteButton.classList.remove('gj-delete-confirm');
      deleteButton.disabled=false;
      alert('Could not delete audio. Please try again.');
    }
  });
  let closed=false;
  const onResize=()=>{
    if(closed||!overlay.isConnected)return;
    const viewport=window.visualViewport;
    if(viewport){
      overlay.style.top=viewport.offsetTop+'px';
      overlay.style.left=viewport.offsetLeft+'px';
      overlay.style.width=viewport.width+'px';
      overlay.style.height=viewport.height+'px';
      overlay.style.bottom='auto';overlay.style.right='auto';
    }else{
      overlay.style.top='0';overlay.style.left='0';
      overlay.style.width='100%';overlay.style.height=window.innerHeight+'px';
    }
  };
  const onKey=e=>{if(e.key==='Escape'){e.preventDefault();closeEditor();}};
  function closeEditor(){
    if(closed)return;
    closed=true;
    commitRelease();
    input.blur();
    window.visualViewport?.removeEventListener('resize',onResize);
    window.visualViewport?.removeEventListener('scroll',onResize);
    window.removeEventListener('resize',onResize);
    document.removeEventListener('keydown',onKey);
    overlay.remove();
  }
  overlay.querySelector('#gjSampleCloseEdit').addEventListener('click',closeEditor);
  overlay.addEventListener('click',e=>{if(e.target===overlay)closeEditor()});
  window.visualViewport?.addEventListener('resize',onResize);
  window.visualViewport?.addEventListener('scroll',onResize);
  window.addEventListener('resize',onResize);
  document.addEventListener('keydown',onKey);
  input.addEventListener('focus',()=>{setTimeout(()=>{onResize();input.scrollIntoView({block:'nearest',behavior:'smooth'});},240)});
  // Keep the editor inside the remaining visible viewport when the keyboard opens.
  requestAnimationFrame(onResize);
  const chooser=overlay.querySelector('#gjSamplePickFile');
  chooser.addEventListener('click',()=>{fileTrack=trackIndex});
  chooser.addEventListener('change',async e=>{
    const file=e.target.files?.[0];
    if(!file)return;
    fileTrack=trackIndex;
    // Reuse the app's normal audio decode, IndexedDB and native sync pipeline.
    // Save the editor's name first; an unchanged filename will be the display name.
    saveName();
    closeEditor();
    await gjImportChosenSample(file,trackIndex);
  });
  document.body.appendChild(overlay);
}
function beginSampleHold(e,pad,id){
  if(projectBusy||sampleNameDialog.open)return;
  cancelSampleHold();
  const press={id,pad,x:e.clientX,y:e.clientY,ready:false};
  samplePress=press;
  gjTapSample(Number(pad.dataset.track));
  press.timer=setTimeout(()=>{
    if(samplePress!==press||!pad.isConnected||projectBusy||sampleNameDialog.open)return;
    press.ready=true;
    pad.classList.add('gj-sample-hold-ready');
  },GJ_SAMPLE_LONG_PRESS_MS);
}
function moveSampleHold(x,y,id){
  if(!samplePress||samplePress.id!==id)return;
  if(Math.hypot(x-samplePress.x,y-samplePress.y)>16)cancelSampleHold();
}
function endSampleHold(e,id){
  const press=samplePress;
  if(!press||press.id!==id)return;
  const ready=press.ready;
  cancelSampleHold();
  if(!ready)return;
  if(e.cancelable)e.preventDefault();
  const trackIndex=Number(press.pad.dataset.track);
  // iPadOS does not consistently allow a file chooser to launch via
  // synthetic click after a long-press. Use a real input under a visible
  // control, so the next physical tap always has trusted user activation.
  showSampleImportFallback(trackIndex);
}
// Instant SAMPLE triggering: each new finger plays once at touchstart.
// Long holds still open EDIT SAMPLE on release; the initial hit is intentional.
// Multi-finger playing cancels edit timers without interrupting audio.
const gjSampleTouches=new Map();let gjSampleChord=false;
function gjCancelTouchHold(press){clearTimeout(press.timer);press.pad.classList.remove('gj-sample-hold-ready');press.ready=false;}
function gjStartTouchHit(press){if(!press.played&&!press.cancelled){press.played=true;gjTapSample(press.track);}}
sampleGrid.addEventListener('touchstart',e=>{
  if(projectBusy||sampleNameDialog.open||document.getElementById('gjImportFallback'))return;
  let handled=false;
  for(const t of e.changedTouches){
    const pad=t.target.closest?.('.sample-pad');if(!pad||!sampleGrid.contains(pad))continue;
    handled=true;const press={pad,track:Number(pad.dataset.track),x:t.clientX,y:t.clientY,ready:false,played:false,cancelled:false};
    if(gjSampleTouches.has(t.identifier))continue;
    gjSampleTouches.set(t.identifier,press);
    gjStartTouchHit(press);
    press.timer=setTimeout(()=>{if(gjSampleTouches.get(t.identifier)===press&&!gjSampleChord&&!press.cancelled&&pad.isConnected){press.ready=true;pad.classList.add('gj-sample-hold-ready');}},GJ_SAMPLE_LONG_PRESS_MS);
  }
  if(!handled)return;
  if(e.cancelable)e.preventDefault(); // suppress duplicate synthetic clicks on iOS
  if(gjSampleTouches.size>1||gjSampleChord){gjSampleChord=true;for(const press of gjSampleTouches.values())gjCancelTouchHold(press);}
},{passive:false});
sampleGrid.addEventListener('touchmove',e=>{
  for(const t of e.changedTouches){const press=gjSampleTouches.get(t.identifier);if(press&&Math.hypot(t.clientX-press.x,t.clientY-press.y)>16){press.cancelled=true;gjCancelTouchHold(press);}}
},{passive:true});
function gjFinishSampleTouches(e,cancelled){
  let handled=false;
  for(const t of e.changedTouches){
    const press=gjSampleTouches.get(t.identifier);if(!press)continue;handled=true;
    const edit=press.ready&&!gjSampleChord&&!press.cancelled&&!cancelled;
    gjCancelTouchHold(press);gjSampleTouches.delete(t.identifier);
    if(cancelled)continue;
    if(edit&&!projectBusy)showSampleImportFallback(press.track);
  }
  if(!gjSampleTouches.size)gjSampleChord=false;
  if(handled&&e.cancelable)e.preventDefault();
}
sampleGrid.addEventListener('touchend',e=>gjFinishSampleTouches(e,false),{passive:false});
sampleGrid.addEventListener('touchcancel',e=>gjFinishSampleTouches(e,true),{passive:false});
// iOS finger/Pencil contacts are handled through Touch Events. Mouse (and
// pen on non-iOS hosts) uses Pointer Events, never both for one contact.
function gjSampleUsesTouch(e){return e.pointerType==='touch'||(GJ_IOS_NATIVE&&e.pointerType==='pen');}
sampleGrid.addEventListener('pointerdown',e=>{
  if(gjSampleUsesTouch(e)||e.isPrimary===false||(e.pointerType==='mouse'&&e.button!==0))return;
  const pad=e.target.closest('.sample-pad');if(pad)beginSampleHold(e,pad,e.pointerId);
});
sampleGrid.addEventListener('pointermove',e=>{
  if(gjSampleUsesTouch(e))return;
  moveSampleHold(e.clientX,e.clientY,e.pointerId);
});
sampleGrid.addEventListener('pointerup',e=>{if(!gjSampleUsesTouch(e))endSampleHold(e,e.pointerId)});
sampleGrid.addEventListener('pointercancel',e=>{if(!gjSampleUsesTouch(e))cancelSampleHold()});
for(const nativeEvent of ['contextmenu','selectstart','dragstart']){
  sampleGrid.addEventListener(nativeEvent,e=>{if(e.target.closest('.sample-pad'))e.preventDefault()},true);
}
sampleGrid.addEventListener('click',e=>{
  if(!e.target.closest('.sample-pad'))return;
  // Physical contacts have already triggered on down. Keep keyboard /
  // assistive-technology click (detail 0, no pointer type) as a fallback.
  if(e.detail===0&&!e.pointerType)return;
  e.preventDefault();e.stopImmediatePropagation();
},true);
// Keep double-tap rename functionality.
sampleGrid.addEventListener('dblclick',e=>{
  const pad=e.target.closest('.sample-pad');
  if(!pad||projectBusy||sampleNameDialog.open)return;
  e.preventDefault();e.stopPropagation();
  renameTrack=Number(pad.dataset.track);
  $('#sampleNameInput').value=sampleDisplayName(state.tracks[renameTrack]);
  sampleNameDialog.showModal();
});
function saveSampleName(name){
  if(renameTrack===null||projectBusy)return;
  const track=state.tracks[renameTrack];
  track.sampleName=name===sampleFileName(track)?'':name;
  persist();
  renderSamples();
  renderSequence();
  sampleNameDialog.close();
}
$('#sampleNameForm').onsubmit=e=>{
  e.preventDefault();
  saveSampleName($('#sampleNameInput').value.trim());
};
$('#sampleUseFileName').onclick=()=>saveSampleName('');
$('#sampleNameCancel').onclick=()=>sampleNameDialog.close();
sampleNameDialog.addEventListener('close',()=>{renameTrack=null});

document.addEventListener('click',e=>{const unlink=e.target.closest('[data-pad-midi-clear]');if(!unlink||!gjPadMapMode)return;e.preventDefault();e.stopPropagation();gjUnmapPad(state.bank,+unlink.dataset.padMidiClear)},true);
document.addEventListener('keydown',e=>{const unlink=e.target.closest?.('[data-pad-midi-clear]');if(unlink&&(e.key==='Enter'||e.key===' ')){e.preventDefault();e.stopPropagation();gjUnmapPad(state.bank,+unlink.dataset.padMidiClear)}},true);
document.addEventListener('click',e=>{const tab=e.target.closest('[data-page]');if(tab){$('#webMenuDialog').close();setPage(tab.dataset.page);return}const pad=e.target.closest('.sample-pad');if(pad){gjTapSample(Number(pad.dataset.track));return}const preview=e.target.closest('[data-seq-preview]');if(preview){
  e.preventDefault();
  const t=Number(preview.dataset.seqPreview);
  if(Number.isInteger(t)&&t>=0&&t<TRACKS&&!projectBusy){
    // Native audio owns the decoded samples on iOS. A missing WebAudio buffer
    // must not prevent tapping the SEQUENCE row to preview that native sample.
    if(GJ_IOS_NATIVE){
      if(gjBoot.nativeLoaded.has(t)||!!buffers[t])gjIOSMessage('sample',{track:t});
    }else if(buffers[t]){
      playTrack(t,0,false,false);
    }
  }
  return;
}const cell=e.target.closest('.step');if(cell){if(gjStepIgnoreClick){gjStepIgnoreClick=false;return}const p=activePattern(),t=+cell.dataset.track,s=+cell.dataset.step;if(doubleEdit){if(!p.steps[t][s]){p.steps[t][s]=1;p.doubleSteps[t][s]=1}else p.doubleSteps[t][s]^=1}else{p.steps[t][s]^=1;if(!p.steps[t][s])p.doubleSteps[t][s]=0}persist();renderSequence();return}const pp=e.target.closest('[data-pad]');if(pp){if(gjPadMapMode){gjPadMapTarget={bank:state.bank,pad:+pp.dataset.pad};gjFxMapTarget=null;gjBpmMapTarget=null;renderPatterns();renderQuick();return}selectPattern(+pp.dataset.pad);return}const bank=e.target.closest('[data-bank]');if(bank){selectBank(+bank.dataset.bank);return}const bp=e.target.closest('[data-bpm-pad]');if(bp&&!running){state.active=state.bank*PADS+(+bp.dataset.bpmPad);if(activePattern().bpmOn)state.bpm=activePattern().bpm;renderAll();return}const learn=e.target.closest('[data-learn]');if(learn){learnMidi(learn.dataset.learn)}});

$("#playToggle").addEventListener('pointerdown',e=>{e.preventDefault();toggleTransport()});$("#restart").addEventListener('pointerdown',e=>{e.preventDefault();restart()});
$("#tapTempo").onclick=e=>tapTempo(e.timeStamp);
$('#playToggle').addEventListener('animationend',e=>{if(e.animationName==='play-beat')e.currentTarget.classList.remove('beat-pulse')});
// Long press an individual step to edit its velocity/level without changing its on/off state.
let gjStepIgnoreClick=false;
let gjStepHeld=null;
const gjStepDialog=document.createElement('dialog');
gjStepDialog.id='gjStepVolumeDialog';
gjStepDialog.innerHTML=`<div class="dialog-card gj-step-volume-card"><h2>STEP VOLUME</h2><div id="gjStepVolumePosition" class="gj-step-volume-position"></div><div id="gjStepVolumeReadout" class="gj-step-volume-readout">100%</div><input id="gjStepVolumeSlider" type="range" min="0" max="100" step="1" value="100" aria-label="Step volume"><div class="gj-step-volume-presets"><button type="button" data-step-level="25">25%</button><button type="button" data-step-level="50">50%</button><button type="button" data-step-level="75">75%</button><button type="button" data-step-level="100">100%</button></div><button type="button" id="gjStepVolumeDone" class="gj-step-volume-done">DONE</button></div>`;
document.body.appendChild(gjStepDialog);
const gjStepSlider=$('#gjStepVolumeSlider');
function gjSetStepVolume(value){
  if(!gjStepHeld)return;
  const p=state.banks[gjStepHeld.bank][gjStepHeld.pad];
  if(!p.stepVolumes)p.stepVolumes=Array.from({length:TRACKS},()=>Array(p.bars*STEPS_BAR).fill(100));
  const v=clamp(Math.round(Number(value)||0),0,100);
  p.stepVolumes[gjStepHeld.track][gjStepHeld.step]=v;
  gjStepSlider.value=String(v);
  $('#gjStepVolumeReadout').textContent=v+'%';
  persist();gjIOSSync();
  const cell=$(`#sequencer .step[data-track="${gjStepHeld.track}"][data-step="${gjStepHeld.step}"]`);
  if(cell){cell.dataset.vol=String(v);cell.style.opacity=p.steps[gjStepHeld.track][gjStepHeld.step]&&v!==100?String(0.34+0.66*v/100):'';cell.innerHTML=p.steps[gjStepHeld.track][gjStepHeld.step]&&v!==100?`<span class="gj-step-volume-label">${v}%</span>`:'';}
}
function gjOpenStepVolume(track,step){
  if(sequenceLocked)return;
  const bank=Math.floor(state.active/PADS),pad=state.active%PADS;
  gjStepHeld={bank,pad,track,step};
  const p=state.banks[bank][pad];
  const value=p.stepVolumes?.[track]?.[step]??100;
  gjStepSlider.value=String(value);
  $('#gjStepVolumeReadout').textContent=value+'%';
  $('#gjStepVolumePosition').textContent=`${sequenceTrackName(track)}  •  BAR ${Math.floor(step/4)+1} / STEP ${step%4+1}`;
  gjStepDialog.showModal();
}
gjStepSlider.addEventListener('input',e=>gjSetStepVolume(e.target.value));
gjStepDialog.querySelectorAll('[data-step-level]').forEach(b=>b.addEventListener('click',()=>gjSetStepVolume(b.dataset.stepLevel)));
$('#gjStepVolumeDone').onclick=()=>gjStepDialog.close();
gjStepDialog.addEventListener('close',()=>{gjStepHeld=null;renderSequence()});
let gjStepPressTimer=null,gjStepPressStart=null,gjStepLongTriggered=false;
$('#sequencer').addEventListener('pointerdown',e=>{
  const cell=e.target.closest('.step');if(!cell||sequenceLocked)return;
  gjStepLongTriggered=false;gjStepPressStart={x:e.clientX,y:e.clientY};
  clearTimeout(gjStepPressTimer);
  gjStepPressTimer=setTimeout(()=>{
    gjStepPressTimer=null;gjStepLongTriggered=true;gjStepIgnoreClick=true;
    gjOpenStepVolume(Number(cell.dataset.track),Number(cell.dataset.step));
  },550);
});
$('#sequencer').addEventListener('pointermove',e=>{
  if(gjStepPressStart&&Math.hypot(e.clientX-gjStepPressStart.x,e.clientY-gjStepPressStart.y)>12){clearTimeout(gjStepPressTimer);gjStepPressTimer=null;gjStepPressStart=null;}
});
for(const ev of ['pointerup','pointercancel','pointerleave'])$('#sequencer').addEventListener(ev,()=>{clearTimeout(gjStepPressTimer);gjStepPressTimer=null;gjStepPressStart=null});
$('#sequencer').addEventListener('contextmenu',e=>{if(e.target.closest('.step'))e.preventDefault()});
const sequenceLock=$('#sequenceLock');
let sequenceLocked=false,lockPress=null,ignoreLockClick=false;
function setSequenceLock(locked){
  sequenceLocked=locked;
  $('#sequencer').inert=locked;
  sequenceLock.textContent=locked?'LOCK':'EDIT';
  sequenceLock.title=locked?'Long press to unlock':'Tap to lock';
  sequenceLock.setAttribute('aria-pressed',String(locked));
}
sequenceLock.addEventListener('click',e=>{
  if(ignoreLockClick&&e.detail!==0){ignoreLockClick=false;return}
  if(!sequenceLocked)setSequenceLock(true);
});
sequenceLock.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0)return;
  ignoreLockClick=false;
  if(!sequenceLocked)return;
  lockPress={id:e.pointerId,time:e.timeStamp,x:e.clientX,y:e.clientY};
  sequenceLock.setPointerCapture(e.pointerId);
});
sequenceLock.addEventListener('pointermove',e=>{
  if(lockPress?.id===e.pointerId&&Math.hypot(e.clientX-lockPress.x,e.clientY-lockPress.y)>18)lockPress=null;
});
sequenceLock.addEventListener('pointerup',e=>{
  if(lockPress?.id!==e.pointerId)return;
  const held=e.timeStamp-lockPress.time>=700;
  lockPress=null;
  if(held){ignoreLockClick=true;setSequenceLock(false)}
});
for(const event of ['pointercancel','lostpointercapture'])sequenceLock.addEventListener(event,()=>{lockPress=null});
sequenceLock.addEventListener('contextmenu',e=>e.preventDefault());
let lockKeyTime=null;
sequenceLock.addEventListener('keydown',e=>{
  if(!sequenceLocked||![' ','Enter'].includes(e.key))return;
  e.preventDefault();if(!e.repeat)lockKeyTime=e.timeStamp;
});
sequenceLock.addEventListener('keyup',e=>{
  if(!sequenceLocked||![' ','Enter'].includes(e.key))return;
  e.preventDefault();
  if(lockKeyTime!==null&&e.timeStamp-lockKeyTime>=700)setSequenceLock(false);
  lockKeyTime=null;
});
sequenceLock.addEventListener('blur',()=>{lockKeyTime=null});
setSequenceLock(true);
// BPM gesture v50: TAP retains the original dialog; DRAG horizontally edits live tempo.
// Pointer events handle iPad/iPhone touch as well as mouse/trackpad.
const gjBpmSwipeButton=$("#bpmButton");
const gjBpmSwipe={id:null,startX:0,startY:0,initial:0,dragging:false,suppressClick:false};
function gjSetBpmSwipeValue(value){
  const next=clamp(Math.round(value),50,200);
  if(next===state.bpm&&gjPendingTempo===null)return;
  gjCancelDeferredTempo();
  state.bpm=next;
  if(page==='sequence'&&activePattern().bpmOn)activePattern().bpm=next;
  // Refresh only the tempo display and native tempo, not all pads and dialogs.
  renderTop();
}
gjBpmSwipeButton.style.touchAction='none';
gjBpmSwipeButton.style.userSelect='none';
gjBpmSwipeButton.style.webkitUserSelect='none';
gjBpmSwipeButton.addEventListener('pointerdown',e=>{
  if(gjBpmSwipe.id!==null)return;
  if(e.pointerType==='mouse'&&e.button!==0)return;
  gjBpmSwipe.id=e.pointerId;
  gjBpmSwipe.startX=e.clientX;
  gjBpmSwipe.startY=e.clientY;
  gjBpmSwipe.initial=state.bpm;
  gjBpmSwipe.dragging=false;
  gjBpmSwipe.suppressClick=false;
  try{gjBpmSwipeButton.setPointerCapture(e.pointerId)}catch(_e){}
});
gjBpmSwipeButton.addEventListener('pointermove',e=>{
  if(gjBpmSwipe.id!==e.pointerId)return;
  const dx=e.clientX-gjBpmSwipe.startX;
  const dy=e.clientY-gjBpmSwipe.startY;
  if(!gjBpmSwipe.dragging&&Math.hypot(dx,dy)<9)return;
  gjBpmSwipe.dragging=true;
  gjBpmSwipe.suppressClick=true;
  gjBpmSwipeButton.classList.add('gj-bpm-swiping');
  // 6 px per BPM. Left = slower, right = faster.
  gjSetBpmSwipeValue(gjBpmSwipe.initial+dx/6);
  e.preventDefault();
});
function gjBpmSwipeFinish(e){
  if(gjBpmSwipe.id!==e.pointerId)return;
  if(gjBpmSwipe.dragging){persist();gjIOSSync();}
  gjBpmSwipeButton.classList.remove('gj-bpm-swiping');
  gjBpmSwipe.id=null;
  // A pointer-capture click may fire after pointerup. Suppress only a drag click.
  if(gjBpmSwipe.suppressClick){
    setTimeout(()=>{gjBpmSwipe.suppressClick=false},0);
  }
}
gjBpmSwipeButton.addEventListener('pointerup',gjBpmSwipeFinish);
gjBpmSwipeButton.addEventListener('pointercancel',gjBpmSwipeFinish);
$("#bpmMinus").onclick=()=>changeBpm(-1);
$("#bpmPlus").onclick=()=>changeBpm(1);
gjBpmSwipeButton.onclick=()=>{
  if(gjBpmSwipe.suppressClick){gjBpmSwipe.suppressClick=false;return;}
  if(page==='perform'){renderPerformBpm();$("#performBpmDialog").showModal()}
  else openBpm('live');
};
$("#bankButton").onclick=()=>{renderBanks();$("#bankDialog").showModal()};$("#tracksPage").innerHTML=trackPageOptions(SEQ_PAGE_SIZE);$("#tracksPage").onchange=e=>{state.trackPage=+e.target.value;renderSequence();persist()};
$("#sampleTracksPage").innerHTML=trackPageOptions(SAMPLE_PAGE_SIZE);$("#sampleTracksPage").onchange=e=>{state.samplePage=+e.target.value;selectedTrack=state.samplePage*SAMPLE_PAGE_SIZE;gjSampleMapTarget=null;gjRenderSampleMapBar();renderSamples();persist()};
$("#barPrev").onclick=()=>{const last=Math.floor((activePattern().bars-1)/4)*4;state.barPage=state.barPage?state.barPage-4:last;renderSequence();persist()};$("#barNext").onclick=()=>{const last=Math.floor((activePattern().bars-1)/4)*4;state.barPage=state.barPage>=last?0:state.barPage+4;renderSequence();persist()};
$("#barsButton").onclick=()=>{$("#barsDisplay").textContent=activePattern().bars===1?'1 BAR':`${activePattern().bars} BARS`;$("#doubleEdit").textContent=`DOUBLE EDIT: ${doubleEdit?'ON':'OFF'}`;$("#barDialog").showModal()};
$("#barsPlus").onclick=()=>{const p=activePattern();p.bars=clamp(p.bars+1,1,MAX_BARS);gjResizePatternRows(p);$("#barsDisplay").textContent=p.bars===1?'1 BAR':`${p.bars} BARS`;renderSequence();persist()};$("#barsMinus").onclick=()=>{const p=activePattern();p.bars=clamp(p.bars-1,1,MAX_BARS);state.barPage=Math.min(state.barPage,Math.floor((p.bars-1)/4)*4);$("#barsDisplay").textContent=p.bars===1?'1 BAR':`${p.bars} BARS`;renderSequence();persist()};$("#doubleEdit").onclick=()=>{doubleEdit=!doubleEdit;$("#doubleEdit").textContent=`DOUBLE EDIT: ${doubleEdit?'ON':'OFF'}`};
// SAVE can copy the current sequence into any BANK 1-10 / PAD 1-12.
// Changing destination never replaces the source pattern implicitly.
let gjSaveBank=0,gjSavePad=0,gjSaveOverwriteArmed=false;
const gjPatternHasNotes=p=>!!p?.steps?.some(row=>row?.some(Boolean))||!!p?.doubleSteps?.some(row=>row?.some(Boolean));
function gjRenderSaveDestination(){
  const srcBank=Math.floor(state.active/PADS),srcPad=state.active%PADS;
  $("#gjSaveBanks").innerHTML=Array.from({length:BANKS},(_,b)=>`<button type="button" data-save-bank="${b}" class="${b===gjSaveBank?'selected':''}" aria-pressed="${b===gjSaveBank}">${b+1}</button>`).join('');
  $("#gjSavePads").innerHTML=Array.from({length:PADS},(_,i)=>{
    const pat=state.banks[gjSaveBank][i],src=gjSaveBank===srcBank&&i===srcPad,occupied=gjPatternHasNotes(pat);
    return `<button type="button" data-save-pad="${i}" class="${i===gjSavePad?'selected':''} ${occupied?'occupied':''}" aria-pressed="${i===gjSavePad}" aria-label="PAD ${i+1}${occupied?' has sequence':''}"><b>${i+1}</b><small>${src?'CURRENT':occupied?'USED':'EMPTY'}</small></button>`;
  }).join('');
  const same=gjSaveBank===srcBank&&gjSavePad===srcPad;
  const occupied=!same&&gjPatternHasNotes(state.banks[gjSaveBank][gjSavePad]);
  const status=$("#gjSaveStatus"),save=$("#saveOk");
  status.classList.toggle('warning',occupied);
  status.textContent=gjSaveOverwriteArmed&&occupied?'THIS PAD HAS A SEQUENCE เน€เธยเนยเธเนโฌย TAP OVERWRITE TO CONFIRM':same?'SAVE TO CURRENT PAD':occupied?'PAD HAS A SEQUENCE เน€เธยเนยเธเนโฌย SAVING HERE WILL REPLACE IT':`SAVE TO BANK ${gjSaveBank+1} / PAD ${gjSavePad+1}`;
  save.textContent=gjSaveOverwriteArmed&&occupied?'OVERWRITE':'SAVE';
}
$("#savePattern").onclick=()=>{
  if(running)stop();
  gjSaveBank=Math.floor(state.active/PADS);gjSavePad=state.active%PADS;gjSaveOverwriteArmed=false;
  $("#patternName").value=activePattern().name;
  gjRenderSaveDestination();$("#saveDialog").showModal();
};
$("#gjSaveBanks").addEventListener('click',e=>{
  const button=e.target.closest('[data-save-bank]');if(!button)return;
  gjSaveBank=Number(button.dataset.saveBank);gjSaveOverwriteArmed=false;gjRenderSaveDestination();
});
$("#gjSavePads").addEventListener('click',e=>{
  const button=e.target.closest('[data-save-pad]');if(!button)return;
  gjSavePad=Number(button.dataset.savePad);gjSaveOverwriteArmed=false;gjRenderSaveDestination();
});
$("#saveOk").onclick=()=>{
  const sourceBank=Math.floor(state.active/PADS),sourcePad=state.active%PADS;
  const same=gjSaveBank===sourceBank&&gjSavePad===sourcePad;
  if(!same&&gjPatternHasNotes(state.banks[gjSaveBank][gjSavePad])&&!gjSaveOverwriteArmed){
    gjSaveOverwriteArmed=true;gjRenderSaveDestination();return;
  }
  const newName=$("#patternName").value.trim()||activePattern().name;
  const copy=JSON.parse(JSON.stringify(activePattern()));copy.name=newName;
  // Copy the pattern and its BPM/steps, not the assigned sample audio or MIDI mappings.
  state.banks[gjSaveBank][gjSavePad]=copy;
  persist();renderAll(false);
  $("#saveDialog").close();gjSaveOverwriteArmed=false;
};
$("#saveDialog").addEventListener('close',()=>{gjSaveOverwriteArmed=false});
function setSamplePan(value,save=true){
  state.tracks[selectedTrack].pan=clamp(value,-100,100);
  updateTrackPan(selectedTrack);
  gjIOSSync();
  renderSamplePan();
  if(save)persist();
}
$('#panMinus').onclick=()=>setSamplePan(state.tracks[selectedTrack].pan-1);
$('#panPlus').onclick=()=>setSamplePan(state.tracks[selectedTrack].pan+1);
$('#panButton').onclick=()=>{renderSamplePan();$('#samplePanDialog').showModal()};
$('#samplePan').addEventListener('input',e=>setSamplePan(Number(e.target.value),false));
$('#samplePan').addEventListener('change',persist);
$("#volMinus").onclick=()=>adjustSound('vol',-1);$("#volPlus").onclick=()=>adjustSound('vol',1);$("#pitchMinus").onclick=()=>adjustSound('pitch',-1);$("#pitchPlus").onclick=()=>adjustSound('pitch',1);$("#volButton").onclick=()=>openNumber('SET PAD VOLUME (1-100%)',state.tracks[selectedTrack].vol,'%',v=>{state.tracks[selectedTrack].vol=clamp(v,1,100);gjIOSSync();renderSamples();persist()});
$("#numberDel").onclick=()=>numberKey('DEL');$("#keypad").innerHTML=[1,2,3,4,5,6,7,8,9,0].map(n=>`<button type="button" data-number="${n}">${n}</button>`).join('');$("#keypad").onclick=e=>{if(e.target.dataset.number!==undefined)numberKey(e.target.dataset.number)};$("#numberOk").onclick=()=>{numberAction?.(clamp(numberValue,$("#numberTitle").textContent.includes('VOLUME')?1:50,$("#numberTitle").textContent.includes('VOLUME')?100:200));persist()};
$("#bankBpmToggle").onclick=()=>{state.bankBpmOn[state.bank]=!state.bankBpmOn[state.bank];renderBanks();persist();if(state.bankBpmOn[state.bank])openBpm('bank')};$("#bankBpmValue").onclick=()=>openBpm('bank');
$("#padBpmToggle").onclick=()=>{const p=activePattern();p.bpmOn=!p.bpmOn;renderPadBpm();persist();if(p.bpmOn)openBpm('pad')};$("#padBpmValue").onclick=()=>openBpm('pad');
$("#performBpmGrid").addEventListener('pointerdown',e=>{const b=e.target.closest('[data-bpm-slot]');if(!b)return;const i=+b.dataset.bpmSlot;b.dataset.long='0';b._hold=setTimeout(()=>{b.dataset.long='1';openBpm('slot',i)},600)});$("#performBpmGrid").addEventListener('pointerup',e=>{const b=e.target.closest('[data-bpm-slot]');if(!b)return;clearTimeout(b._hold);if(b.dataset.long!=='1')applyBpmSlot(+b.dataset.bpmSlot)});$("#enterBpm").onclick=()=>{openBpm('live');$("#performBpmDialog").close()};
$("#mixerOpen").onclick=()=>{mixerPage=Math.floor(selectedTrack/MIXER_PAGE_SIZE);renderMixer();$("#mixerDialog").showModal()};$("#mixerTracksPage").innerHTML=trackPageOptions(SAMPLE_PAGE_SIZE);$("#mixerTracksPage").onchange=e=>{mixerPage=+e.target.value;renderMixer()};$('#mixerChannels').addEventListener('input',e=>{
  const input=e.target;
  if(!input.matches('.mixer-fader'))return;
  const index=Number(input.dataset.mix),value=Number(input.value);
  if(index===TRACKS){
    state.master=value;
    if(masterGain)masterGain.gain.setTargetAtTime(value/100,ctx.currentTime,.004);
  }else state.tracks[index].vol=value;
  // Apply while finger is moving, not only when the slider is released.
  gjIOSSync();
  const channel=input.closest('.channel');
  channel.style.setProperty('--level',mixerLevel(value));
  channel.querySelector('output').textContent=`${value}%`;
});
$('#mixerChannels').addEventListener('change',()=>{
  gjIOSSyncNow();
  persist();
  renderSamples();
});
// Independent output-bus pan: never overwrite individual SAMPLE/PAD pan settings.
const GJ_ALL_PAD_OUTPUT_KEY='gjSamplerAllPadOutputV1';
let gjAllPadOutput=0;
try{const saved=Number(localStorage.getItem(GJ_ALL_PAD_OUTPUT_KEY));if([-100,0,100].includes(saved))gjAllPadOutput=saved;}catch(_){}
function gjMetroRenderPadPan(){
  document.querySelectorAll('#gjMetroPadPan [data-pad-output]').forEach(button=>{
    const selected=Number(button.dataset.padOutput)===gjAllPadOutput;
    button.classList.toggle('active',selected);
    button.setAttribute('aria-pressed',String(selected));
  });
}
function gjSetAllPadOutput(pan){
  if(![-100,0,100].includes(pan))return;
  gjAllPadOutput=pan;
  try{localStorage.setItem(GJ_ALL_PAD_OUTPUT_KEY,String(pan));}catch(_){}
  if(gjAllPadBus && ctx)gjAllPadBus.pan.setTargetAtTime(pan/100,ctx.currentTime,.008);
  gjIOSSyncNow(); // Native bus receives outputPan, leaving track pans untouched.
  gjMetroRenderPadPan();
}
document.querySelectorAll('#gjMetroPadPan [data-pad-output]').forEach(button=>{
  button.onclick=()=>gjSetAllPadOutput(Number(button.dataset.padOutput));
});
document.getElementById('gjMetroSettingsOpen').onclick=()=>{
  document.getElementById('webMenuDialog').close();
  document.getElementById('gjMetroSound').value=gjMetroSound;
  document.getElementById('gjMetroVolume').value=gjMetroVolume;
  document.getElementById('gjMetroVolumeText').textContent=gjMetroVolume+'%';
  gjMetroPaintBeats();
  gjMetroRenderPadPan();
  document.getElementById('gjMetroDialog').showModal();
};
document.getElementById('gjMetroSound').onchange=e=>{gjMetroSound=e.target.value;gjMetroSaveSettings()};
document.getElementById('gjMetroVolume').oninput=e=>{
  gjMetroVolume=+e.target.value;
  document.getElementById('gjMetroVolumeText').textContent=gjMetroVolume+'%';
  gjMetroSaveSettings();
};
document.querySelectorAll('#gjMetroBeats button').forEach((button,i)=>button.onclick=()=>{gjMetroSelectedBeat=i;gjMetroPaintBeats()});
document.getElementById('gjMetroBeatSound').onchange=e=>{gjMetroBeats[gjMetroSelectedBeat].sound=e.target.value;gjMetroPaintBeats();gjMetroSaveSettings()};
document.querySelectorAll('#gjMetroGlobalPan button').forEach(button=>button.onclick=()=>{gjMetroPan=button.dataset.pan;gjMetroPaintBeats();gjMetroSaveSettings()});
document.getElementById('gjMetroOn').onclick=()=>gjSetMetronome(true);
document.getElementById('gjMetroOff').onclick=()=>gjSetMetronome(false);
gjMetroPaint();
gjMetroSendSettings();
// SETTINGS / factory reset. Nothing is deleted without the second confirmation.
window.gjSettingsReceiveVersion=function(info){
  const version=String(info?.version||'Unavailable');
  const build=String(info?.build||'');
  document.getElementById('gjAppVersionValue').textContent='Version '+version;
};
document.getElementById('gjAppSettingsOpen').onclick=()=>{
  document.getElementById('webMenuDialog').close();
  document.getElementById('gjAppSettingsDialog').showModal();
};
document.getElementById('gjPadChangeMode').onchange=e=>{
  state.padChangeMode=gjNormalizePadChange(e.target.value);
  persist();
  if(GJ_IOS_NATIVE)gjIOSMessage('padChangeMode',{mode:state.padChangeMode});
};
document.getElementById('gjAppSettingsDone').onclick=()=>document.getElementById('gjAppSettingsDialog').close();
document.getElementById('gjAppVersionOpen').onclick=()=>{
  document.getElementById('gjAppSettingsDialog').close();
  document.getElementById('gjAppVersionDialog').showModal();
  if(GJ_IOS_NATIVE)gjIOSMessage('appInfo');
  else window.gjSettingsReceiveVersion({version:'Unavailable outside iOS app'});
};
document.getElementById('gjAppVersionDone').onclick=()=>document.getElementById('gjAppVersionDialog').close();
document.getElementById('gjFactoryResetOpen').onclick=()=>{
  document.getElementById('gjAppSettingsDialog').close();
  document.getElementById('gjFactoryResetStatus').textContent='';
  document.getElementById('gjFactoryResetDialog').showModal();
};
document.getElementById('gjFactoryResetCancel').onclick=()=>document.getElementById('gjFactoryResetDialog').close();
document.getElementById('gjFactoryResetConfirm').onclick=async()=>{
  const confirm=document.getElementById('gjFactoryResetConfirm');
  const cancel=document.getElementById('gjFactoryResetCancel');
  const status=document.getElementById('gjFactoryResetStatus');
  confirm.disabled=true;cancel.disabled=true;
  status.textContent='RESETTING...';
  try{
    // Clear the whole sample/FX store in one transaction; do not delete the open database.
    const db=await dbp;
    await new Promise((resolve,reject)=>{
      const tx=db.transaction('sounds','readwrite');
      tx.objectStore('sounds').clear();
      tx.oncomplete=resolve;
      tx.onabort=tx.onerror=()=>reject(tx.error||new Error('Audio data reset failed'));
    });
    if(GJ_IOS_NATIVE)gjIOSMessage('factoryResetAudio');
    // This WebView hosts only this application's data.
    localStorage.clear();
    window.location.reload();
  }catch(error){
    status.textContent='RESET FAILED: '+(error?.message||String(error));
    confirm.disabled=false;cancel.disabled=false;
  }
};
$("#webMenuOpen").onclick=()=>{
  $("#gjPadChangeMode").value=state.padChangeMode;
  $("#webMenuDialog").showModal();
};$("#projectOpen").onclick=()=>{$("#webMenuDialog").close();$("#projectDialog").showModal()};$("#midiOpen").onclick=()=>{$("#webMenuDialog").close();renderMidi();$("#midiDialog").showModal();$("#midiStatus").textContent=nativeMidiSources?`CONNECTED: ${nativeMidiSources} MIDI INPUT(S)`:"AUTO MIDI: NO INPUT CONNECTED - TAP CONNECT TO REFRESH";};
// Install FX map controls into the existing MIDI dialog. Other map controls remain intact.
const gjFxMapControls=document.createElement('section');
gjFxMapControls.id='gjFxMapControls';
gjFxMapControls.innerHTML='<button id="gjUnifiedMapStart" type="button" class="green wide-button">MAP PAD + FX + SAMPLE</button>';
$('#midiMappings').before(gjFxMapControls);
$('#gjUnifiedMapStart').onclick=gjStartPadMap;
const midiConnectButton=$("#midiConnect");
if(midiConnectButton)midiConnectButton.onclick=connectMidi;
const midiClearButton=$("#midiClear");
if(midiClearButton)midiClearButton.onclick=()=>{state.midiMap={};state.padMidiOverrides={};gjPadMapTarget=null;midiLearning=null;gjNormalizeMidiOwners();persist();renderMidi();renderPatterns();gjSendFastMidiMap()};
async function gjImportChosenSample(file,track){
  if(!file||projectBusy)return;
  try{
    await initAudio();
    const b=await ctx.decodeAudioData(await file.arrayBuffer());
    await dbPut(track,file); // This also uploads to the Native engine on iOS.
    buffers[track]=b;
    state.tracks[track].file=file.name;
    if(Math.floor(track/SAMPLE_PAGE_SIZE)===state.samplePage)selectedTrack=track;
    persist();renderSamples();playTrack(track,0,true);
  }catch(error){
    console.error('[GJ-SAMPLE] Import failed',error);
    alert('Unable to import audio. Please choose WAV, MP3 or M4A.');
  }
}
$("#audioUnlock").onclick=initAudio;
$("#fileInput").onchange=async e=>{
  const f=e.target.files?.[0],track=fileTrack;
  if(f)await gjImportChosenSample(f,track);
  e.target.value='';
};
$("#exportProject").onclick=exportProject;$("#importProject").onclick=()=>$("#projectInput").click();$("#projectInput").onchange=e=>{if(e.target.files[0])inspectImport(e.target.files[0]);e.target.value=''};$("#importConfirm").onclick=confirmImport;$("#importCancel").onclick=()=>{pendingImport=null;$("#importReview").hidden=true;$("#projectActions").hidden=false;projectStatus('File import cancelled')};

const quickKey='gjSamplerPerformTools',quickLimit=48,quickBuffers=new Map(),quickVoices=new Map();
let quick={bpm:[],fx:[]};
try {
  const saved=JSON.parse(localStorage.getItem(quickKey)||'null');
  for(const kind of ['bpm','fx'])if(Array.isArray(saved?.[kind]))quick[kind]=saved[kind];
} catch {}
let quickEdit=null,quickBusy=false;
const quickBlob=id=>'perform-fx:'+id;
const saveQuick=()=>localStorage.setItem(quickKey,JSON.stringify(quick));
// Keep legacy BPM shortcuts mapped to a stable ID across edits and restarts.
if(quick.bpm.some(p=>!p.id)){quick.bpm.forEach(p=>{if(!p.id)p.id='bpm-'+Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('')});saveQuick();}
const gjBpmMidiStorage='gjSamplerBpmMidiMapV1';
let gjBpmMidiMap={};
try{const saved=JSON.parse(localStorage.getItem(gjBpmMidiStorage)||'{}');if(saved&&typeof saved==='object'&&!Array.isArray(saved))gjBpmMidiMap=saved;}catch{}
const gjBpmMidiSave=()=>localStorage.setItem(gjBpmMidiStorage,JSON.stringify(gjBpmMidiMap));
function gjBpmMidiChip(p){
  if(!gjPadMapMode)return '';
  const m=gjBpmMidiMap[p.id],waiting=gjBpmMapTarget===p.id;
  if(!m&&!waiting)return '';
  const label=waiting?'WAIT MIDI':(m.type==='cc'?'CC':'N')+Number(m.number)+' CH'+Number(m.channel);
  const x=m?`<span class="gj-fx-midi-unlink" data-bpm-midi-unlink="${escapeHtml(p.id)}" role="button" tabindex="0" aria-label="Remove BPM MIDI mapping"></span>`:'';
  return `<span class="gj-fx-midi-chip${waiting?' gj-midi-waiting':''}">${escapeHtml(label)}</span>`+x;
}
function gjSelectBpmForMidi(p){
  if(!gjPadMapMode||!p?.id)return;
  gjBpmMapTarget=p.id;gjFxMapTarget=null;gjPadMapTarget=null;
  gjPadMapBanner();renderPatterns();renderQuick();
}
function gjBpmMidiAssign(m){
  const id=gjBpmMapTarget;if(!id)return;
  if(!gjClaimMidi(m,'bpm',id))return;
  gjBpmMidiMap[id]=m;gjBpmMidiSave();gjBpmMapTarget=null;
  persist();gjPadMapBanner();renderPatterns();renderQuick();renderMidi();gjSendFastMidiMap();
}
function gjBpmMidiRun(m){
  for(const [id,value] of Object.entries(gjBpmMidiMap)){
    if(!gjMidiSame(value,m))continue;
    const p=quick.bpm.find(p=>p.id===id);if(!p)return false;
    gjApplySavedBpm(p);return true;
  }
  return false;
}
function gjUnlinkBpmMidi(id){
  delete gjBpmMidiMap[id];if(gjBpmMapTarget===id)gjBpmMapTarget=null;
  gjBpmMidiSave();gjPadMapBanner();renderQuick();gjSendFastMidiMap();
}
const quickSide=(p,kind)=>p.side==='left'||p.side==='right'?p.side:kind==='bpm'?'left':'right';
function quickRows(){
  return ['bpm','fx'].flatMap(kind=>quick[kind].map((p,i)=>({p,i,kind})))
    .sort((a,b)=>quickOrder(a)-quickOrder(b));
}
const quickOrder=({p,i,kind})=>p.gridOrder??((quickSide(p,kind)==='right'?1000:0)+(p.order??i));
function safeQuickLabel(value, kind, index){
  const name=String(value??'').trim();
  const fallback=kind==='fx'?`FX ${index+1}`:`BPM ${index+1}`;
  // Some previously stored Thai names were corrupted into Khmer / box glyphs.
  // CSS/font changes cannot restore that data. Display a safe replacement while
  // preserving the original saved shortcut, sound, and long-press edit action.
  if (!name || /[\uFFFD\u2500-\u259F\u1780-\u17FF\u200B-\u200D]/u.test(name)) return fallback;
  // U+0E00-0E7F = Thai. Latin letters, digits and everyday punctuation are OK.
  // Reject unusual control characters without altering stored data.
  if (/[\u0000-\u001F\u007F]/u.test(name)) return fallback;
  // Keep only visibly supported Thai/Latin letters, numbers and common symbols.
  // An unreadable legacy label shows FX 1 / FX 2 but remains stored for editing.
  if (/[^\p{Script=Thai}\p{Script=Latin}\p{Number}\s.,!?()+/&'":%#@_-]/u.test(name)) return fallback;
  return name;
}
// Compact MIDI label and unlink control live inside FX shortcut, not in a dialog.
// The X only removes the MIDI assignment; it never deletes the FX sample.
function gjFxMidiChip(p){
  if(!gjFxMapMode)return '';
  const m=gjFxMidiMap[p.id];
  const waiting=gjFxMapTarget===p.id;
  if(!m&&!waiting)return '';
  const label=waiting?'WAIT MIDI':(m.type==='cc'?'CC':'N')+Number(m.number)+' CH'+Number(m.channel);
  const x=m?`<span class="gj-fx-midi-unlink" data-fx-midi-unlink="${escapeHtml(p.id)}" role="button" tabindex="0" aria-label="Remove MIDI mapping" title="REMOVE MIDI MAPPING"></span>`:'';
  return `<span class="gj-fx-midi-chip${waiting?' gj-midi-waiting':''}" aria-label="${escapeHtml(label)}">${escapeHtml(label)}</span>`+x;
}
function gjUnlinkFxMidi(id){
  if(!Object.prototype.hasOwnProperty.call(gjFxMidiMap,id))return;
  delete gjFxMidiMap[id];
  if(gjFxMapTarget===id)gjFxMapTarget=null;
  gjFxMidiSave();gjFxMapBanner();renderQuick();gjRenderFxMidiMaps();
}
function renderQuick(){
  const rows=quickRows();
  for(const [position,selector] of [['left','#quickPadsLeft'],['right','#quickPads']]){
    $(selector).innerHTML=rows.filter(({p})=>(p.position??'right')===position).map(({p,i,kind})=>`<button type="button" data-quick-play="${kind}:${i}" title="Long press to edit or delete" class="${gjPadMapMode?`gj-quick-has-midi ${kind==='fx'&&gjFxMapTarget===p.id||kind==='bpm'&&gjBpmMapTarget===p.id?'gj-fx-learn-waiting':''}`:''}" style="position:relative">${kind==='bpm'?`<span class="quick-tempo-value">${escapeHtml(p.bpm)}</span>${gjBpmMidiChip(p)}`:`<span class="gj-fx-name">${escapeHtml(safeQuickLabel(p.name,kind,i))}</span><small class="quick-type fx">FX</small>${gjFxMidiChip(p)}`}</button>`).join('')||'<p>ADD SHORTCUT</p>';
  }
}
// Detect broken legacy text without changing persisted patterns, filenames or audio.
function gjHasBrokenText(value) {
  return /[\uFFFD\u2500-\u259F\u1780-\u17FF]/u.test(String(value??''));
}
function updateQuickVolDisplay(){
  const input=$('#quickVol'), output=$('#quickVolValue');
  if(input&&output)output.textContent=`${Math.round(Number(input.value)||0)}%`;
}
function openQuick(kind,i=-1){
  const p=quick[kind][i],tempo=kind==='bpm';
  quickEdit={kind,i};
  $('#quickForm').reset();
  $('#quickPosition').value=p?.position??(p?'right':quickRows().some(({p})=>p.position==='left')?'right':'left');
  $('#quickTitle').textContent=(p?'EDIT ':'ADD ')+(tempo?'BPM':'FX');
  // Do not render corrupted legacy labels in editable text fields.
  $('#quickName').value=tempo?'':(p?.name && !gjHasBrokenText(p.name) ? p.name : '');
  $('#quickTempo').value=p?.bpm??state.bpm;
  $('#quickTiming').value=p?.atBar===true?'bar':'now';
  $('#quickVol').value=p?.vol??100;
  updateQuickVolDisplay();
  gjQuickPreviewStop();
  gjQuickFileRefresh();
  $('#quickRepeat').value=p?.repeat==='toggle'?'toggle':'restart';
  $('#quickDelete').hidden=!p;
  for(const [id,visible] of [['quickName',!tempo],['quickTempo',tempo],['quickTiming',tempo],['quickFile',!tempo],['quickVol',!tempo],['quickRepeat',!tempo]]){
    $('#'+id+'Label').hidden=!visible;
    $('#'+id).disabled=!visible;
  }
  // File inputs cannot be prefilled by browsers. Show the saved attachment
  // separately so 'no file selected' is not confused with a deleted sound.
  $('#quickError').textContent='';
  $('#quickEdit').showModal();
  if(p?.file){
    (GJ_IOS_FX?gjFxRequest('fxHas',{id:p.id}).then(r=>r.exists):dbGet(quickBlob(p.id)).then(Boolean))
      .then(saved=>{if(quickEdit?.kind===kind&&quickEdit?.i===i){
        if(!$('#quickFile').files?.[0]){
          $('#quickFileStatus').textContent=saved?'SAVED ON DEVICE':'FILE MISSING - CHOOSE FILE AGAIN';
          $('#quickPreview').disabled=!saved;
        }
      }})
      .catch(error=>console.warn('[GJ-FX] Cannot read attached file',error));
  }
}
// Keep the previous saved file visible. File inputs cannot be populated by browsers.
let gjQuickPreviewAudio=null;
let gjQuickPreviewUrl=null;
let gjQuickPreviewId=null;
let gjQuickPreviewToken=0;
function gjQuickPreviewButton(playing=false){
  const button=$('#quickPreview');
  if(!button)return;
  button.classList.toggle('is-playing',playing);
  button.textContent=playing?'STOP':'PLAY';
}
function gjQuickPreviewStop(){
  gjQuickPreviewToken++;
  if(gjQuickPreviewAudio){
    gjQuickPreviewAudio.pause();
    gjQuickPreviewAudio.removeAttribute('src');
    gjQuickPreviewAudio.load();
    gjQuickPreviewAudio=null;
  }
  if(gjQuickPreviewUrl){URL.revokeObjectURL(gjQuickPreviewUrl);gjQuickPreviewUrl=null;}
  if(gjQuickPreviewId){stopQuickFx(gjQuickPreviewId);gjQuickPreviewId=null;}
  gjQuickPreviewButton(false);
}
function gjQuickFileRefresh(){
  const {kind,i}=quickEdit||{};
  const p=kind==='fx'?quick.fx[i]:null;
  const file=$('#quickFile').files?.[0];
  const name=file?.name||p?.file||'';
  $('#quickFileName').textContent=name||'NO AUDIO FILE';
  $('#quickFileStatus').textContent=file?'NEW FILE SELECTED - SAVE TO REPLACE':p?.file?'SAVED FILE':'CHOOSE A SOUND FILE';
  $('#quickChooseFile').textContent=name?'CHANGE FILE':'CHOOSE FILE';
  $('#quickPreview').disabled=!name;
}
$('#quickChooseFile').addEventListener('click',()=>$('#quickFile').click());
$('#quickPreview').addEventListener('click',async()=>{
  const file=$('#quickFile').files?.[0];
  const {kind,i}=quickEdit||{};
  const p=kind==='fx'?quick.fx[i]:null;
  if(gjQuickPreviewAudio||gjQuickPreviewId){gjQuickPreviewStop();return;}
  if(!file&&!p?.file)return;
  const token=++gjQuickPreviewToken;
  gjQuickPreviewButton(true);
  try{
    if(file){
      const url=URL.createObjectURL(file);
      gjQuickPreviewUrl=url;
      const audio=new Audio(url);
      audio.volume=Math.max(0,Math.min(1,Number($('#quickVol').value)/100));
      gjQuickPreviewAudio=audio;
      audio.onended=()=>{if(gjQuickPreviewAudio===audio){gjQuickPreviewAudio=null;gjQuickPreviewButton(false);}URL.revokeObjectURL(url);if(gjQuickPreviewUrl===url)gjQuickPreviewUrl=null;};
      audio.onerror=()=>{if(gjQuickPreviewAudio===audio){gjQuickPreviewAudio=null;gjQuickPreviewButton(false);}URL.revokeObjectURL(url);if(gjQuickPreviewUrl===url)gjQuickPreviewUrl=null;};
      await audio.play();
      if(token!==gjQuickPreviewToken){audio.pause();URL.revokeObjectURL(url);if(gjQuickPreviewUrl===url)gjQuickPreviewUrl=null;}
    }else{
      gjQuickPreviewId=p.id;
      await playQuickFx({...p,repeat:'restart',vol:Number($('#quickVol').value)});
      if(token!==gjQuickPreviewToken)stopQuickFx(p.id);
      else if(!quickVoices.has(p.id)){gjQuickPreviewId=null;gjQuickPreviewButton(false);}
    }
  }catch(error){
    if(token===gjQuickPreviewToken){gjQuickPreviewStop();$('#quickError').textContent='PREVIEW FAILED: '+(error?.message||'UNSUPPORTED AUDIO FILE');}
  }
});
// Live FX level: update the playing preview on every finger movement.
// Native iOS audio is AVAudioPlayer, so it needs an explicit message while playing.
function gjSetQuickFxLiveVolume(){
  const volume=Math.max(0,Math.min(100,Number($('#quickVol').value)||0));
  // Newly selected (unsaved) files are played by the HTML audio preview.
  if(gjQuickPreviewAudio)gjQuickPreviewAudio.volume=volume/100;
  // The stored FX can be playing in Swift even if JS has not yet received a
  // native play completion message. Address the selected FX by its stable ID.
  const item=quickEdit?.kind==='fx'?quick.fx[quickEdit.i]:null;
  const id=gjQuickPreviewId || (item?.id && quickVoices.get(item.id)?.native ? item.id : null);
  if(!id)return;
  if(GJ_IOS_FX){
    try{gjFxMessage('fxVolume',{id,volume});}
    catch(error){console.error('[GJ-FX] Live volume message failed',error)}
  }else{
    const voice=quickVoices.get(id);
    if(voice?.gain&&ctx){
      const now=ctx.currentTime;
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setTargetAtTime(volume/100,now,0.008);
    }
  }
}
$('#quickVol').addEventListener('input',gjSetQuickFxLiveVolume);
$('#quickVol').addEventListener('change',gjSetQuickFxLiveVolume);
$('#quickFile').addEventListener('change',()=>{gjQuickPreviewStop();gjQuickFileRefresh();$('#quickError').textContent='';});
$('#quickEdit').addEventListener('close',gjQuickPreviewStop);
$('#quickVol').addEventListener('input',updateQuickVolDisplay);
$('#quickVol').addEventListener('change',updateQuickVolDisplay);
updateQuickVolDisplay();
$('#addQuick').onclick=()=>{
  $('#webMenuDialog').close();
  $('#quickChoose').showModal();
};
for(const [id,kind] of [['chooseQuickBpm','bpm'],['chooseQuickFx','fx']]){
  $('#'+id).onclick=()=>{$('#quickChoose').close();openQuick(kind)};
}
$('#quickCancel').onclick=()=>{if(!quickBusy)$('#quickEdit').close()};
$('#quickEdit').addEventListener('cancel',e=>{if(quickBusy)e.preventDefault()});
// Ask before deleting a BPM or FX shortcut. Cancelling leaves the saved item untouched.
let quickPendingDelete=null;
$('#quickDelete').onclick=()=>{
  if(quickBusy||!quickEdit)return;
  const {kind,i}=quickEdit;
  const p=quick[kind]?.[i];
  if(!p)return;
  quickPendingDelete={kind,id:p.id};
  const kindName=kind==='bpm'?'BPM':'FX';
  $('#quickDeleteConfirmText').textContent=`Delete this ${kindName} button?`;
  $('#quickDeleteConfirm').showModal();
};
$('#quickDeleteDismiss').onclick=()=>$('#quickDeleteConfirm').close();
$('#quickDeleteConfirm').addEventListener('close',()=>{quickPendingDelete=null});
$('#quickDeleteConfirm').addEventListener('cancel',e=>{if(quickBusy)e.preventDefault()});
$('#quickDeleteApprove').onclick=async()=>{
  if(quickBusy||!quickPendingDelete)return;
  const {kind,id}=quickPendingDelete;
  const i=quick[kind]?.findIndex(p=>p.id===id)??-1;
  if(i<0){$('#quickDeleteConfirm').close();return;}
  const p=quick[kind][i];
  quickBusy=true;
  $('#quickDeleteApprove').disabled=true;
  $('#quickDeleteDismiss').disabled=true;
  try{
    if(kind==='fx'){
      if(GJ_IOS_FX)gjFxMessage('fxDelete',{id:p.id});
      await dbPut(quickBlob(p.id),null);
      stopQuickFx(p.id);
      quickBuffers.delete(p.id);
      delete gjFxMidiMap[p.id];gjFxMidiSave();
      if(gjFxMapTarget===p.id)gjFxMapTarget=null;
    }
    if(kind==='bpm'){
      delete gjBpmMidiMap[p.id];gjBpmMidiSave();
      if(gjBpmMapTarget===p.id)gjBpmMapTarget=null;
    }
    quick[kind].splice(i,1);
    saveQuick();renderQuick();gjSendFastMidiMap();
    $('#quickDeleteConfirm').close();
    $('#quickEdit').close();
  }catch(error){
    console.error('[GJ] Delete failed',error);
    $('#quickDeleteConfirm').close();
    $('#quickError').textContent='Delete failed. Please try again.';
  }finally{
    quickBusy=false;
    $('#quickDeleteApprove').disabled=false;
    $('#quickDeleteDismiss').disabled=false;
  }
};
$('#quickForm').onsubmit=async e=>{
  e.preventDefault();
  if(quickBusy)return;
  const {kind,i}=quickEdit,old=quick[kind][i],name=$('#quickName').value.trim();
  const rows=quickRows(),fail=message=>$('#quickError').textContent=message;
  if(!old&&rows.length>=quickLimit){fail('Maximum '+quickLimit+' buttons');return}
  quickBusy=true;
  const saveButton=$('#quickForm button[type="submit"]');
  if(saveButton)saveButton.disabled=true;
  try{
    let p;
    if(kind==='bpm'){
      const bpm=$('#quickTempo').valueAsNumber;
      if(!Number.isInteger(bpm)||bpm<50||bpm>200){fail('Enter BPM 50-200');return}
      p={bpm,atBar:$('#quickTiming').value==='bar',id:old?.id||'bpm-'+Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('')};
    }else{
      const file=$('#quickFile').files?.[0]||null,vol=$('#quickVol').valueAsNumber;
      if(!file&&!old?.file){fail('Select an audio file first');return}
      if(!Number.isFinite(vol)||vol<0||vol>100){fail('Enter volume 0-100');return}
      if(file&&file.size===0){fail('Selected audio file is empty (0 bytes). Download it to On My iPad and select it again.');return}
      if(file&&file.size>128*1024*1024){fail(`Audio is ${(file.size/1048576).toFixed(1)} MB. Maximum is 128 MB.`);return}
      const id=old?.id||Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
      if(GJ_IOS_FX){
        // Native app support files are durable across relaunches and do not
        // depend on the WebView origin, WebAudio context or IndexedDB quota.
        if(file){
          fail('Saving file FX to device...');
          await gjFxSaveFileNative(id,file);
          // Optional legacy backup; failure here must not invalidate native save.
          try{await dbPut(quickBlob(id),new Blob([await file.arrayBuffer()],{type:file.type}))}catch(error){console.warn('[GJ-FX] IDB backup skipped',error)}
        }else if(!(await gjFxNativeEnsure(id))){
          fail('File not found FX previous Please select the file again');return;
        }
      }else if(file){
        const blob=new Blob([await file.arrayBuffer()],{type:file.type||'application/octet-stream'});
        await dbPut(quickBlob(id),blob);
        const saved=await dbGet(quickBlob(id));
        if(!(saved instanceof Blob)||saved.size!==blob.size)throw new Error('Audio file was not completely saved');
      }else{
        const saved=await dbGet(quickBlob(id));
        if(!(saved instanceof Blob)||saved.size===0){fail('Original audio file not found Please select the file again');return;}
      }
      p={id,name:name||old?.name||(file?file.name.replace(/\.[^.]+$/,''):'FX'),file:file?.name||old?.file||'',vol,repeat:$('#quickRepeat').value==='toggle'?'toggle':'restart'};
    }
    p.gridOrder=old?quickOrder({p:old,i,kind}):1+Math.max(-1,...rows.map(quickOrder));
    p.position=$('#quickPosition').value==='left'?'left':'right';
    // Persist the FX button metadata in the iPhone Application Support folder
    // alongside the confirmed audio file, BEFORE closing the dialog.
    if(kind==='fx'&&GJ_IOS_FX){
      fail('Checking file and saving button settings FX...');
      await gjFxRequest('fxMetaSave',{id:p.id,meta:p});
    }
    // Finish saving button metadata before doing ANY audio preparation.
    if(old)quick[kind][i]=p;else quick[kind].push(p);
    try{saveQuick()}catch(error){
      if(old)quick[kind][i]=old;else quick[kind].pop();
      throw error;
    }
    if(kind==='fx'){
      stopQuickFx(p.id);
      quickBuffers.delete(p.id); // The next press decodes the newly saved audio.
    }
    renderQuick();
    if(kind==='bpm')gjSendFastMidiMap();
    $('#quickEdit').close();
    if(!old&&page!=='perform')setPage('perform');
    console.info('[GJ-FX] VERIFIED saved FX shortcut and audio',p.file||'(no file)');
  }catch(error){
    console.error('[GJ-FX] FX save failed:',error);
    fail('SAVE FAILED: '+(error?.message||'Check storage space'));
  }finally{
    quickBusy=false;
    if(saveButton)saveButton.disabled=false;
  }
};
function stopQuickFx(id){
  const voice=quickVoices.get(id);
  if(!voice)return false;
  quickVoices.delete(id);
  if(voice.native&&GJ_IOS_FX)gjFxMessage('fxStop',{id});
  if(voice.source)voice.source.stop();
  return true;
}
async function playQuickFx(p){
  if(stopQuickFx(p.id)&&p.repeat==='toggle')return;
  if(GJ_IOS_FX){
    const voice={native:true};
    quickVoices.set(p.id,voice);
    try{
      if(!(await gjFxNativeEnsure(p.id)))throw new Error('FX FILE MISSING: Please select a new audio file');
      if(quickVoices.get(p.id)!==voice)return;
      await gjFxRequest('fxPlay',{id:p.id,volume:gjQuickPreviewId===p.id?Number($('#quickVol').value):Number(p.vol??100)});
      // The finger may have moved while the audio was opening; use its latest position.
      if(gjQuickPreviewId===p.id && quickVoices.get(p.id)===voice){
        gjSetQuickFxLiveVolume();
      }
    }catch(error){
      if(quickVoices.get(p.id)===voice)quickVoices.delete(p.id);
      console.error('[GJ-FX] Native FX play failed',error);
      alert('Play FX failed: '+error.message);
    }
    return;
  }
  const voice={source:null};
  quickVoices.set(p.id,voice);
  try{
    // Called by a user tap (or an incoming MIDI action): only the FX preview
    // uses WebAudio; sequencer audio remains on the existing iOS native engine.
    const file=quickBuffers.has(p.id)?null:await dbGet(quickBlob(p.id));
    if(quickVoices.get(p.id)!==voice)return;
    if(!quickBuffers.has(p.id)&&(!(file instanceof Blob)||file.size===0)){
      throw new Error('Audio file not found FX previously saved');
    }
    await initAudio();
    if(quickVoices.get(p.id)!==voice)return;
    let buffer=quickBuffers.get(p.id);
    if(!buffer){
      try{buffer=await ctx.decodeAudioData(await file.arrayBuffer())}
      catch(error){throw new Error('Cannot decode this audio file: '+(error?.message||'Try WAV PCM 16-bit or MP3'))}
      if(quickVoices.get(p.id)!==voice)return;
      quickBuffers.set(p.id,buffer);
    }
    if(ctx.state!=='running')await ctx.resume();
    if(quickVoices.get(p.id)!==voice)return;
    const src=ctx.createBufferSource(),gain=ctx.createGain();
    src.buffer=buffer;
    gain.gain.value=clamp((Number(p.vol)||0)/100,0,1);
    src.connect(gain).connect(masterGain);
    src.onended=()=>{
      if(quickVoices.get(p.id)===voice)quickVoices.delete(p.id);
      try{src.disconnect();gain.disconnect()}catch{}
    };
    try{src.start(0)}catch(error){src.disconnect();gain.disconnect();throw error}
    voice.source=src;
    voice.gain=gain;
    if(gjQuickPreviewId===p.id)gjSetQuickFxLiveVolume();
  }catch(error){
    if(quickVoices.get(p.id)!==voice)return;
    quickVoices.delete(p.id);
    console.error('[GJ-FX] FX playback failed:',error);
    alert('Play FX failed: '+(error?.message||'Please select a new audio file'));
  }
}
let quickPress=null,quickHeld=null;
function cancelQuickHold(){if(quickPress)clearTimeout(quickPress.timer);quickPress=null}
for(const quickGrid of [$('#quickPadsLeft'),$('#quickPads')]){
quickGrid.addEventListener('pointerdown',e=>{
  if(e.target.closest('[data-fx-midi-unlink],[data-bpm-midi-unlink]')){cancelQuickHold();return;}
  const button=e.target.closest('[data-quick-play]');
  if(!button||!e.isPrimary||e.button!==0)return;
  if(gjFxMapMode||gjPadMapMode)return;
  cancelQuickHold();quickHeld=null;
  const press={button,id:e.pointerId,x:e.clientX,y:e.clientY};
  quickPress=press;
  press.timer=setTimeout(()=>{
    if(quickPress!==press)return;
    quickHeld=button;
    cancelQuickHold();
    const [kind,index]=button.dataset.quickPlay.split(':');
    openQuick(kind,+index);
  },550);
});
quickGrid.addEventListener('pointermove',e=>{
  if(quickPress?.id===e.pointerId&&Math.hypot(e.clientX-quickPress.x,e.clientY-quickPress.y)>10)cancelQuickHold();
});
for(const event of ['pointerup','pointercancel','pointerleave'])quickGrid.addEventListener(event,cancelQuickHold);
quickGrid.addEventListener('contextmenu',e=>{if(e.target.closest('[data-quick-play]'))e.preventDefault()});
quickGrid.addEventListener('keydown',e=>{
  const bpmUnlink=e.target.closest('[data-bpm-midi-unlink]');
  if(bpmUnlink&&(e.key==='Enter'||e.key===' ')){e.preventDefault();e.stopPropagation();gjUnlinkBpmMidi(bpmUnlink.dataset.bpmMidiUnlink);return;}
  const unlink=e.target.closest('[data-fx-midi-unlink]');
  if(unlink&&(e.key==='Enter'||e.key===' ')){
    e.preventDefault();e.stopPropagation();gjUnlinkFxMidi(unlink.dataset.fxMidiUnlink);return;
  }
  const button=e.target.closest('[data-quick-play]');
  if(!button||e.key!=='F2')return;
  e.preventDefault();
  const [kind,index]=button.dataset.quickPlay.split(':');openQuick(kind,+index);
});
quickGrid.addEventListener('click',e=>{
  const bpmUnlink=e.target.closest('[data-bpm-midi-unlink]');
  if(bpmUnlink){e.preventDefault();e.stopPropagation();cancelQuickHold();gjUnlinkBpmMidi(bpmUnlink.dataset.bpmMidiUnlink);return;}
  const unlink=e.target.closest('[data-fx-midi-unlink]');
  if(unlink){e.preventDefault();e.stopPropagation();cancelQuickHold();gjUnlinkFxMidi(unlink.dataset.fxMidiUnlink);return;}
  const button=e.target.closest('[data-quick-play]');
  if(!button)return;
  if(quickHeld===button&&e.detail!==0){quickHeld=null;return}
  const [kind,index]=button.dataset.quickPlay.split(':');
  const p=quick[kind][+index];if(!p)return;
  if(gjFxMapMode){if(kind==='fx')gjSelectFxForMidi(p);else if(kind==='bpm')gjSelectBpmForMidi(p);return;}
  if(gjPadMapMode)return;
  if(kind==='bpm'){gjApplySavedBpm(p)}
  else playQuickFx(p);
});
}
// Restore FX button metadata directly from the iPhone native file store.
// A WebView origin change must never make saved FX disappear.
async function gjRestoreNativeFX(){
  if(!GJ_IOS_FX)return;
  try{
    const response=await gjFxRequest('fxMetaList',{id:'manifest'});
    const items=Array.isArray(response.items)?response.items:[];
    let changed=false;
    for(const p of items){
      if(!p||typeof p.id!=='string'||!p.file)continue;
      const i=quick.fx.findIndex(x=>x.id===p.id);
      if(i<0){quick.fx.push(p);changed=true;}
      else if(!quick.fx[i].file){quick.fx[i]={...p,...quick.fx[i],file:p.file};changed=true;}
    }
    if(changed){
      try{saveQuick()}catch(error){console.warn('[GJ-FX] Local cache unavailable',error)}
      renderQuick();
      console.info('[GJ-FX] Restored',items.length,'FX entries from native storage');
    }
  }catch(error){console.warn('[GJ-FX] Native FX restore unavailable',error)}
}

gjNormalizeMidiOwners();
renderQuick();
gjRestoreNativeFX();
let controllerOnline=false;
function updateControllerStatus(){
  const label=$('#wifiStatus');
  label.dataset.online=String(controllerOnline);
  label.textContent=!controllerOnline?'Bluetooth MIDI: WAITING':ctx?.state!=='running'?'AUDIO READY TO ENABLE':!soundsLoaded?'LOADING AUDIO...':'Bluetooth MIDI: READY';
}
setPage(page);soundsReady=gjBootLoad();
updateControllerStatus();
if(GJ_IOS_MIDI)setTimeout(()=>gjNativeMidiSend('refresh'),1200);
else void connectMidi(); // Browser Web MIDI fallback

if(GJ_IOS_NATIVE){
  document.addEventListener('visibilitychange',()=>{
    if(document.visibilityState==='visible'){
      if(window.AndroidBridge){window.AndroidBridge.command('query');return;}
      gjIOSSyncNow();
      renderTop();
    }
  });
}


/* v19: display-only safeguard for legacy corrupted labels throughout the app.
   Keep the user's saved data, FX sample IDs, MIDI mappings and native transport untouched.
   The observer also handles pages and dialogs rendered later by JavaScript. */
(() => {
  const root = document.body;
  const broken = /[\uFFFD\u2500-\u259F\u1780-\u17FF]/u;
  const fallback = (el) => {
    if (!el) return 'Message';
    const pad = el.closest?.('[data-quick-play]');
    if (pad) {
      const id = pad.getAttribute('data-quick-play') || '';
      return id.startsWith('fx:') ? 'FX' : 'BPM';
    }
    if (el.closest?.('#quickPadsLeft, #quickPads')) return 'Add shortcut';
    if (el.closest?.('#patternPads')) return 'PAD';
    if (el.closest?.('#samplePads')) return 'SAMPLE';
    if (el.closest?.('#quickEdit')) return 'Audio file';
    if (el.closest?.('#projectDialog')) return 'Project data';
    if (el.closest?.('#midiDialog')) return 'MIDI';
    if (el.closest?.('dialog')) return 'Message';
    return 'Message';
  };
  function clean(rootNode) {
    if (!rootNode) return;
    if (rootNode.nodeType === Node.TEXT_NODE) {
      const parent = rootNode.parentElement;
      if (!parent || parent.closest('script, style, textarea, option')) return;
      if (broken.test(rootNode.nodeValue || '')) rootNode.nodeValue = fallback(parent);
      return;
    }
    if (rootNode.nodeType !== Node.ELEMENT_NODE) return;
    const el = rootNode;
    if (el.matches('script, style, textarea')) return;
    for (const attr of ['title', 'aria-label', 'placeholder']) {
      if (el.hasAttribute(attr) && broken.test(el.getAttribute(attr)))
        el.setAttribute(attr, fallback(el));
    }
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n);
    for (const n of nodes) clean(n);
    if (el.querySelectorAll) {
      for (const child of el.querySelectorAll('[title], [aria-label], [placeholder]')) {
        if (child !== el && !child.matches('script, style, textarea')) {
          for (const attr of ['title', 'aria-label', 'placeholder']) {
            if (child.hasAttribute(attr) && broken.test(child.getAttribute(attr)))
              child.setAttribute(attr, fallback(child));
          }
        }
      }
    }
  }
  clean(root);
  const observer = new MutationObserver(records => {
    for (const m of records) {
      if (m.type === 'characterData') clean(m.target);
      else if (m.type === 'childList') for (const n of m.addedNodes) clean(n);
      else if (m.type === 'attributes') clean(m.target);
    }
  });
  observer.observe(root, {subtree: true, childList: true, characterData: true,
    attributes: true, attributeFilter: ['title', 'aria-label', 'placeholder']});
})();

// v64: SAMPLE long-press feedback without altering existing pad geometry.
(function(){
  const css=document.createElement('style');
  css.textContent=`#samplePads, #samplePads .sample-pad, #samplePads .sample-pad * {
  -webkit-user-select:none !important;
  user-select:none !important;
  -webkit-touch-callout:none !important;
  -webkit-tap-highlight-color:transparent;
}
#samplePads .sample-pad { touch-action:none !important; }
#samplePads .sample-pad.gj-sample-hold-ready { outline:2px solid #ffab48; outline-offset:-3px; }`;
  document.head.appendChild(css);
})();


// v66 - Disable iPadOS WebView text selection / native Copy menu
// throughout all app screens. Does NOT intercept touch or pointer events,
// leaving pad long-press, drag, tap, file picker, and rename handlers intact.
(function gjDisableNativeSelectionMenusEverywhere(){
  const style = document.createElement('style');
  style.id = 'gj-no-native-selection-v66';
  style.textContent = `
    html, body, body *:not(input):not(textarea):not([contenteditable="true"]) {
      -webkit-user-select: none !important;
      user-select: none !important;
      -webkit-touch-callout: none !important;
    }
    input, textarea, [contenteditable="true"] {
      -webkit-user-select: text !important;
      user-select: text !important;
      -webkit-touch-callout: none !important;
    }
    img, a { -webkit-user-drag: none !important; }
  `;
  (document.head || document.documentElement).appendChild(style);
  // WKWebView's native selection popup is triggered by contextmenu/selection.
  // Capture on document so it also applies to dynamically rendered dialogs.
  document.addEventListener('contextmenu', event => { if (!event.target.closest?.('input,textarea,[contenteditable="true"]')) event.preventDefault(); }, true);
  document.addEventListener('selectstart', event => {
    if (event.target.closest?.('input,textarea,[contenteditable="true"]')) return;
    event.preventDefault();
  }, true);
  document.addEventListener('dragstart', event => {
    if (event.target.closest?.('input,textarea,[contenteditable="true"]')) return;
    event.preventDefault();
  }, true);
})();
/* GJ-Sampler Patch v1.0.16
   Real fix for SAVE SEQUENCE when the iPad keyboard is open.
   Shrinks and lifts #saveDialog so CANCEL / SAVE remain visible.
*/
(function(){
  const dialog = document.getElementById('saveDialog');
  const input = document.getElementById('patternName');
  if(!dialog || !input) return;
  const card = dialog.querySelector('.gj-save-destination') || dialog.querySelector('.save-card') || dialog.querySelector('.dialog-card');
  if(!card) return;

  const reset = () => {
    dialog.classList.remove('gj-save-kb-open');
    dialog.style.position='';
    dialog.style.inset='';
    dialog.style.margin='';
    dialog.style.left='';
    dialog.style.right='';
    dialog.style.top='';
    dialog.style.bottom='';
    dialog.style.transform='';
    dialog.style.width='';
    dialog.style.maxWidth='';
    dialog.style.maxHeight='';
    dialog.style.overflow='';
    card.style.transform='';
    card.style.transformOrigin='';
    card.style.maxHeight='';
    card.style.overflowY='';
  };

  const update = () => {
    if(!dialog.open){ reset(); return; }
    const vv = window.visualViewport;
    const active = document.activeElement === input;
    const viewportHeight = vv ? vv.height : window.innerHeight;
    const keyboardOpen = !!(active && vv && vv.height < window.innerHeight * 0.88);
    if(!keyboardOpen){ reset(); return; }

    const topGap = Math.max(6, (vv?.offsetTop || 0) + 6);
    const sideGap = 8;
    const availableHeight = Math.max(220, viewportHeight - 14);
    const naturalHeight = Math.max(card.scrollHeight, 280);
    let scale = Math.min(1, availableHeight / (naturalHeight + 6));
    scale = Math.max(0.72, scale);

    dialog.classList.add('gj-save-kb-open');
    dialog.style.position='fixed';
    dialog.style.left='50%';
    dialog.style.right='auto';
    dialog.style.top = topGap + 'px';
    dialog.style.bottom='auto';
    dialog.style.margin='0';
    dialog.style.inset='auto';
    dialog.style.transform='translateX(-50%)';
    dialog.style.width = `calc(100vw - ${sideGap * 2}px)`;
    dialog.style.maxWidth = `calc(100vw - ${sideGap * 2}px)`;
    dialog.style.maxHeight = 'none';
    dialog.style.overflow = 'visible';

    card.style.transform = `scale(${scale})`;
    card.style.transformOrigin = 'top center';
    card.style.maxHeight = (availableHeight / scale) + 'px';
    card.style.overflowY = 'auto';
  };

  const delayedUpdate = () => { setTimeout(update, 30); requestAnimationFrame(update); };

  input.addEventListener('focus', () => {
    delayedUpdate();
    setTimeout(update, 180);
    setTimeout(update, 320);
  });
  input.addEventListener('blur', () => { setTimeout(update, 50); });
  dialog.addEventListener('close', reset);
  dialog.addEventListener('cancel', reset);
  window.addEventListener('resize', update);
  window.visualViewport?.addEventListener('resize', update);
  window.visualViewport?.addEventListener('scroll', update);

  const oldShowModal = dialog.showModal?.bind(dialog);
  if(oldShowModal && !dialog.__gjSavePatchWrapped){
    dialog.__gjSavePatchWrapped = true;
    dialog.showModal = function(){
      const result = oldShowModal();
      delayedUpdate();
      return result;
    };
  }
})();
/* GJ-Sampler v1.0.17 เน€เธยเนยเธเนโฌย SAVE SEQUENCE fits above iPad keyboard, no scroll.
   Append AFTER v1.0.16 in play.js. Does not change other pages. */
(function () {
  const dlg = document.getElementById('saveDialog');
  const name = document.getElementById('patternName');
  const form = document.getElementById('gjSaveForm');
  if (!dlg || !name || !form) return;
  const style = document.createElement('style');
  style.textContent = `
    #saveDialog.gj-fit-no-scroll {
      padding:0!important; border:0!important;
      overflow:visible!important;
      max-height:none!important;
    }
    #saveDialog.gj-fit-no-scroll #gjSaveForm {
      box-sizing:border-box!important;
      max-height:none!important;
      overflow:hidden!important;
      overscroll-behavior:none!important;
    }
    #saveDialog.gj-fit-no-scroll #gjSaveForm h2 { margin-bottom:5px!important; }
    #saveDialog.gj-fit-no-scroll .gj-save-label { margin:4px 0 2px!important; }
    #saveDialog.gj-fit-no-scroll #patternName {
      min-height:35px!important; height:35px!important;
      font-size:16px!important;
    }
    #saveDialog.gj-fit-no-scroll .gj-save-banks { gap:4px!important; }
    #saveDialog.gj-fit-no-scroll .gj-save-banks button {
      min-height:30px!important; padding:2px!important;
    }
    #saveDialog.gj-fit-no-scroll .gj-save-pads { gap:4px!important; }
    #saveDialog.gj-fit-no-scroll .gj-save-pads button {
      min-height:41px!important; padding:2px!important;
    }
    #saveDialog.gj-fit-no-scroll .gj-save-status {
      min-height:16px!important; margin-top:4px!important; font-size:11px!important;
    }
    #saveDialog.gj-fit-no-scroll .dialog-actions { margin-top:4px!important; }
    #saveDialog.gj-fit-no-scroll .dialog-actions button {
      min-height:37px!important;
    }
  `;
  document.head.appendChild(style);
  let token = 0;
  let scheduled = false;

  function clearFit() {
    dlg.classList.remove('gj-fit-no-scroll');
    for (const key of ['position','inset','top','left','right','bottom','margin',
      'transform','width','height','maxWidth','maxHeight','overflow']) {
      dlg.style.removeProperty(key);
    }
    for (const key of ['transform','transformOrigin','width','height',
      'maxHeight','overflow','overflowY']) form.style.removeProperty(key);
  }
  function update() {
    scheduled = false;
    if (!dlg.open || document.activeElement !== name) {
      clearFit();
      return;
    }
    const viewport = window.visualViewport;
    const h = viewport ? viewport.height : window.innerHeight;
    const w = viewport ? viewport.width : window.innerWidth;
    const offsetY = viewport ? viewport.offsetTop : 0;
    const offsetX = viewport ? viewport.offsetLeft : 0;
    const padding = 10;
    const availableH = Math.max(140, h - padding * 2);
    const availableW = Math.max(180, w - padding * 2);
    const baseW = Math.min(580, availableW);

    dlg.classList.add('gj-fit-no-scroll');
    form.style.setProperty('transform','none','important');
    form.style.setProperty('width',`${baseW}px`,'important');
    form.style.setProperty('height','auto','important');
    form.style.setProperty('max-height','none','important');
    form.style.setProperty('overflow','hidden','important');

    // Measure after compact CSS has applied, then scale EVERY element together.
    const naturalH = Math.max(form.scrollHeight, form.getBoundingClientRect().height);
    const scale = Math.min(1, availableH / (naturalH + 2), availableW / baseW);
    const renderW = baseW * scale;
    const renderH = naturalH * scale;

    dlg.style.setProperty('position','fixed','important');
    dlg.style.setProperty('inset','auto','important');
    dlg.style.setProperty('left',`${offsetX + (w-renderW)/2}px`,'important');
    dlg.style.setProperty('top',`${offsetY + Math.max(padding,(h-renderH)/2)}px`,'important');
    dlg.style.setProperty('margin','0','important');
    dlg.style.setProperty('transform','none','important');
    dlg.style.setProperty('width',`${renderW}px`,'important');
    dlg.style.setProperty('height',`${renderH}px`,'important');
    dlg.style.setProperty('max-width','none','important');
    dlg.style.setProperty('max-height','none','important');

    form.style.setProperty('transform-origin','top left','important');
    form.style.setProperty('transform',`scale(${scale})`,'important');
  }
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(update);
  }
  function settle() {
    const current = ++token;
    for (const delay of [0,80,180,320,500,750]) {
      setTimeout(() => { if (token === current) update(); }, delay);
    }
  }
  name.addEventListener('focus', settle);
  name.addEventListener('blur', () => { token++; setTimeout(update,30); });
  dlg.addEventListener('close', () => { token++; clearFit(); });
  window.addEventListener('resize', schedule);
  window.visualViewport?.addEventListener('resize', schedule);
  window.visualViewport?.addEventListener('scroll', schedule);
  if (dlg.open && document.activeElement === name) settle();
})();

if(window.AndroidBridge){document.addEventListener("pointerdown",()=>{if(ctx?.state!=="running")void initAudio().catch(()=>{});},{passive:true});}
