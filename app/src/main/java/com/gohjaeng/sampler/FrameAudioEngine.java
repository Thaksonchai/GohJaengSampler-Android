package com.gohjaeng.sampler;

import android.media.*;
import android.os.Process;
import android.util.Log;
import java.io.File;
import java.io.IOException;
import java.nio.*;
import java.util.*;
import java.util.concurrent.*;

/**
 * PCM stereo mixer. Sequence timing is in OUTPUT AUDIO FRAMES, not Java timer callbacks.
 * This is a Java AudioTrack prototype (not Oboe/AAudio callback or a latency guarantee).
 */
final class FrameAudioEngine {
    interface Listener { void loaded(int track, boolean ok, String detail); void patternChanged(int index); void error(String text); }
    static final int TRACKS = 99, VOICES = 24, BLOCK = 256;
    static final String TAG = "GJ-FrameAudio";
    private final Listener listener;
    private final int sampleRate;
    private final java.util.concurrent.atomic.AtomicReferenceArray<Loaded> samples = new java.util.concurrent.atomic.AtomicReferenceArray<>(TRACKS);
    private final java.util.concurrent.atomic.AtomicIntegerArray generations = new java.util.concurrent.atomic.AtomicIntegerArray(TRACKS);
    private volatile float[] starts=new float[TRACKS], ends=fullEnds(), releases=new float[TRACKS];
    private static float[] fullEnds(){float[] a=new float[TRACKS];Arrays.fill(a,1f);return a;}
    void updateTrim(float[] a,float[] b,float[] c){starts=a.clone();ends=b.clone();releases=c.clone();}
    void clear(int t){if(t>=0&&t<TRACKS){generations.incrementAndGet(t);samples.set(t,null);}}
    volatile int playStep=-1;
    private final Voice[] voices = new Voice[VOICES];
    private final ConcurrentLinkedQueue<Integer> triggerQueue = new ConcurrentLinkedQueue<>();
    private final ExecutorService decoder = Executors.newSingleThreadExecutor(r -> { Thread t=new Thread(r,"GJ-Decoder");t.setDaemon(true);return t; });
    private final Object commands = new Object();
    private volatile boolean alive=true;
    private volatile boolean playing=false, primed=false;
    void setPrimed(boolean value){synchronized(commands){primed=value;commands.notifyAll();}}
    private volatile String changeMode="nextLoop";
    void setChangeMode(String mode){changeMode=mode;}
    private volatile int pendingBpm=0;
    void setTempoDeferred(int value){pendingBpm=Math.max(50,Math.min(200,value));}
    private volatile float outputPan=0;
    void setOutputPan(float value){outputPan=value;}
    private volatile Metro metro=new Metro(false,0,new double[]{1450,820,820,820},new float[]{1,1,1,1},new float[]{1,1,1,1});
    static final class Metro {final boolean enabled;final float volume;final double[] freq;final float[] l,r;Metro(boolean e,float v,double[] f,float[] l,float[] r){enabled=e;volume=v;freq=f;this.l=l;this.r=r;}}
    void updateMetro(Metro m){metro=m;}
    private int clickFrames=0,clickIndex=0;private double clickFreq=0;private float clickL,clickR;
    private void beginClick(int beat){Metro m=metro;int ix=beat%4;if(!m.enabled||m.freq[ix]<=0)return;clickFrames=(int)(sampleRate*.035);clickIndex=0;clickFreq=m.freq[ix];clickL=m.l[ix]*m.volume;clickR=m.r[ix]*m.volume;}
    private volatile int bpm=120;
    private volatile float master=1f;
    private volatile Pattern current = new Pattern(0,4,new byte[TRACKS][200],new byte[TRACKS][200]);
    private volatile Pattern queued; private Pattern returnPattern;
    private volatile float[] gains=new float[TRACKS], pitch=new float[TRACKS], pan=new float[TRACKS];
    private boolean resetRequested=true;
    private long writtenFrames=0;
    private double nextStepFrame=0;
    private int step=0;
    private int underruns=0;
    private final Thread renderThread;

