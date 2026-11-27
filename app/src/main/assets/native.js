(()=>{
'use strict';
if(!window.AndroidBridge)return;
const B=window.AndroidBridge, loaded=new Set();let prepared=false,lastSync='',lastMap='';
const send=(action, data={})=>B.message(JSON.stringify({action,...data}));
window.webkit={messageHandlers:{gjAudio:{postMessage(m){
 if(m.action==='sync'){m.snapshot.bank=state.bank;m.snapshot._queued=queued??-1;const str=JSON.stringify(m.snapshot);if(str!==lastSync){lastSync=str;B.sync(str);}return;}
 if(m.action==='chunk'){if(m.first)loaded.delete(m.track);B.soundChunk(m.track,m.base64,m.first,m.last);return;}
 if(m.action==='sample'){B.playSample(m.track);const pad=document.querySelector(`.sample-pad[data-track="${m.track}"]`);if(pad){pad.classList.add('flash');setTimeout(()=>pad.classList.remove('flash'),65);}return;}
 if(m.action==='command'&&m.name==='play'){gjIOSSyncNow();}
 if(m.action==='preparePlayback'){prepared=true;gjBoot.nativePrepared=true;return;}
 if(m.action==='metronomePreview'||m.action==='metronomeBeatPreview'){void initAudio().then(()=>{const at=ctx.currentTime+.02;if(m.action==='metronomeBeatPreview')gjMetroPlayClick(at,m.beat);else for(let i=0;i<4;i++)gjMetroPlayClick(at+i*60/state.bpm,i);});return;}
 if(m.action==='appInfo'){window.gjSettingsReceiveVersion({version:'Android 1.2'});return;}
 send(m.action,m);
}},gjMidi:{postMessage(m){if(m.action==='fastMap'){const s=JSON.stringify(m.snapshot);if(s!==lastMap){lastMap=s;B.fastMap(s);}return;}if(m.action==='pair')B.command('scan');else B.command('query');}},gjProject:{postMessage(m){B.project(JSON.stringify(m));}}}};
window.GJNativeSampleReady=i=>{loaded.add(+i);if(typeof gjBoot!=='undefined')gjBoot.nativeLoaded.add(+i);};
window.GJNativeSampleError=i=>{loaded.delete(+i);if(typeof gjBoot!=='undefined')gjBoot.nativeLoaded.delete(+i);};
window.GJAndroidStatus=message=>{const s=document.querySelector('#midiStatus');if(s)s.textContent=message;};
window.GJAndroidMidi=(s,n,v)=>{onMidi({data:[s,n,v]});gjSendFastMidiMap();};
window.GJNativeState=(playing,active,bank,bpm,ble,q,step)=>{if(typeof gjBoot==='undefined'||!gjBoot.ready)return;const changed=running!==playing||state.active!==active||state.bank!==bank||state.bpm!==bpm||queued!==(q>=0?q:null);running=playing;state.active=active;state.bank=bank;state.bpm=bpm;queued=q>=0?q:null;controllerOnline=ble;nativeMidiSources=ble?1:0;updateControllerStatus();if(changed){persist();renderAll(false);}if(Number.isInteger(step))gjPaintNativePlayhead(playing?step:-1);};
window.addEventListener('pageshow',()=>B.command('query'));
window.addEventListener('load',()=>{const t=setInterval(()=>{if(typeof gjBoot!=='undefined'&&gjBoot.ready){clearInterval(t);gjMetroSendSettings();B.command('query');}},200);});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)B.command('query');});
})();
