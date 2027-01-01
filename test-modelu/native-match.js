import {createNativeRoom} from './native-room.js?v=6';
const axis=v=>typeof v==='number'&&Number.isFinite(v)?Math.max(-1,Math.min(1,v)):0;
const aim=v=>typeof v==='number'&&Number.isFinite(v)?Math.max(0,Math.min(1,v)):.5;
const kinds=['shoot','pass','switch','block','jump','pivot'];
const neutral=()=>({x:0,y:0,sprint:false});
const cleanInput=v=>({x:axis(v?.x),y:axis(v?.y),sprint:v?.sprint===true});
const cleanAction=a=>a&&kinds.includes(a.kind)?{kind:a.kind,x:aim(a.x),y:aim(a.y),ux:axis(a.ux),uy:axis(a.uy)}:null;
const finite=(n,min,max)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
export function validNativeState(s){
 return !!s&&[1,2].includes(s.half)&&[60,180,300,600,1800].includes(s.halfLength)&&finite(s.clock,0,s.halfLength)&&['play','halftime','finished'].includes(s.phase)&&Array.isArray(s.score)&&s.score.length===2&&s.score.every(n=>Number.isInteger(n)&&n>=0&&n<=2000)&&Array.isArray(s.players)&&s.players.length===14&&s.players.every((p,i)=>p&&p.id===i&&p.team===Math.floor(i/7)&&p.role===i%7&&finite(p.x,-30,30)&&finite(p.z,-40,40)&&finite(p.angle,-100,100)&&Number.isFinite(p.step)&&Number.isFinite(p.vx)&&Number.isFinite(p.vz))&&Array.isArray(s.selected)&&s.selected.length===2&&s.selected.every((n,i)=>Number.isInteger(n)&&n>=i*7&&n<i*7+7)&&s.ball&&finite(s.ball.x,-40,40)&&finite(s.ball.y,-10,20)&&finite(s.ball.z,-50,50)&&Number.isInteger(s.ball.owner)&&s.ball.owner>=-1&&s.ball.owner<14;
}
// Mirror the original-engine state into its original renderer. Stable player
// object identities preserve the owner and target relationships used by poses.
export function applyNativeState(M,s,me,dt=0){
 const k=dt>0?1-Math.exp(-dt*30):1,oldPhase=M.phase,oldHalf=M.half;
 const jump=oldPhase==='menu'||oldHalf!==s.half;
 for(let i=0;i<14;i++){
  const p=M.players[i],q=s.players[i];
  const x=p.x,z=p.z,ang=p.angle;
  Object.assign(p,q);
  if(!jump&&Math.hypot(x-q.x,z-q.z)<4){p.x=x+(q.x-x)*k;p.z=z+(q.z-z)*k;p.angle=ang+Math.atan2(Math.sin(q.angle-ang),Math.cos(q.angle-ang))*k;}
 }
 const lookup=i=>Number.isInteger(i)&&i>=0&&i<14?M.players[i]:null,b=s.ball;
 const old=M.ball,blend=!jump&&old.owner?.id===(b.owner<0?undefined:b.owner)&&Math.hypot(old.x-b.x,old.z-b.z)<5?k:1;
 M.ball={x:old.x+(b.x-old.x)*blend,y:old.y+(b.y-old.y)*blend,z:old.z+(b.z-old.z)*blend,owner:lookup(b.owner),flight:b.flight?{...b.flight,thrower:lookup(b.flight.thrower),target:lookup(b.flight.target)}:null};
 M.score=s.score.slice();M.half=s.half;M.halfLength=s.halfLength;M.clock=s.clock;M.phase=s.phase;M.difficulty=s.difficulty||'medium';M.selected=s.selected[me];M.restart=s.restart||0;M.manualKickoff=!!s.manualKickoff;M.goalPause=s.goalPause;M.setPiece=s.setPiece?{...s.setPiece,taker:lookup(s.setPiece.taker)}:null;
 // Keep the referee signal identity fixed throughout a decision close-up.
 if(!s.refSignal)M.refSignal=null;else if(!M.refSignal||M.refSignal.reason!==s.refSignal.reason||M.refSignal.age>s.refSignal.age+.1||M.refSignal.x!==s.refSignal.x||M.refSignal.z!==s.refSignal.z)M.refSignal={...s.refSignal};else Object.assign(M.refSignal,s.refSignal);
 M.tip=s.tip||'';M.tipTime=s.tipTime||0;
}
export function createNativeMatch(api,roomFactory=createNativeRoom){
 let engine=null,room=null,me=0,host=false,latest=null,remote=neutral(),remoteAt=0,seq=0,remoteSeq=-1,lastSend=0,lastInput=0,phase='',lastAction=0,matchLength=180;
 function onStart(info){me=info.me;host=info.host;matchLength=info.length;remote=neutral();remoteAt=0;seq=0;remoteSeq=-1;lastSend=0;lastInput=0;phase='';latest=null;api.started(me);if(host){engine=window.createOnlineMatch(info.length);latest=engine.nativeSnapshot();room.send({type:'matchState',state:latest});}}
 function onMessage(m){
  if(host&&engine){if(m.type==='matchInput'&&Number.isSafeInteger(m.seq)&&m.seq>remoteSeq){remoteSeq=m.seq;remote=cleanInput(m.input);remoteAt=performance.now();}
   if(m.type==='matchAction'&&performance.now()-lastAction>40){const a=cleanAction(m.action);if(a){lastAction=performance.now();engine.action(1,a);}}}
  else if(!host&&m.type==='matchState'&&validNativeState(m.state)){if(latest?.phase==='finished'&&m.state.phase==='play'){phase='';api.started(me);}latest=m.state;}
 }
 room=roomFactory({mode:'match',title:'Zápas 7 na 7 online',onStart,onMessage,onDisconnect(){engine=latest=null;api.stopped();}});
 return {
  get connected(){return room.connected;},get me(){return me;},
  tick(dt,input){
   if(!room.connected)return;
   const now=performance.now(),local=cleanInput(input);
   if(host&&engine){
    const opponent=now-remoteAt<600?remote:neutral();engine.tick([local,opponent],dt);latest=engine.nativeSnapshot();
    if(now-lastSend>=50||latest.phase!==phase){room.send({type:'matchState',state:latest},latest.phase===phase);lastSend=now;}
   }else if(now-lastInput>=45){room.send({type:'matchInput',seq:++seq,input:local},true);lastInput=now;}
   if(latest){api.apply(latest,me,host?0:dt);if(latest.phase!==phase){phase=latest.phase;api.phase(phase);room.showRestart?.(phase==='finished'&&host?()=>{engine=window.createOnlineMatch(matchLength);latest=engine.nativeSnapshot();phase='';api.started(me);room.send({type:'matchState',state:latest});}:null);}room.showBar('ONLINE · '+(me===0?'MODRÍ':'ČERVENÍ')+(phase==='halftime'?' · POLOČAS':phase==='finished'?' · KONEC':''));}
  },
  action(kind,data={}){if(!room.connected)return;const a=cleanAction({kind,...data});if(!a)return;if(host&&engine)engine.action(0,a);else room.send({type:'matchAction',action:a});},
  stop:()=>room.stop()
 };
}