    static final class Pattern {
        final int index,bars; final byte[][] hits,doubles; final byte[][] volumes; final boolean returnAfterPlay;
        Pattern(int index,int bars,byte[][] hits,byte[][] doubles){this(index,bars,hits,doubles,null,false);}
        Pattern(int index,int bars,byte[][] hits,byte[][] doubles,byte[][] volumes,boolean ret){this.returnAfterPlay=ret;this.index=index;this.bars=bars;this.hits=hits;this.doubles=doubles;this.volumes=volumes;}
    }
    private static final class Loaded {
        final short[] data; final int channels, rate, frames;
        Loaded(short[] data,int channels,int rate){this.data=data;this.channels=channels;this.rate=rate;this.frames=data.length/channels;}
    }
    private static final class Voice {
        Loaded sample; double pos,increment,end,start,env=1,decay=1; float left,right; boolean trimStart,trimEnd;
        long born;
    }
    private static final class Repeat {
        long frame; int track,volume;
        Repeat(long frame,int track,int volume){this.frame=frame;this.track=track;this.volume=volume;}
    }
    private final ArrayList<Repeat> repeats=new ArrayList<>();
    private long voiceSequence=0;

    FrameAudioEngine(int rate, Listener listener){
        this.sampleRate=rate>0?rate:48000;this.listener=listener;
        Arrays.fill(gains,1f);Arrays.fill(pitch,1f);
        for(int i=0;i<VOICES;i++)voices[i]=new Voice();
        renderThread=new Thread(this::render,"GJ-AudioTrack-Mixer");
        renderThread.setDaemon(true);renderThread.start();
    }
    void play(){ synchronized(commands){playing=true;resetRequested=true;commands.notifyAll();} }
    void stop(){ synchronized(commands){playing=false;queued=null;if(pendingBpm>0){bpm=pendingBpm;pendingBpm=0;}resetRequested=true;commands.notifyAll();} }
    void restart(){ synchronized(commands){resetRequested=true;commands.notifyAll();} }
    void setTempo(int value){pendingBpm=0;bpm=Math.max(50,Math.min(200,value));}
    void setPattern(Pattern pattern){
        Pattern prior=current;current=pattern;
        // A screen refresh or edit must not reset a running song's beat phase.
        if(!playing || prior.index!=pattern.index){
            synchronized(commands){resetRequested=true;commands.notifyAll();}
        }
    }
    void queuePattern(Pattern pattern){queued=pattern;}
    void updateMix(float[] g,float[] p,float[] panValues,float m){gains=g.clone();pitch=p.clone();pan=panValues.clone();master=m;}
    void hit(int track){if(track>=0&&track<TRACKS){triggerQueue.offer(track); synchronized(commands){commands.notifyAll();}}}
    void load(int track,File file){if(track<0||track>=TRACKS)return;
        final int generation=generations.incrementAndGet(track);samples.set(track,null);
        decoder.execute(()->{
            try{Loaded decoded=decode(file);if(generations.get(track)!=generation)return;long bytes=decoded.data.length*2L;for(int i=0;i<TRACKS;i++){Loaded l=samples.get(i);if(l!=null)bytes+=l.data.length*2L;}if(bytes>Runtime.getRuntime().maxMemory()/3)throw new IOException("Decoded sample memory limit; use shorter WAV files");samples.set(track,decoded);listener.loaded(track,true,"" );}
            catch(Exception | OutOfMemoryError ex){if(generations.get(track)==generation)listener.loaded(track,false,ex.getMessage());Log.e(TAG,"Decode file "+track,ex);}
        });
    }
    void release(){alive=false;synchronized(commands){commands.notifyAll();}decoder.shutdownNow();renderThread.interrupt();try{renderThread.join(750);}catch(InterruptedException e){Thread.currentThread().interrupt();}}
    private void beginVoice(int track){beginVoice(track,100);}
    private void beginVoice(int track,int volume){
        Loaded sound=samples.get(track);if(sound==null)return;
        Voice slot=null;
        for(Voice v:voices)if(v.sample==null){slot=v;break;}
        if(slot==null){slot=voices[0];for(Voice v:voices)if(v.born<slot.born)slot=v;}
        float amp=Math.max(0,Math.min(1,master*gains[track]*volume/100f));
        float bal=Math.max(-1,Math.min(1,pan[track]+outputPan));
        slot.left=amp*(bal>0?1-bal:1);slot.right=amp*(bal<0?1+bal:1);
        slot.increment=Math.max(.25,Math.min(4,(double)sound.rate/sampleRate*pitch[track]));
        slot.start=slot.pos=Math.max(0,Math.min(sound.frames-1,sound.frames*starts[track]));slot.end=Math.max(slot.start+1,Math.min(sound.frames,sound.frames*ends[track]));slot.trimStart=starts[track]>0;slot.trimEnd=ends[track]<1;slot.env=1;slot.decay=Math.exp(-115.12925464970229*Math.pow(releases[track],3)/sampleRate);slot.born=++voiceSequence;slot.sample=sound;
    }
    private void scheduleFrame(long frame, Pattern pattern, int k, double stepFrames){
        for(int t=0;t<TRACKS;t++)if(pattern.hits[t][k]!=0){
            int vol=pattern.volumes==null?100:pattern.volumes[t][k]&255;beginVoice(t,vol);
            if(pattern.doubles[t][k]!=0)repeats.add(new Repeat(frame+Math.max(1,Math.round(stepFrames/2)),t,vol));
        }
    }
    private void render(){
        Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO);
        AudioTrack output=null;
        try{
            int min=AudioTrack.getMinBufferSize(sampleRate,AudioFormat.CHANNEL_OUT_STEREO,AudioFormat.ENCODING_PCM_16BIT);
            int desired=Math.max(min>0?min:4096, BLOCK*4*4);
            output=new AudioTrack.Builder().setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
                .setAudioFormat(new AudioFormat.Builder().setSampleRate(sampleRate).setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_STEREO).build())
                .setTransferMode(AudioTrack.MODE_STREAM).setBufferSizeInBytes(desired)
                .setPerformanceMode(AudioTrack.PERFORMANCE_MODE_LOW_LATENCY).build();
            if(output.getState()!=AudioTrack.STATE_INITIALIZED)throw new IllegalStateException("AudioTrack not initialized");
            short[] block=new short[BLOCK*2];
            while(alive){
                synchronized(commands){
                    while(alive&&!playing&&!primed&&triggerQueue.isEmpty()&&!anyVoice()){
                        if(output.getPlayState()==AudioTrack.PLAYSTATE_PLAYING){output.pause();output.flush();}
                        try{commands.wait();}catch(InterruptedException e){if(!alive)return;}
                    }
                    if(!alive)break;
                    if(resetRequested){
                        step=0;nextStepFrame=writtenFrames;repeats.clear();returnPattern=null;resetRequested=false;
                    }
                }
                if(output.getPlayState()!=AudioTrack.PLAYSTATE_PLAYING)output.play();
                Arrays.fill(block,(short)0);
                for(int frame=0;frame<BLOCK;frame++){
                    long f=writtenFrames+frame;
                    if(playing){
                        double stepFrames=(double)sampleRate*60.0/(Math.max(50,bpm)*4.0);
                        // Advance by a fractional number of frames: no integer rounding drift.
                        if(f>=nextStepFrame){
                            Pattern p=current;int size=Math.max(1,p.bars*4);if(step>=size)step=0;
                            Pattern next=queued;boolean boundary=step==0||("nextMeasure".equals(changeMode)&&step%4==0)||("nextBar".equals(changeMode)&&step%4==0)||"immediate".equals(changeMode);
                            if(next!=null&&boundary){queued=null;returnPattern=next.returnAfterPlay?p:null;current=p=next;step=0;size=p.bars*4;listener.patternChanged(next.index);}
                            else if(step==0&&returnPattern!=null&&playStep>=0){current=p=returnPattern;returnPattern=null;size=p.bars*4;listener.patternChanged(p.index);}
                            if(step==0&&pendingBpm>0){bpm=pendingBpm;pendingBpm=0;stepFrames=(double)sampleRate*60.0/(bpm*4.0);}
                            playStep=step;if(step%4==0)beginClick((step/4)%4);scheduleFrame(f,p,step,stepFrames);
                            step++;if(step>=size)step=0;
                            nextStepFrame+=stepFrames;
                            // A BPM change may make a deadline fall in the past; reset on this frame.
                            if(nextStepFrame<f)nextStepFrame=f+stepFrames;
                        }
                        for(int r=repeats.size()-1;r>=0;r--)if(f>=repeats.get(r).frame){beginVoice(repeats.get(r).track,repeats.get(r).volume);repeats.remove(r);}
                    }
                    Integer key;while((key=triggerQueue.poll())!=null)beginVoice(key);
                    float left=0,right=0;if(clickIndex<clickFrames){double phase=clickIndex/(double)sampleRate;float c=(float)(Math.sin(2*Math.PI*clickFreq*phase)*Math.min(1,phase/.002)*Math.exp(-phase*170));left+=c*clickL;right+=c*clickR;clickIndex++;}
                    for(Voice v:voices){
                        Loaded s=v.sample;if(s==null)continue;
                        int i=(int)v.pos;if(i>=v.end||i>=s.frames){v.sample=null;continue;}
                        int j=Math.min(i+1,s.frames-1);
                        double frac=v.pos-i;
                        int ai=i*s.channels,aj=j*s.channels;
                        float l=(float)(s.data[ai]+(s.data[aj]-s.data[ai])*frac)/32768f;
                        float rr=s.channels==1?l:(float)(s.data[ai+1]+(s.data[aj+1]-s.data[ai+1])*frac)/32768f;
                        double fade=1;if(v.trimStart)fade=Math.min(fade,(v.pos-v.start)/(v.increment*sampleRate*.0015));if(v.trimEnd)fade=Math.min(fade,(v.end-v.pos)/(v.increment*sampleRate*.005));float env=(float)(Math.max(0,fade)*v.env);left+=l*v.left*env;right+=rr*v.right*env;v.env*=v.decay;
                        v.pos+=v.increment;
                        if(v.pos>=v.end||v.env<0.00003)v.sample=null;
                    }
                    // Soft clip shared output to avoid harsh integer overflow.
                    block[2*frame]=(short)(32767*Math.tanh(left));
                    block[2*frame+1]=(short)(32767*Math.tanh(right));
                }
                int index=0;
                while(alive&&index<block.length){
                    int n=output.write(block,index,block.length-index,AudioTrack.WRITE_BLOCKING);
                    if(n<=0){listener.error("AudioTrack write error "+n);break;}
                    index+=n;
                }
                writtenFrames+=index/2;
                int u=output.getUnderrunCount();
                if(u>underruns){underruns=u;Log.w(TAG,"Audio underruns="+u);}
            }
        }catch(Exception ex){Log.e(TAG,"render failed",ex);listener.error("Audio engine: "+ex.getMessage());}
        finally{if(output!=null){try{output.pause();output.flush();}catch(Exception ignored){}output.release();}}
    }
    private boolean anyVoice(){for(Voice v:voices)if(v.sample!=null)return true;return false;}

    /** Decode compressed/PCM audio into interleaved 16-bit PCM, max 60 s per pad.
     * Decode happens on the decoder worker, never on the audio render thread. */
    private Loaded decode(File file) throws Exception{
        MediaExtractor extractor=new MediaExtractor();MediaCodec codec=null;
        try{
            extractor.setDataSource(file.getAbsolutePath());
            MediaFormat input=null;int index=-1;
            for(int i=0;i<extractor.getTrackCount();i++){
                MediaFormat f=extractor.getTrackFormat(i);
                String mime=f.getString(MediaFormat.KEY_MIME);
                if(mime!=null&&mime.startsWith("audio/")){input=f;index=i;break;}
            }
            if(input==null)throw new IOException("No audio track");
            extractor.selectTrack(index);
            codec=MediaCodec.createDecoderByType(input.getString(MediaFormat.KEY_MIME));
            codec.configure(input,null,null,0);codec.start();
            MediaCodec.BufferInfo info=new MediaCodec.BufferInfo();
            int channels=Math.max(1,Math.min(2,input.containsKey(MediaFormat.KEY_CHANNEL_COUNT)?input.getInteger(MediaFormat.KEY_CHANNEL_COUNT):1));
            int rate=input.containsKey(MediaFormat.KEY_SAMPLE_RATE)?input.getInteger(MediaFormat.KEY_SAMPLE_RATE):48000;
            int maxFrames=Math.max(1,rate*60); // memory bounded per sample
            short[] data=new short[Math.min(maxFrames*channels,32768)];int count=0;
            boolean inputDone=false,outputDone=false;int stalled=0;
            while(!outputDone){
                if(!inputDone){int idx=codec.dequeueInputBuffer(10000);
                    if(idx>=0){ByteBuffer b=codec.getInputBuffer(idx);b.clear();int n=extractor.readSampleData(b,0);
                        if(n<0){codec.queueInputBuffer(idx,0,0,0,MediaCodec.BUFFER_FLAG_END_OF_STREAM);inputDone=true;}
                        else{codec.queueInputBuffer(idx,0,n,extractor.getSampleTime(),0);extractor.advance();}}
                }
                int out=codec.dequeueOutputBuffer(info,10000);
                if(out==MediaCodec.INFO_OUTPUT_FORMAT_CHANGED){
                    MediaFormat fmt=codec.getOutputFormat();
                    channels=Math.max(1,Math.min(2,fmt.getInteger(MediaFormat.KEY_CHANNEL_COUNT)));
                    rate=fmt.getInteger(MediaFormat.KEY_SAMPLE_RATE);
                    maxFrames=Math.max(1,rate*60);
                }else if(out>=0){
                    ByteBuffer buffer=codec.getOutputBuffer(out);
                    if(buffer!=null&&info.size>0){
                        buffer.position(info.offset);buffer.limit(info.offset+info.size);
                        buffer.order(ByteOrder.LITTLE_ENDIAN);
                        int encoding=codec.getOutputFormat().containsKey(MediaFormat.KEY_PCM_ENCODING)?codec.getOutputFormat().getInteger(MediaFormat.KEY_PCM_ENCODING):AudioFormat.ENCODING_PCM_16BIT;
                        int size=encoding==AudioFormat.ENCODING_PCM_FLOAT?info.size/4:info.size/2;
                        size=Math.min(size,maxFrames*channels-count);
                        if(size>0){
                            if(data.length<count+size)data=Arrays.copyOf(data,Math.min(maxFrames*channels,Math.max(count+size,data.length*2)));
                            for(int k=0;k<size;k++){
                                if(encoding==AudioFormat.ENCODING_PCM_FLOAT){float f=buffer.getFloat();data[count++]=(short)(32767*Math.max(-1,Math.min(1,f)));}
                                else data[count++]=buffer.getShort();
                            }
                        }
                    }
                    boolean eos=(info.flags&MediaCodec.BUFFER_FLAG_END_OF_STREAM)!=0;
                    codec.releaseOutputBuffer(out,false);
                    if(count>=maxFrames*channels&&!eos)throw new IOException("Sample exceeds 60 second native limit");if(eos)outputDone=true;
                }else if(++stalled>10000)throw new IOException("Audio decoder timeout");
            }
            if(count<channels)throw new IOException("Empty sample");
            return new Loaded(Arrays.copyOf(data,count-count%channels),channels,rate);
        }finally{if(codec!=null){try{codec.stop();}catch(Exception ignored){}codec.release();}extractor.release();}
    }
}
