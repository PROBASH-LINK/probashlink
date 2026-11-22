import {gatherIce,waitAudioConnection} from './calling';

export type CallAudio={answer:(offer:string)=>Promise<string>;mute:(muted:boolean)=>void;close:()=>void};

export async function staffCallAudio(audio:HTMLAudioElement):Promise<CallAudio>{
  const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
  const client=new RTCPeerConnection();
  stream.getTracks().forEach(track=>client.addTrack(track,stream));
  client.ontrack=event=>{
    audio.srcObject=event.streams[0]??new MediaStream([event.track]);
    void audio.play().catch(()=>{});
  };
  return {
    answer:async offer=>{
      await client.setRemoteDescription({type:'offer',sdp:offer});
      await client.setLocalDescription(await client.createAnswer());
      await gatherIce(client);
      return client.localDescription!.sdp;
    },
    mute:muted=>{stream.getAudioTracks().forEach(track=>{track.enabled=!muted;});},
    close:()=>{client.close();stream.getTracks().forEach(track=>track.stop());audio.srcObject=null;},
  };
}

/** Two independent browser peers with generated audio. No microphone or external ICE server. */
export async function mockCallAudio(){
  const context=new AudioContext();
  const caller=new RTCPeerConnection(),staff=new RTCPeerConnection();
  const oscillators:OscillatorNode[]=[];
  const toneOutputs:MediaStreamAudioDestinationNode[]=[];
  const receivers:HTMLAudioElement[]=[];
  for(const peer of [caller,staff]){
    peer.ontrack=event=>{
      const player=new Audio();
      player.volume=0.03;
      player.srcObject=event.streams[0]??new MediaStream([event.track]);
      receivers.push(player);
      void player.play().catch(()=>{});
    };
  }
  let closed=false;
  const addTone=(peer:RTCPeerConnection,hz:number)=>{
    const tone=context.createOscillator(),level=context.createGain(),destination=context.createMediaStreamDestination();
    tone.frequency.value=hz;level.gain.value=0.15;tone.connect(level).connect(destination);
    peer.addTrack(destination.stream.getAudioTracks()[0],destination.stream);
    tone.start();oscillators.push(tone);toneOutputs.push(destination);
  };
  const close=()=>{
    if(closed)return;
    closed=true;
    caller.close();staff.close();oscillators.forEach(tone=>tone.stop());toneOutputs.forEach(output=>output.disconnect());
    receivers.forEach(player=>{player.pause();player.srcObject=null;});
    void context.close();
  };
  try{
    await context.resume();
    addTone(caller,440);addTone(staff,660);
    await caller.setLocalDescription(await caller.createOffer());
    await gatherIce(caller);
    return {
      offer:caller.localDescription!.sdp,close,
      mute:(value:boolean)=>{staff.getSenders().forEach(sender=>{if(sender.track)sender.track.enabled=!value;});},
      answer:async (offer:string)=>{
        await staff.setRemoteDescription({type:'offer',sdp:offer});
        await staff.setLocalDescription(await staff.createAnswer());
        await gatherIce(staff);
        return staff.localDescription!.sdp;
      },
      connect:async(answer:string)=>{
        await caller.setRemoteDescription({type:'answer',sdp:answer});
        await Promise.all([waitAudioConnection(caller),waitAudioConnection(staff)]);
        const deadline=performance.now()+4000;
        while(!closed&&performance.now()<deadline){
          const audible=await Promise.all([caller,staff].map(async peer=>{
            const stats=await peer.getStats();
            return [...stats.values()].some(row=>row.type==='inbound-rtp'&&(row.kind==='audio'||row.mediaType==='audio')&&
              row.packetsReceived>0&&row.totalAudioEnergy>0.00001);
          }));
          if(audible.every(Boolean))return true;
          await new Promise(resolve=>setTimeout(resolve,60));
        }
        const diagnostics=await Promise.all([caller,staff].map(async peer=>[...(await peer.getStats()).values()]
          .filter(row=>['inbound-rtp','media-source'].includes(row.type)).map(({type,kind,packetsReceived,totalAudioEnergy,totalSamplesReceived,audioLevel})=>({type,kind,packetsReceived,totalAudioEnergy,totalSamplesReceived,audioLevel}))));
        console.warn('Mock audio verification incomplete '+JSON.stringify(diagnostics)+' '+context.state);
        return false;
      },
    };
  }catch(error){close();throw error;}
}
