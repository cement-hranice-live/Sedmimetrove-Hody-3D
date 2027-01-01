import {createNativeRoom} from './native-room.js?v=6';
const shotTypes=['normal','bounce','spinLeft','spinRight','lob'];
// Original training calls its own ball/keeper physics on both devices. Only
// the host awards the result, avoiding contradictory scores after a late packet.
const finite=(x,a,b)=>typeof x==='number'&&Number.isFinite(x)&&x>=a&&x<=b;
const point=v=>Array.isArray(v)&&v.length===3&&v.every(x=>finite(x,-100,100));
function plan(p){return p&&finite(p.x,-3.6,3.6)&&finite(p.y,0,3.2)&&finite(p.power,30,100)&&shotTypes.includes(p.shotType)?{x:p.x,y:p.y,power:p.power,shotType:p.shotType,aimPad:!!p.aimPad}:null;}
function result(r){return r&&['goal','save','caught','miss','post','block'].includes(r.outcome)&&typeof r.message==='string'&&r.message.length<100&&point(r.position)&&(!r.velocity||point(r.velocity))&&(!r.goalPoint||point(r.goalPoint))&&point(r.spin)?r:null;}
export function createNativePenalty(api,roomFactory=createNativeRoom){
 let me=0,host=false,phase='waiting',turn=0,scores=[0,0],ready=[false,false],saved=false,room;
 const shooter=()=>turn%2;
 function inform(){if(room.connected){const yourTurn=me===shooter();room.showBar(phase==='finished'?'KONEC · '+scores[me]+' : '+scores[1-me]:'ONLINE · '+(yourTurn?'STŘELEC':'BRANKÁŘ')+' · '+Math.min(turn+1,10)+'/10 · '+scores[me]+' : '+scores[1-me]);}api.changed();}
 function chooseTurn(n,score){turn=n;scores=score.slice();saved=false;ready=[false,false];phase=n>=10?'finished':'aim';if(phase!=='finished')api.setRole(me===shooter()?'shooter':'keeper');else api.finished(scores[me],scores[1-me]);room.showRestart?.(phase==='finished'&&host?()=>{if(transmit({type:'penRestart'})){api.reset();chooseTurn(0,[0,0]);}}:null);inform();}
 function transmit(data){if(!room.send(data)){room.stop('Spojení se soupeřem bylo přerušeno.');return false;}return true;}
 function launch(p){phase='flight';saved=false;api.launch(p);inform();}
 function hostLaunch(p){if(!host||phase!=='aim')return;const readyPlan=plan(p);if(!readyPlan)return;if(transmit({type:'penShot',turn,plan:readyPlan}))launch(readyPlan);}
 function applySave(x,y,elapsed){if(phase!=='flight'||saved||![-1,0,1].includes(x)||![-1,0,1].includes(y))return false;saved=true;api.save(x,y,elapsed);return true;}
 function applyResult(r){phase='result';if(r.outcome==='goal')scores[shooter()]++;inform();}
 function advance(){if(host&&phase==='result'&&ready.every(Boolean)){const next=turn+1;if(transmit({type:'penNext',turn:next,scores}))chooseTurn(next,scores);}}
 function onMessage(m){
  if(host){
   if(m.turn!==turn)return;
   if(m.type==='penRequest'&&shooter()===1&&phase==='aim'){hostLaunch(m.plan);return;}
   if(m.type==='penSaveRequest'&&shooter()===0&&phase==='flight'&&applySave(m.x,m.y,finite(m.elapsed,0,2)?m.elapsed:0)){transmit({type:'penSave',turn,x:m.x,y:m.y,elapsed:m.elapsed});return;}
   if(m.type==='penReady'&&phase==='result'){ready[1]=true;advance();}
  }else{
   if(m.type==='penRestart'&&phase==='finished'){api.reset();chooseTurn(0,[0,0]);return;}
   if(m.type==='penNext'&&phase==='result'&&m.turn===turn+1&&Array.isArray(m.scores)&&m.scores.length===2&&m.scores.every(n=>Number.isInteger(n)&&n>=0&&n<=5)){chooseTurn(m.turn,m.scores);return;}
   if(m.turn!==turn)return;
   if(m.type==='penShot'&&(phase==='aim'||phase==='pending')){const p=plan(m.plan);if(p)launch(p);return;}
   if(m.type==='penSave'&&phase==='flight')applySave(m.x,m.y,m.elapsed);
   if(m.type==='penResult'&&phase==='flight'){const r=result(m.result);if(r){applyResult(r);api.result(r);}return;}
  }
 }
 room=roomFactory({mode:'pen',title:'7m hody online',onStart(info){me=info.me;host=info.host;api.reset();chooseTurn(0,[0,0]);},onMessage,onDisconnect(){phase='waiting';api.reset();inform();}});
 return {
  get authority(){return host&&room.connected;},
  get connected(){return room.connected;},
  get phase(){return phase;},
  canShoot(){return room.connected&&phase==='aim'&&me===shooter();},
  requestShot(p){if(!this.canShoot())return;const q=plan(p);if(!q)return;if(host)hostLaunch(q);else{phase='pending';inform();transmit({type:'penRequest',turn,plan:q});}},
  requestSave(x,y,elapsed){if(!room.connected||me===shooter()||!applySave(x,y,elapsed))return false;if(host)transmit({type:'penSave',turn,x,y,elapsed});else transmit({type:'penSaveRequest',turn,x,y,elapsed});return true;},
  complete(r){if(!host||phase!=='flight'||!result(r))return;if(transmit({type:'penResult',turn,result:r}))applyResult(r);},
  animationDone(){if(phase!=='result')return;if(host){ready[0]=true;advance();}else transmit({type:'penReady',turn});},
  stop:()=>room.stop()
 };
}
