/** Monotonic active-recording duration; paused time is never included. */
export class RecordingClock {
 private accumulated=0;
 private runningSince:number|null=null;
 start(now:number){this.accumulated=0;this.runningSince=now;}
 pause(now:number){if(this.runningSince!==null){this.accumulated+=Math.max(0,now-this.runningSince);this.runningSince=null;}}
 resume(now:number){if(this.runningSince===null)this.runningSince=now;}
 seconds(now:number){return Math.floor((this.accumulated+(this.runningSince===null?0:Math.max(0,now-this.runningSince)))/1000);}
}
