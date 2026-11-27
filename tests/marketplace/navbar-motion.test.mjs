import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source=readFileSync(new URL('../../src/components/market/navbar-motion.ts',import.meta.url),'utf8');
const scope={exports:{}};
vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,scope);
const {startNavbarMotion}=scope.exports;
function fixture(reduced=false,withGroup=false){
 let time=0,id=0,height=88,change;const frames=new Map(),timers=new Map(),listeners=new Map(),options=new Map(),properties=new Map();
 const media={matches:reduced,addEventListener:(_,fn)=>change=fn,removeEventListener:(_,fn)=>{if(change===fn)change=undefined;}};
 let observer,disconnected=false;
 const host={scrollY:0,requestAnimationFrame:fn=>{frames.set(++id,fn);return id;},cancelAnimationFrame:key=>frames.delete(key),setTimeout:(fn,delay)=>{timers.set(++id,{fn,at:time+delay});return id;},clearTimeout:key=>timers.delete(key),addEventListener:(name,fn,opts)=>{listeners.set(name,fn);options.set(name,opts);},removeEventListener:(name,fn)=>{if(listeners.get(name)===fn)listeners.delete(name);},matchMedia:()=>media,ResizeObserver:class{constructor(fn){observer=fn;}observe(){}disconnect(){disconnected=true;}}};
 const style={getPropertyValue:key=>properties.get(key)||'',setProperty:(key,value)=>properties.set(key,value),removeProperty:key=>properties.delete(key)};
 const header={dataset:{},closest:()=>({style}),getBoundingClientRect:()=>({height})};
 const groupListeners=new Map();
 const group=withGroup?{dataset:{},focused:false,menuOpen:false,getBoundingClientRect:()=>({height:height+44}),matches:()=>group.focused,querySelector:()=>group.menuOpen?{}:null,addEventListener:(name,fn)=>groupListeners.set(name,fn),removeEventListener:name=>groupListeners.delete(name)}:undefined;
 const cleanup=startNavbarMotion(header,host,group);
 return {group,groupListeners,host,header,frames,timers,listeners,options,properties,cleanup,scroll(y){host.scrollY=y;listeners.get('scroll')?.();},frame(){const queued=[...frames.values()];frames.clear();queued.forEach(fn=>fn());},tick(ms){time+=ms;for(const [key,timer]of timers)if(timer.at<=time){timers.delete(key);timer.fn();}},preference(value){media.matches=value;change?.();},resize(value){height=value;observer?.();},get disconnected(){return disconnected;}};
}
test('idle navbar schedules no animation and observes only passive events',()=>{
 const f=fixture();assert.equal(f.header.dataset.scrolling,'false');assert.equal(f.frames.size,0);assert.equal(f.timers.size,0);assert.equal(f.options.get('scroll').passive,true);assert.equal(f.options.get('resize').passive,true);f.cleanup();
});
test('scroll bursts coalesce to one frame and settle after the idle debounce',()=>{
 const f=fixture();for(let y=1;y<=20;y++)f.scroll(y);assert.equal(f.frames.size,1);f.frame();assert.equal(f.header.dataset.scrolling,'true');assert.equal(f.header.dataset.scrolled,'true');f.tick(159);assert.equal(f.header.dataset.scrolling,'true');f.tick(1);assert.equal(f.header.dataset.scrolling,'false');assert.equal(f.frames.size,0);assert.equal(f.timers.size,0);f.cleanup();
});
test('continued movement extends the idle deadline and upward movement also animates',()=>{
 const f=fixture();f.scroll(300);f.frame();f.tick(100);f.scroll(250);f.frame();f.tick(100);assert.equal(f.header.dataset.scrolling,'true');f.tick(60);assert.equal(f.header.dataset.scrolling,'false');f.scroll(0);f.frame();assert.equal(f.header.dataset.scrolled,'false');f.cleanup();
});
test('unchanged scroll coordinates do not create idle timers or pulses',()=>{
 const f=fixture();f.scroll(0);f.frame();assert.equal(f.header.dataset.scrolling,'false');assert.equal(f.timers.size,0);f.cleanup();
});
test('reduced motion keeps sticky geometry without installing a scroll animation listener',()=>{
 const f=fixture(true);assert.equal(f.listeners.has('scroll'),false);assert.equal(f.properties.get('--mk-sticky-offset'),'104px');f.scroll(100);assert.equal(f.frames.size,0);assert.equal(f.header.dataset.scrolling,'false');f.cleanup();
});
test('changing motion preference cancels pending work and permits a clean opt-in',()=>{
 const f=fixture();f.scroll(100);f.preference(true);assert.equal(f.frames.size,0);assert.equal(f.listeners.has('scroll'),false);assert.equal(f.header.dataset.scrolling,'false');f.preference(false);f.scroll(150);f.frame();assert.equal(f.header.dataset.scrolling,'true');f.preference(true);assert.equal(f.timers.size,0);f.cleanup();
});
test('responsive header height keeps anchor clearance current without scroll-time measurement',()=>{
 const f=fixture();f.resize(140);assert.equal(f.properties.get('--mk-sticky-offset'),'156px');f.scroll(100);f.frame();assert.equal(f.properties.get('--mk-sticky-offset'),'156px');f.cleanup();
});
test('cleanup cancels frames and timers and removes observers and listeners',()=>{
 const f=fixture();f.scroll(100);f.frame();f.scroll(120);f.cleanup();assert.equal(f.frames.size,0);assert.equal(f.timers.size,0);assert.equal(f.listeners.size,0);assert.equal(f.disconnected,true);assert.equal(f.properties.has('--mk-sticky-offset'),false);assert.equal(f.header.dataset.scrolling,'false');
});

test('combined utility and Navbar hide together on down scroll and reveal on up or idle',()=>{
 const f=fixture(false,true);assert.equal(f.properties.get('--mk-sticky-offset'),'148px');
 f.scroll(160);f.frame();assert.equal(f.group.dataset.hidden,'true');
 f.tick(174);assert.equal(f.group.dataset.hidden,'true');f.tick(1);assert.equal(f.group.dataset.hidden,'false');
 f.scroll(300);f.frame();f.scroll(280);f.frame();assert.equal(f.group.dataset.hidden,'false');f.cleanup();
});
test('open mobile menu, keyboard focus and reduced motion keep the combined header visible',()=>{
 const f=fixture(false,true);f.group.menuOpen=true;f.scroll(200);f.frame();assert.equal(f.group.dataset.hidden,'false');
 f.group.menuOpen=false;f.scroll(300);f.frame();assert.equal(f.group.dataset.hidden,'true');
 f.group.focused=true;f.groupListeners.get('focusin')();assert.equal(f.group.dataset.hidden,'false');
 f.scroll(400);f.frame();assert.equal(f.group.dataset.hidden,'false');
 f.group.focused=false;f.preference(true);assert.equal(f.group.dataset.hidden,'false');assert.equal(f.listeners.has('scroll'),false);
 f.cleanup();assert.equal(f.groupListeners.size,0);
});

test('small trackpad or touch increments retract the navbar and continued scrolling postpones reveal',()=>{
 const f=fixture(false,true);
 for(let y=1;y<=80;y++){f.scroll(y);f.frame();}
 assert.equal(f.group.dataset.hidden,'true');f.tick(150);f.scroll(81);f.frame();
 f.tick(174);assert.equal(f.group.dataset.hidden,'true');f.tick(1);assert.equal(f.group.dataset.hidden,'false');f.cleanup();
});
