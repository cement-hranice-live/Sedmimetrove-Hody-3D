/* Online adapter of the original 7v7 engine (test-modelu/match.html).
   Gameplay remains authority on the room host; the guest sends input only. */
(() => {
const axis=v=>typeof v==='number'&&Number.isFinite(v)?Math.max(-1,Math.min(1,v)):0;
const aimValue=v=>typeof v==='number'&&Number.isFinite(v)?Math.max(0,Math.min(1,v)):.5;
window.createOnlineMatch=function(length=180){
const goalNetDepth=v=>.91-.29*v;
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b)),dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const roles=['BRANKÁŘ','LEVÉ KŘÍDLO','LEVÁ SPOJKA','STŘEDNÍ SPOJKA','PRAVÁ SPOJKA','PRAVÉ KŘÍDLO','PIVOT'];
const lanes=[0,-8,-4.7,0,4.7,8,0];
// Six defenders cover distinct sectors along the straight and curved 6 m line.
const zoneSlots=[0,-6.5,-4.15,-1.45,4.15,6.5,1.45];
const matchDifficulty={
 easy:{zoneSpeed:2.65,challengeRange:2.15,step:1.08,challengeSpeed:2.95,stealRange:.64,stealChance:.23,stealDelay:1.65,intercept:.47,keeperSpeed:1.95,saveBonus:-.12,think:.48,tactics:.32,cover:.30,anticipate:.10,attackSpeed:3.00,patient:.32,accuracy:.46,blockChance:.08},
 medium:{zoneSpeed:3.25,challengeRange:2.70,step:1.48,challengeSpeed:3.65,stealRange:.75,stealChance:.36,stealDelay:1.20,intercept:.60,keeperSpeed:2.50,saveBonus:0,think:.30,tactics:.60,cover:.59,anticipate:.23,attackSpeed:3.25,patient:.57,accuracy:.68,blockChance:.20},
 hard:{zoneSpeed:3.75,challengeRange:3.15,step:1.85,challengeSpeed:4.05,stealRange:.84,stealChance:.46,stealDelay:1.02,intercept:.70,keeperSpeed:2.90,saveBonus:.09,think:.22,tactics:.80,cover:.78,anticipate:.34,attackSpeed:3.50,patient:.76,accuracy:.83,blockChance:.43},
 expert:{zoneSpeed:3.95,challengeRange:3.45,step:2.04,challengeSpeed:4.25,stealRange:.88,stealChance:.51,stealDelay:.91,intercept:.76,keeperSpeed:3.12,saveBonus:.13,think:.16,tactics:1,cover:.96,anticipate:.47,attackSpeed:3.68,patient:.90,accuracy:.95,blockChance:.62}
};
// Difficulty changes the opponent's decision quality; Cement always has capable
// supporting players, regardless of the opponent setting.
const homeProfile={...matchDifficulty.medium,think:.22,tactics:.85,cover:.78,anticipate:.32,attackSpeed:3.40};
const defenseProfile=team=>matchDifficulty[M.difficulty];
const difficultyNames={easy:'Lehká',medium:'Střední',hard:'Těžká',expert:'Expert'};
const JUMP_DURATION=.72,BLOCK_DURATION=.92;
function jumpLift(p){const t=clamp(1-(p.jumpTime||0)/JUMP_DURATION,0,1);return .43*4*t*(1-t)}
function blockWeight(p){const time=p.blockTime||0;return ease(Math.min((BLOCK_DURATION-time)/.12,time/.12))}
function clearPlayerActions(p){p.jumpTime=p.jumpCooldown=p.blockTime=p.blockCooldown=0}
function actionAllowed(p,action){if(M.phase!=='play'||M.restart>0||M.manualKickoff||M.setPiece||M.goalPause||!activePlayer(p)||p.role===0||p.throwAnim)return false;
 return action==='jump'?!(p.jumpCooldown>0):!(p.blockCooldown>0)&&(M.ball.owner?.team??M.ball.flight?.team)===1-p.team;
}
function startJump(p){p.jumpTime=JUMP_DURATION;p.jumpCooldown=1.04}
function startBlock(p){p.blockTime=BLOCK_DURATION;p.blockCooldown=1.22}

const M={difficulty:'medium',defensePlans:[null,null],carrierPlan:null,lastPass:null,players:[],score:[0,0],half:1,clock:0,halfLength:180,phase:'menu',selected:3,ball:{owner:null,flight:null,x:0,y:.12,z:0},restart:0,manualKickoff:false,tip:'',tipTime:0,seed:4001,aiWait:0,stealWait:0,selectWait:0,aimOwner:null,goalPause:null};
function random(){M.seed=(Math.imul(M.seed,1664525)+1013904223)>>>0;return M.seed/4294967296}
const direction=team=>(team===0?1:-1)*(M.half===1?1:-1);
function teamPlayers(team){return M.players.filter(p=>p.team===team)}
const activePlayer=p=>!!p&&!(p.penaltyRemaining>0);
function field(team){return teamPlayers(team).filter(p=>p.role!==0&&activePlayer(p))}
function keeper(team){return M.players.find(p=>p.team===team&&p.role===0)}
function nearest(list,point){return list.reduce((best,p)=>!best||dist(p,point)<dist(best,point)?p:best,null)}
function note(text,time=1.5){M.tip=text;M.tipTime=time}
function ownGoal(team){return -direction(team)*20}
function inArea(x,z,margin=0){return Math.hypot(Math.max(0,Math.abs(x)-1.5),20-Math.abs(z))<6+margin}
// Measure from the attacked goal: the 6 m and 9 m lines are straight in
// front of the goal and curved toward the wings.
const OPPONENT_SHOT_MIN=6.20,OPPONENT_SHOT_MAX=9.35;
function attackingArc(point,team){return Math.hypot(Math.max(0,Math.abs(point.x)-1.5),20-point.z*direction(team))}
function opponentShotAllowed(p){const range=attackingArc(p,p.team);return p.role!==0&&activePlayer(p)&&range>=OPPONENT_SHOT_MIN&&range<=OPPONENT_SHOT_MAX}
function arcDepth(x,radius){return 20-Math.sqrt(Math.max(.12,radius*radius-Math.pow(Math.max(0,Math.abs(x)-1.5),2)))}

function legal(p,x,z){x=clamp(x,-9.65,9.65);z=clamp(z,-19.65,19.65);
 if(p.role===0){const g=ownGoal(p.team);return {x:clamp(x,-2.5,2.5),z:clamp(z,g>0?g-3.8:g+.35,g>0?g-.35:g+3.8)}}
 if(inArea(x,z,.24)){
  const s=Math.sign(z)||1,base=clamp(x,-1.5,1.5),dx=x-base,dz=20-Math.abs(z),r=Math.hypot(dx,dz)||.001,k=6.25/r;
  x=clamp(base+dx*k,-9.65,9.65);z=s*(20-dz*k);
 }return {x,z:clamp(z,-19.65,19.65)}
}
function startMatch(length=180,difficulty=M.difficulty){M.difficulty=Object.hasOwn(matchDifficulty,difficulty)?difficulty:'medium';M.halfLength=length;M.half=1;M.clock=0;M.score=[0,0];M.players=[];M.seed=4001;M.selected=[3,10];M.selectWait=[0,0];M.aimOwner=null;M.goalPause=null;M.attackPlan=null;M.defensePlans=[null,null];M.carrierPlan=null;M.lastPass=null;M.setPiece=null;M.teamWarnings=[0,0];M.refSignal=null;
 for(let team=0;team<2;team++)for(let role=0;role<7;role++)M.players.push({id:team*7+role,team,role,x:0,z:0,vx:0,vz:0,angle:0,step:0,action:0,hold:0});
 M.phase='play';kickoff(0,'ZAČÁTEK ZÁPASU');
}
function setOwner(p,announce=false){const flight=M.ball.flight,caught=flight?.kind==='pass'&&flight.target===p;M.lastPass=caught?{from:flight.thrower?.id,to:p.id,team:p.team,at:M.clock}:null;M.carrierPlan=null;p.catchTime=caught?.28:0;M.ball.owner=p;M.ball.flight=null;p.hold=0;p.staticHold=0;M.aiWait=.38;M.ball.x=p.x;M.ball.z=p.z;M.ball.y=1.1;
 selectNearestBall(true);
 if(announce)note(p.team===0?'CEMENT ZÍSKAL MÍČ':'MÍČ PRO SOUPEŘE',.8)
}
function kickoff(team,msg){M.setPiece=null;for(const p of M.players){const dir=direction(p.team);p.x=lanes[p.role]*.86;p.z=p.role===0?ownGoal(p.team)-Math.sign(ownGoal(p.team))*1.1:-dir*(p.role===6?3.2:7+Math.abs(p.x)*.24);if(p.role!==0&&p.team!==team){const t=zoneBase(p,0);p.x=t.x;p.z=t.z}p.vx=p.vz=0;p.angle=dir<0?Math.PI:0;p.action=0;p.keeperSave=null;p.throwAnim=null;p.catchTime=0;p.motion=null;p.step=0;clearPlayerActions(p);}
 M.goalPause=null;M.attackPlan=null;M.defensePlans=[null,null];M.carrierPlan=null;M.lastPass=null;const p=field(team).find(p=>p.role===3)||field(team)[0];p.x=0;p.z=0;setOwner(p);M.manualKickoff=true;M.restart=0;M.stealWait=1.4;note(msg,1.7)
}
function move(p,tx,tz,dt,speed){let dx=tx-p.x,dz=tz-p.z,l=Math.hypot(dx,dz),v=Math.min(speed,l/dt);
 if(l>.001){dx*=v/l;dz*=v/l}else dx=dz=0;
 const oldX=p.x,oldZ=p.z,pt=legal(p,p.x+dx*dt,p.z+dz*dt);p.x=pt.x;p.z=pt.z;p.vx=(p.x-oldX)/dt;p.vz=(p.z-oldZ)/dt;
 const moveSpeed=Math.hypot(p.vx,p.vz);
 // Shorter, quicker steps at walking speed and longer strides at a run.
 // Advance the animation by actual distance, not time spent pushing the joystick.
 p.step+=moveSpeed*dt*(p.role===0?2.7:4.05+1.85*(1-clamp(moveSpeed/3.8,0,1)));
 if(moveSpeed>.10){const ang=Math.atan2(p.vx,p.vz),delta=Math.atan2(Math.sin(ang-p.angle),Math.cos(ang-p.angle));p.angle+=delta*Math.min(1,dt*12)}
}
// Predict short movements instead of evaluating only the current frame.
function predicted(p,time=.25){return {x:p.x+(p.vx||0)*time,z:p.z+(p.vz||0)*time}}
function roomAt(point,opponents,time=0){let gap=5;for(const e of opponents)gap=Math.min(gap,dist(point,time?predicted(e,time):e));return gap}
// Evaluate the complete passing corridor; endpoints are covered by roomAt.
function corridor(from,to,opponents,time=0){
 const dx=to.x-from.x,dz=to.z-from.z,l2=dx*dx+dz*dz;if(l2<.04)return 0;
 let clearance=4;
 for(const e0 of opponents){
  const e=time?predicted(e0,time):e0,t=clamp(((e.x-from.x)*dx+(e.z-from.z)*dz)/l2,0,1);
  if(t>.12&&t<.96)clearance=Math.min(clearance,Math.hypot(e.x-from.x-dx*t,e.z-from.z-dz*t));
 }return clearance;
}
// Shot quality models goal angle, distance, the closest defender, and whether
// a throwing lane to the goal is open. It doesn't peek at the save RNG.
function shotQuality(p,team,opponents=field(1-team)){
 const dir=direction(team),goal={x:0,z:dir*20},depth=Math.max(.35,20-p.z*dir),d=dist(p,goal);
 const openness=clamp(depth/Math.max(.4,d),0,1),space=roomAt(p,opponents,.12);
 const lane=Math.max(corridor(p,{x:-1.1,z:goal.z},opponents,.10),corridor(p,{x:1.1,z:goal.z},opponents,.10));
 let quality=.80-clamp((d-6)*.055,0,.60)-(.20*(1-openness))+.13*clamp((space-.8)/2,0,1)-.18*(1-clamp(lane/.9,0,1));
 if(space<.84)quality-=.17*(1-space/.84);
 return clamp(quality,0,1);
}
function passingOptions(p,ux=0,uz=0){
 const dir=direction(p.team),opponents=field(1-p.team),profile=defenseProfile(p.team),input=Math.hypot(ux,uz),directional=input>.2;
 const choices=[];
 for(const q of field(p.team)){
  if(q===p)continue;
  const lead=legal(q,q.x+(q.vx||0)*profile.anticipate,q.z+(q.vz||0)*profile.anticipate),d=dist(p,lead);
  const progress=(lead.z-p.z)*dir,open=roomAt(lead,opponents,profile.anticipate),lane=corridor(p,lead,opponents,profile.anticipate);
  const dot=d>.01&&directional?((lead.x-p.x)*ux+(lead.z-p.z)*uz)/(d*input):0;
  const quality=shotQuality(lead,p.team,opponents),safe=clamp(lane/1.4,0,1)*clamp(open/1.55,0,1);
  let score=1.1*Math.min(open,3.8)+1.55*Math.min(lane,2.4)+progress*(.19+.09*profile.tactics)-d*.12+quality*(.65+profile.tactics*2.35);
  if(lane<.85)score-=2.7*(.85-lane)/.85;
  if(d<1.10)score-=3;if(d>20)score-=(d-20)*.50;
  if(q.role===6&&lead.z*dir>11&&lane>.85&&open>.8)score+=.65;
  if(p.role===0&&d>15)score-=(d-15)*.27;
  if(!directional){
   const current=attackingArc(p,p.team),next=attackingArc(lead,p.team),approach=current-next;
   // Prefer forward options during transition, then open players on the arc.
   if(current>OPPONENT_SHOT_MAX)score+=clamp(approach,-7,7)*(.30+.20*profile.tactics)+(next<=OPPONENT_SHOT_MAX?1.25*safe:0);
   else score+=(next<=OPPONENT_SHOT_MAX?.9*safe:-clamp((next-OPPONENT_SHOT_MAX)*.26,0,1.8))+(next<7.6?.4*safe:0);
  }
  if(!directional&&M.lastPass?.to===p.id&&M.lastPass.from===q.id&&M.clock-M.lastPass.at<2.1)score-=1.1;
  if(!directional&&p.team===1&&profile.tactics<.75)score+=(1-profile.tactics)*.40*Math.sin(M.seed*.001+q.id*2.7+M.clock);
  if(directional)score+=6.2*dot-(dot<-.15?2.3:0);
  choices.push({q,score,safe,quality,progress,lane,open});
 }
 return choices.sort((a,b)=>b.score-a.score);
}
function passChoice(p,ux=0,uz=0){return passingOptions(p,ux,uz)[0]?.q}
// Lightweight two-bone poses shared by the rendered players and the ball release.
const mix=(a,b,t)=>a+(b-a)*t, ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
const mix3=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
function jointIK(a,b,l1,l2,hint){
 let v=b.map((n,i)=>n-a[i]),d=Math.hypot(...v)||.0001;v=v.map(n=>n/d);
 d=clamp(d,Math.abs(l1-l2)+.002,l1+l2-.002);
 const along=(l1*l1-l2*l2+d*d)/(2*d),bend=Math.sqrt(Math.max(0,l1*l1-along*along)),dot=hint.reduce((n,x,i)=>n+x*v[i],0);
 let h=hint.map((n,i)=>n-dot*v[i]),hl=Math.hypot(...h);
 if(hl<.001){h=[-v[1],v[0],0];hl=Math.hypot(...h)||1}
 h=h.map(n=>n/hl);
 return {mid:a.map((n,i)=>n+v[i]*along+h[i]*bend),end:a.map((n,i)=>n+v[i]*d)};
}
function localToMatch(p,a,angle=p.angle){const sn=Math.sin(angle),cs=Math.cos(angle);return [p.x+a[0]*cs+a[2]*sn,a[1],p.z-a[0]*sn+a[2]*cs]}
function throwKey(t,shot){
 const up=shot?.15:0;
 const keys=[[0,[.18,1.22,.35],[-.13,1.23,.34]],[.27,[.32,1.45+up,-.06],[-.15,1.40,.36]],[.62,[.30,1.67+up,-.22],[-.21,1.47,.36]],[1,[.21,1.79+up,.41],[-.27,1.34,.24]],[1.28,[.05,1.48,.46],[-.26,1.20,.13]],[1.62,[-.10,1.19,.28],[-.23,1.08,.08]],[2.05,[.23,1.10,.13],[-.23,1.09,.12]]];
 const end=keys.length-1;
 for(let i=1;i<keys.length;i++)if(t<=keys[i][0]){const a=keys[i-1],b=keys[i],k=ease((t-a[0])/(b[0]-a[0]));return [mix3(a[1],b[1],k),mix3(a[2],b[2],k)].map(v=>[-v[0],v[1],v[2]])}
 return [keys[end][1],keys[end][2]].map(v=>[-v[0],v[1],v[2]]);
}
function fieldPose(p,holder=false,defending=false,receiver=false,override=null){
 const m=p.motion||{x:0,z:0,def:defending?1:0,hold:holder?1:0,receive:0,breath:0},tr=override||p.throwAnim;
 const sn=Math.sin(p.angle),cs=Math.cos(p.angle),vx=m.x*cs-m.z*sn,vz=m.x*sn+m.z*cs,vel=Math.hypot(vx,vz),run=clamp(vel/3.8,0,1),move=clamp(vel/.65,0,1),sideMove=vel>.01?vx/vel:0,forward=vel>.01?vz/vel:0;
 const def=p.role===0?Math.max(.7,m.def):m.def,hold=holder?Math.max(m.hold,.65):m.hold,receive=m.receive,throwT=tr?tr.age/tr.windup:0,shot=tr?.kind==='shot';
 const throwWeight=tr?1-ease((throwT-1.6)/.45):0,prep=tr?Math.sin(Math.PI*clamp(throwT/.85,0,1)):0;
 const manualJump=jumpLift(p),blocking=blockWeight(p)*(1-hold)*(1-throwWeight);
 const jump=Math.max(manualJump,shot&&tr?.jump?Math.sin(Math.PI*clamp((throwT-.48)/1.50,0,1))*.29:0);
 const gait=p.step,weight=Math.sin(gait)*move;
 // A defender stays low and shuffles laterally instead of crossing the feet.
 const shuffle=def*ease((Math.abs(sideMove)-.20)/.65)*(1-throwWeight),strideBlend=ease(vel/.75);
 const breath=.005*Math.sin(m.breath||0)*(1-move)*(1-throwWeight);
 const bob=(.007+.018*run)*(1-.55*shuffle)*Math.cos(gait*2)*strideBlend,root=-.085*def-.035*run-.045*prep-.025*shuffle+bob+jump+breath;
 const drive=tr?Math.sin(Math.PI*clamp((throwT-.70)/.75,0,1))*throwWeight:0;
 const coil=tr?Math.sin(Math.PI*clamp(throwT/.85,0,1))*throwWeight:0;
 const pitch=.13*forward*run+.105*def+.12*drive-.045*coil,roll=-.075*sideMove*run+.022*weight-.035*coil+.035*drive;
 const twist=-.12*weight*(1-.82*def)-.28*coil+.24*drive,ct=Math.cos(twist),st=Math.sin(twist);
 const torso=(x,y,z)=>{const a=clamp((y-1)/.45,0,1),tx=x+(x*ct+z*st-x)*a,tz=z+(-x*st+z*ct-z)*a;return [tx+roll*(y-1),y+root,tz+pitch*(y-1)]};
 const limbs=[];
 for(const side of [-1,1]){
  const phase=((p.step/(2*Math.PI)+(side===1?.5:0))%1+1)%1;
  const stanceEnd=mix(.63,.55,run)+.07*shuffle,stance=phase<stanceEnd,u=stance?phase/stanceEnd:(phase-stanceEnd)/(1-stanceEnd);
  const travel=stance?mix(1,-1,u):mix(-1,1,ease(u)),lift=stance?0:Math.sin(Math.PI*u)*(.08+.13*run)*(1-.62*shuffle)*strideBlend;
  const stride=(.11+.30*run)*(1-.20*def)*strideBlend,wide=.115+.105*def+.035*shuffle;
  const hip=[side*.107+.032*weight*(1-.50*shuffle),.98+root,0];
  // In a side shuffle the trailing foot closes the gap, never crosses the leading foot.
  const lateral=travel*mix(stride,Math.min(stride,.15),shuffle)*sideMove;
  const ankle=[side*Math.max(.075,wide+side*lateral),.12+lift+jump,travel*stride*forward+.025];
  const footPitch=(stance?-.07*Math.sin(Math.PI*u):.25*Math.sin(2*Math.PI*u))*strideBlend*(1-.80*shuffle)*(1-throwWeight);
  if(tr){ankle[2]=mix(ankle[2],side===1?.20:-.16,throwWeight*.85);ankle[1]+=jump>0?(side===1?.075:.02)*Math.sin(Math.PI*clamp(throwT/2,0,1)):0}
  const leg=jointIK(hip,ankle,.445,.425,[side*.09,0,1]);
  const shoulder=torso(side*.22,1.48,0),swing=-travel*(.13+.16*run)*strideBlend*mix(.55,1,Math.abs(forward))*(1-.65*shuffle);
  // Opposite arm/leg swing; elbows bend more at speed, and stay beside the ribs.
  const runnerHand=torso(side*(.234-.012*run),1.065+.205*run+.078*Math.max(0,swing/.29),.040+.125*run+swing*1.10);
  let hand=runnerHand;
  // Keep a high guard while planted or shuffling; on a forward sprint the
  // arms return to a compact running action.
  const guardWeight=p.role===0?def:def*Math.max(.76*shuffle,1-.88*ease((vel-.20)/2.15));
  const lead=side*sideMove*shuffle;
  const guard=torso(side*(p.role===0?.37:mix(.32,.255,move)+.065*Math.max(0,lead)),1.44+.12*(1-run)+.045*lead,.30+.06*shuffle);
  hand=mix3(hand,guard,guardWeight);
  const dribblePhase=((p.step/(Math.PI*1.65))%1+1)%1;
  // The dribbling hand pushes the ball down, then waits above it for the rebound.
  const push=Math.sin(Math.PI*clamp(dribblePhase/.45,0,1));
  const carry=side===-1?torso(-.235,1.21-.19*strideBlend*push,.35+.06*strideBlend):mix3(torso(.13,1.19,.34),runnerHand,strideBlend*.93);
  hand=mix3(hand,carry,hold);
  const catchWeight=holder?clamp((p.catchTime||0)/.28,0,1):receive*(1-hold);
  hand=mix3(hand,torso(side*.145,1.30,.45),catchWeight);
  if(blocking>0)hand=mix3(hand,torso(side*.27,1.99,.17),blocking);
  if(tr){const k=throwKey(throwT,shot)[side===-1?0:1];hand=mix3(hand,torso(...k),throwWeight)}
   else if(!holder&&hold<.25&&receive<.25){hand[0]=side*Math.max(.20+.018*run,side*hand[0]);}
  // Choose the elbow bend behind / below the shoulder rather than out sideways.
  // Keep the outward bend for the keeper, planted blocking and overhead throw only.
  const outward=Math.max(guardWeight*(p.role===0?1:.55),throwWeight);
  const hint=mix3([side*.035,-.85,-.65],[side*.80,-.52,-.13],outward);
  const arm=jointIK(shoulder,hand,.295,.275,hint);
  limbs.push({side,hip,knee:leg.mid,foot:leg.end,footPitch,shoulder,elbow:arm.mid,hand:arm.end});
 }
 const right=limbs[0].hand,left=limbs[1].hand;
 const dribblePhase=((p.step/(Math.PI*1.65))%1+1)%1;
 const moving=strideBlend*(1-clamp((p.catchTime||0)/.28,0,1));
 // A smooth falling/rising arc with a sharp change of direction at floor contact.
 const bounce=Math.pow(1-Math.abs(2*dribblePhase-1),2);
 let ballLocal=tr?right.map((n,i)=>n+(i===2?.065:0)):mix3(left,right,.5+.5*moving);
 if(!tr){ballLocal=[ballLocal[0],mix(ballLocal[1]+.045,.105,bounce*moving),ballLocal[2]+.075+.045*bounce*moving]}
 return {limbs,root,pitch,roll,twist,torso,ballLocal};
}
function syncMotion(p,dt,attackTeam){
 const m=p.motion||(p.motion={x:0,z:0,def:0,hold:0,receive:0,breath:(p.id||0)*.81});
 m.breath=((m.breath||0)+dt*2.2)%(Math.PI*2);
 const t=1-Math.exp(-dt*13),owner=M.ball.owner===p,receiving=M.ball.flight?.target===p&&M.ball.flight.kind==='pass'&&dist(p,M.ball)<2.7;
 m.x=mix(m.x,p.vx,t);m.z=mix(m.z,p.vz,t);m.def=mix(m.def,p.role!==0&&attackTeam!==undefined&&attackTeam!==p.team?1:0,t);
 m.hold=mix(m.hold,owner?1:0,t);m.receive=mix(m.receive,receiving||p.catchTime>0?1:0,t);
 p.catchTime=Math.max(0,(p.catchTime||0)-dt);
 for(const key of ['jumpTime','jumpCooldown','blockTime','blockCooldown'])p[key]=Math.max(0,(p[key]||0)-dt);
 if(owner)p.blockTime=0;
 if(p.throwAnim){p.throwAnim.age+=dt;if(p.throwAnim.age>=p.throwAnim.windup*2.08)p.throwAnim=null}
}
function launch(p,kind,target,x,z,y){
 // Final invariant: no red-team shot can be launched outside the real shooting zone.
 if(kind==='shot'&&!opponentShotAllowed(p)&&M.setPiece?.kind!=='seven')return false;
 const setPiece=M.setPiece?.taker===p?M.setPiece.kind:null;M.setPiece=null;const d=Math.hypot(x-p.x,z-p.z),windup=kind==='shot'?.36:.26,angle=Math.atan2(x-p.x,z-p.z);p.action=.35;p.throwAnim={kind,age:0,windup,angle,startAngle:p.angle,jump:kind==='shot'&&!setPiece&&p.role!==0&&d<13};p.vx=p.vz=0;
 const release=fieldPose(p,false,false,false,{...p.throwAnim,age:windup}),xyz=localToMatch(p,release.ballLocal,angle),from={x:xyz[0],y:xyz[1],z:xyz[2]};
 M.ball.owner=null;M.ball.flight={kind,setPiece,team:p.team,from,to:{x,y,z},target,thrower:p,elapsed:-windup,duration:clamp(d/(kind==='shot'?20:13),.18,kind==='shot'?1.0:1.25),checked:false};M.aiWait=.45;M.stealWait=.35;
 if(kind==='shot'){
  const g=keeper(1-p.team),f=M.ball.flight,t=clamp((g.z-from.z)/(z-from.z||.001),.12,1);
  g.keeperSave={goalY:y,x:from.x+(x-from.x)*t,y:from.y+(y-from.y)*t+Math.sin(Math.PI*t)*.40,z:g.z,age:-windup,at:t*f.duration,duration:f.duration};
 }
 note(kind==='shot'?'STŘELA!':'PŘIHRÁVKA',.65);return true
}
function pass(p,ux=0,uz=0,target=null){if(M.ball.owner!==p||M.setPiece?.kind==='seven'||(M.setPiece&&M.setPiece.ready>0))return;const q=target??passChoice(p,ux,uz);if(q&&activePlayer(q)&&q.team===p.team&&q.role!==0&&q!==p){M.manualKickoff=false;launch(p,'pass',q,q.x,q.z,1.35);selectNearestBall(true);if(target&&q.role===6)note('PŘIHRÁVKA NA PIVOTA',.85)}}
function shoot(p,aim=0,aimPoint=null){if(M.ball.owner!==p||p.role===0||(M.setPiece&&M.setPiece.ready>0))return;const dir=direction(p.team),gz=dir*20,d=Math.hypot(p.x,gz-p.z),g=keeper(1-p.team);
 const targetX=clamp(Math.abs(aim)>.2?aim*1.12:(g.x>.1?-1:1)*(.78+random()*.29),-1.28,1.28);
 const miss=clamp((d-7)*.018+Math.abs(p.x)*.021,.04,.57);
 const spread=.09+clamp((d-6)*.013,0,.24);
 const x=aimPoint?aimPoint.x+(random()-.5)*spread:targetX+(random()<miss?(random()<.5?-1:1)*(1.2+random()*.9):(random()-.5)*.30);
 const y=aimPoint?aimPoint.y+(random()-.5)*spread:clamp(.42+random()*1.14+(random()<miss*.12?1.5:0),.25,2.45);
 return launch(p,'shot',null,x,gz,y)
}
function controlPlayer(team=0){const p=M.players[M.selected[team]];return p?.team===team&&activePlayer(p)?p:(field(team)[2]||field(team)[0]||keeper(team));}
function selectNearestBall(force=false){
 for(const team of [0,1]){
  const own=M.ball.owner,receiving=M.ball.flight?.kind==='pass'&&M.ball.flight.team===team?M.ball.flight.target:null;
  const q=own?.team===team?own:receiving||nearest(field(team),own||M.ball);
  if(!q||q.id===M.selected[team])continue;
  const p=controlPlayer(team),point=own||M.ball;
  const immediate=force||receiving||!activePlayer(p)||p.role===0;
  if(!immediate&&(p.jumpTime>0||p.blockTime>0))continue;
  if(immediate||(!M.selectWait[team]&&dist(p,point)-dist(q,point)>.45)){M.selected[team]=q.id;M.selectWait[team]=.28;}
 }
}
function switchPlayer(team){const p=controlPlayer(team),owner=M.ball.owner;if(owner?.team===team){M.selected[team]=owner.id;return;}
 const q=nearest(field(team).filter(q=>q!==p),owner||M.ball);if(q){M.selected[team]=q.id;M.selectWait[team]=.9;}
}
// Referee: spatial checks use the same curved court geometry as the game.
function outsideFreeLine(x,z,team,r=9.25){
 const dir=direction(team),goal=dir*20,base=clamp(x,-1.5,1.5),dx=x-base;let depth=(goal-z)*dir;const d=Math.hypot(dx,depth);
 if(depth>=0&&d<r){const f=r/Math.max(.001,d);x=clamp(base+dx*f,-9.6,9.6);depth=Math.sqrt(Math.max(0,r*r-Math.max(0,Math.abs(x)-1.5)**2));z=goal-dir*depth}
 return {x:clamp(x,-9.6,9.6),z:clamp(z,-19.6,19.6)};
}
function clearScoringChance(o,offender){
 const dir=direction(o.team),depth=20-o.z*dir;
 if(depth<6.2||depth>8.6||Math.abs(o.x)>4.4)return false;
 const approaching=(o.vz||0)*dir>.25||Math.cos(o.angle)*dir>.48;
 if(!approaching)return false;
 const other=field(1-o.team).filter(p=>p!==offender),goalZ=dir*20;
 return !other.some(p=>(p.z-o.z)*dir>.05&&dist(p,o)<2.1&&Math.abs(p.x-o.x)<1.15)&&Math.max(corridor(o,{x:-1.05,z:goalZ},other,.08),corridor(o,{x:1.05,z:goalZ},other,.08))>.70;
}
function awardSetPiece(team,spot,kind='free',reason='FAUL',preferred=null,card=null,offender=null){
 const culprit=offender?{team:offender.team,number:offender.role+1+7*(offender.substitute||0)}:null;
 const dir=direction(team),goal=dir*20,place=kind==='seven'?{x:0,z:dir*12.75}:outsideFreeLine(spot.x,spot.z,team);
 const taker=preferred?.team===team&&preferred.role!==0&&activePlayer(preferred)?preferred:nearest(field(team),place);
 M.manualKickoff=false;M.restart=0;M.aimOwner=null;M.phase='play';M.attackPlan=null;M.defensePlans=[null,null];M.carrierPlan=null;
 for(const p of M.players){p.vx=p.vz=0;p.throwAnim=null;p.keeperSave=null;p.catchTime=0;p.motion=null;p.action=0;clearPlayerActions(p);if(p===taker||!activePlayer(p))continue;
  if(p.role===0){if(kind==='seven'&&p.team!==team){p.x=0;p.z=goal-dir*1.05;p.angle=direction(p.team)<0?Math.PI:0}continue}
  if(kind==='seven'){const x=lanes[p.role]*.86+(p.role===6?1.8:0),z=dir*(p.team===team?8.3:9.5);p.x=x;p.z=z}
  else if(p.team===team){const a=outsideFreeLine(p.x,p.z,team);p.x=a.x;p.z=a.z}
  const min=kind==='seven'?3.25:p.team!==team?3.15:.65,dx=p.x-place.x,dz=p.z-place.z,d=Math.hypot(dx,dz);
  if(d<min){const angle=d>.001?Math.atan2(dx,dz):p.role*1.2;let pt=legal(p,place.x+Math.sin(angle)*min,place.z+Math.cos(angle)*min);
   if(dist(pt,place)<min-.04)pt=legal(p,place.x,place.z-dir*min);
   if(p.team===team||kind==='seven')pt=outsideFreeLine(pt.x,pt.z,team);
   p.x=pt.x;p.z=pt.z}
  p.angle=Math.atan2(place.x-p.x,place.z-p.z);
 }
 taker.x=place.x;taker.z=place.z;taker.angle=Math.atan2(-place.x,goal-place.z);setOwner(taker);
 const label=kind==='seven'?'7M HOD':'VOLNÝ HOD',side=team===0?'CEMENT':'SOUPEŘ';
 const duration=card?4.75:kind==='seven'?3.45:2.55;
 M.setPiece={team,taker,kind,ready:duration,wait:0,label:reason+' • '+label+' • '+side};
 M.refSignal={team,kind,card,reason,restartLabel:label,culprit,x:place.x,z:place.z,age:0,duration};
 M.stealWait=1.1;note(M.setPiece.label,duration);
}
function personalPenalty(p,severe){
 // A card is reserved for a clearly reckless or repeated infringement.
 // Ordinary technical/tactical fouls are handled with a free throw alone.
 if(!severe){
  p.cautionsSinceCard=(p.cautionsSinceCard||0)+1;
  if(!p.warned&&M.teamWarnings[p.team]<3&&!(p.suspensions>0)){p.warned=true;p.cautionsSinceCard=0;M.teamWarnings[p.team]++;return 'yellow'}
  if(p.cautionsSinceCard<2)return null;
 }
 if(field(p.team).length<=2)return null;
 p.cautionsSinceCard=0;p.suspensions=(p.suspensions||0)+1;p.penaltyRemaining=120;p.vx=p.vz=0;p.throwAnim=null;clearPlayerActions(p);
 if(p.suspensions>=3){p.disqualified=true;return 'red'}return 'two';
}
function updatePenalties(dt){for(const p of M.players){if(!(p.penaltyRemaining>0))continue;p.penaltyRemaining=Math.max(0,p.penaltyRemaining-dt);if(p.penaltyRemaining>0)continue;
 const t=legal(p,-9.6,0);p.x=t.x;p.z=t.z;p.vx=p.vz=0;p.motion=null;p.throwAnim=null;p.step=0;
 if(p.disqualified){p.disqualified=false;p.warned=false;p.suspensions=0;p.cautionsSinceCard=0;p.substitute=(p.substitute||0)+1;}M.attackPlan=null;note((p.team===0?'CEMENT':'SOUPEŘ')+' • KONEC VYLOUČENÍ',1.8);
}}
function judgeContact(defender,owner){
 const dx=defender.x-owner.x,dz=defender.z-owner.z,d=Math.hypot(dx,dz)||.001;
 const front=(dx*Math.sin(owner.angle)+dz*Math.cos(owner.angle))/d;
 // Only closing motion creates a collision. Players moving in opposite
 // directions or sliding past one another are not automatically reckless.
 const rvx=(defender.vx||0)-(owner.vx||0),rvz=(defender.vz||0)-(owner.vz||0);
 const closing=Math.max(0,-(rvx*dx+rvz*dz)/d);
 const rear=d<.89&&front<-.68&&closing>1.35;
 const impact=d<.72&&closing>5.8;
 const severe=(rear&&closing>4.8)||(d<.69&&closing>7.0);
 const caution=severe||(rear&&closing>3.5)||(impact&&closing>6.35);
 // Identical interpretation on all four difficulties: skill and speed
 // improve on Expert, not the referee's intolerance of ordinary contact.
 const ordinaryRisk=d<.82?.025+.045*clamp((closing-1.6)/3.2,0,1)+.035*clamp((-front-.35)/.50,0,1):0;
 const foul=rear||impact||random()<ordinaryRisk;
 return {foul,severe,caution,closing,rear,impact};
}
function contactChallenge(defender,owner,profile=null){
 const call=judgeContact(defender,owner);
 if(call.foul){
  const card=call.caution?personalPenalty(defender,call.severe):null;
  const reason=card==='yellow'?'ŽLUTÁ KARTA':card==='two'?'VYLOUČENÍ 2 MIN':card==='red'?'ČERVENÁ KARTA':'FAUL';
  const deniesChance=(call.rear||call.impact||call.closing>2.6)&&clearScoringChance(owner,defender);
  awardSetPiece(owner.team,owner,deniesChance?'seven':'free',reason,owner,card,defender);return;
 }
 if(!profile||random()<profile.stealChance)setOwner(defender,true);
}
function updateSetPiece(dt){
 const s=M.setPiece;if(!s)return false;
 for(const p of M.players){p.vx=p.vz=0;if(activePlayer(p))syncMotion(p,dt,s.team)}
 s.ready=Math.max(0,s.ready-dt);
 // Both sides wait for the real player's restart.
 return true;
}
function defensiveAction(team){const p=controlPlayer(team),o=M.ball.owner;if(!o||o.team===team||o.role===0){switchPlayer(team);return;}
 if(dist(p,o)<1.05&&M.stealWait<=0){p.action=.32;M.stealWait=.8;contactChallenge(p,o)}else note('PŘIBLIŽ SE K HRÁČI S MÍČEM',1.0);}
function userAction(team,a){
 if(M.phase!=='play'||M.restart>0||M.goalPause)return;
 const p=controlPlayer(team),o=M.ball.owner,kind=a.kind,ux=-axis(a.uy),uz=axis(a.ux);
 if(kind==='jump'||kind==='block'){if(!actionAllowed(p,kind))return;if(kind==='jump'){startJump(p);note('SKOK',.55)}else{startBlock(p);faceBall(p,.15);note('BLOK',.65)}return;}
 if(kind==='switch'){switchPlayer(team);return;}
 const aimed=()=>shoot(p,0,{x:clamp((aimValue(a.x)-.5)*3*(direction(team)===1?-1:1),-1.37,1.37),y:clamp((1-aimValue(a.y))*2,.12,1.88)});
 if(M.setPiece){const s=M.setPiece;if(s.team!==team||s.ready>0||o!==s.taker)return;if(kind==='shoot'&&s.kind==='seven')aimed();else if(kind==='shoot'&&opponentShotAllowed(p))aimed();else if(kind==='pass'&&s.kind!=='seven')pass(p,ux,uz);return;}
 if(M.manualKickoff){if(kind==='pass'&&o===p)pass(p,ux,uz);return;}
 if(kind==='pivot'&&o===p&&p.role!==6){const pivot=field(team).find(q=>q.role===6);if(pivot)pass(p,0,0,pivot);return;}
 if(o===p){if(kind==='pass')pass(p,ux,uz);if(kind==='shoot'){if(!opponentShotAllowed(p)){note('PŘIBLIŽ SE NA 6–9 METRŮ',1.0);return;}aimed();}}
 else if(kind==='shoot')defensiveAction(team);
}
// Swept ball/guard collision: hands must be in the actual shot path, not just near the shooter.
function segmentDistance(a,b,v){
 const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,l=dx*dx+dy*dy+dz*dz;
 const t=l>1e-8?clamp(((v[0]-a.x)*dx+(v[1]-a.y)*dy+(v[2]-a.z)*dz)/l,0,1):0;
 return Math.hypot(a.x+dx*t-v[0],a.y+dy*t-v[1],a.z+dz*t-v[2]);
}
function shotBlocker(f,previous,b){
 if(f.kind!=='shot'||f.setPiece==='seven')return null;
 for(const p of field(1-f.team)){
  if(blockWeight(p)<.40||p.throwAnim||dist(p,b)>1.65)continue;
  const pose=fieldPose(p,false,true,false);
  for(const limb of pose.limbs){
   const hand=localToMatch(p,limb.hand),forearm=localToMatch(p,mix3(limb.elbow,limb.hand,.63));
   if(segmentDistance(previous,b,hand)<.23||segmentDistance(previous,b,forearm)<.19)return p;
  }
  if(segmentDistance(previous,b,localToMatch(p,pose.torso(0,1.42,0)))<.27)return p;
 }return null;
}
function opponentBlock(f){
 if(f.kind!=='shot'||f.setPiece||f.aiBlockTried||f.elapsed<-.19)return;
 f.aiBlockTried=true;const profile=defenseProfile(1-f.team);
 const defenders=field(1-f.team).filter(p=>p!==controlPlayer(1-f.team)&&!p.throwAnim&&!(p.blockCooldown>0)&&dist(p,f.from)<5.2);
 const a={x:f.from.x,y:0,z:f.from.z},b={x:f.to.x,y:0,z:f.to.z};
 const candidate=defenders.filter(p=>(p.z-f.from.z)*direction(f.team)>.3).sort((p,q)=>segmentDistance(a,b,[p.x,0,p.z])-segmentDistance(a,b,[q.x,0,q.z]))[0];
 if(candidate&&segmentDistance(a,b,[candidate.x,0,candidate.z])<.52&&random()<profile.blockChance){startBlock(candidate);if(!(candidate.jumpCooldown>0)&&random()<profile.tactics)startJump(candidate)}
}
function updateFlight(dt){let f=M.ball.flight;if(!f)return;
 f.elapsed+=dt;opponentBlock(f);
 if(f.elapsed<0){const p=f.thrower,pose=fieldPose(p),v=localToMatch(p,pose.ballLocal);M.ball.x=v[0];M.ball.y=v[1];M.ball.z=v[2];return}
 if(f.elapsed-dt<0&&f.thrower){const p=f.thrower,pose=fieldPose(p,false,false,false,{...p.throwAnim,age:p.throwAnim.windup}),v=localToMatch(p,pose.ballLocal);f.from={x:v[0],y:v[1],z:v[2]}}
 let t=clamp(f.elapsed/f.duration,0,1);
 if(f.kind==='pass'&&f.target){f.to.x=f.target.x;f.to.z=f.target.z}
 const b=M.ball,previous={x:b.x,y:b.y,z:b.z};b.x=f.from.x+(f.to.x-f.from.x)*t;b.z=f.from.z+(f.to.z-f.from.z)*t;b.y=f.from.y+(f.to.y-f.from.y)*t+Math.sin(Math.PI*t)*(f.kind==='pass'?.43:.40);
 const blocker=shotBlocker(f,previous,b);if(blocker){setOwner(blocker);blocker.blockTime=0;blocker.catchTime=.28;M.stealWait=.65;note(blocker.team===0?'BLOK CEMENTU! • ZISK MÍČE':'SOUPEŘ BLOKUJE STŘELU',1.25);return}
 if(f.kind==='pass'&&t>.24&&t<.84&&b.y<2.1){let e=nearest(field(1-f.team),b);if(e&&dist(e,b)<defenseProfile(1-f.team).intercept){setOwner(e,true);return}}
 if(t<1)return;
 if(f.kind==='pass'){setOwner(f.target);return}
 const g=keeper(1-f.team),valid=Math.abs(f.to.x)<1.39&&f.to.y<1.89&&f.to.y>.11;
 const saveBonus=defenseProfile(g.team).saveBonus,save=valid&&random()<clamp(.70+saveBonus-Math.abs(f.to.x-g.x)*.34-Math.abs(f.to.y-1.1)*.25,.12+saveBonus*.25,.76+saveBonus*.65);
 if(valid&&!save){
  M.score[f.team]++;M.ball.flight=null;
  const speed=Math.hypot(f.to.x-f.from.x,f.to.z-f.from.z,f.to.y-f.from.y)/f.duration;
  M.goalPause={time:.95,duration:.95,team:1-f.team,msg:f.team===0?'GÓL CEMENTU!':'GÓL SOUPEŘE!',
    impact:{sign:Math.sign(f.to.z),x:f.to.x,y:f.to.y,amp:clamp(speed*.013,.13,.31)}};
  note(M.goalPause.msg,1.3);return
 }
 setOwner(g);note(save?'ZÁKROK BRANKÁŘE':'STŘELA MIMO',1.3);M.aiWait=.78
}
// Team defense shares a low-frequency plan: protect the sector, step out with
// one defender, cover the vacated gap with neighbours and respect the pivot.
function zoneBase(p,ballX=M.ball.x){
 const active=field(p.team).sort((a,b)=>zoneSlots[a.role]-zoneSlots[b.role]),index=active.indexOf(p);
 const slot=active.length===6?zoneSlots[p.role]:active.length>1?mix(-5.65,5.65,index/(active.length-1)):0;
 const profile=defenseProfile(p.team),shift=clamp(ballX*(.12+.05*profile.cover),-1.10,1.10),x=clamp(slot+shift,-6.95,6.95);
 return zoneArc(p,x,6.57);
}
function zoneArc(p,x,r=6.57){
 const dx=Math.max(0,Math.abs(x)-1.5);
 return {x,z:ownGoal(p.team)+direction(p.team)*Math.sqrt(Math.max(.12,r*r-dx*dx))};
}
function makeDefensePlan(team,attackTeam,owner,dt){
 if(attackTeam===undefined||attackTeam===team){M.defensePlans[team]=null;return null}
 const profile=defenseProfile(team),previous=M.defensePlans[team];
 let plan=previous;if(!plan||plan.attackTeam!==attackTeam)plan=M.defensePlans[team]={attackTeam,refresh:0,targets:{},challenger:null};
 plan.refresh-=dt;if(plan.refresh>0&&(!plan.challenger||activePlayer(plan.challenger)))return plan;
 plan.refresh=profile.think;
 const defenders=field(team),opponents=field(attackTeam),receiver=M.ball.flight?.kind==='pass'?M.ball.flight.target:null,
 threat=owner?.team===attackTeam?owner:receiver||M.ball,point=predicted(threat,profile.anticipate*.70);
 const bases=new Map(defenders.map(p=>[p,zoneBase(p,point.x)]));
 let challenger=null,rank=Infinity;
 if(threat.role!==0){
  for(const p of defenders){
   const base=bases.get(p),sector=dist(base,point),actual=dist(p,point);
   if(sector>profile.challengeRange+.25&&actual>1.5)continue;
   const cost=sector*.70+actual*.30-(previous?.challenger===p?.48:0);
   if(cost<rank){rank=cost;challenger=p}
  }
 }
 const vacated=challenger?bases.get(challenger):null,pivot=opponents.find(q=>q.role===6),targets={};
 for(const p of defenders){
  const base=bases.get(p);let x=base.x,r=6.57;
  if(p===challenger){
   const d=dist(base,point),step=Math.min(profile.step,Math.max(0,d-.45)),k=step/Math.max(.001,d);
   targets[p.id]=legal(p,base.x+(point.x-base.x)*k,base.z+(point.z-base.z)*k);continue;
  }
  if(vacated&&Math.abs(vacated.x-base.x)<3.35){
   x+=clamp((vacated.x-base.x)*.25*profile.cover,-.64,.64);
   r+=.18*profile.cover;
  }
  if(pivot&&Math.abs(pivot.x-base.x)<1.50&&dist(base,pivot)<2.05){
   // Stay goal-side of the pivot, rather than blindly following across the area.
   x+=clamp((pivot.x-base.x)*.50*profile.cover,-.55,.55);r-=.10*profile.cover;
  }
  // Opposite-side defenders tuck inward slightly; wing defenders preserve width.
  if(Math.abs(point.x)>3.10&&Math.sign(base.x)!==Math.sign(point.x))x+=Math.sign(point.x)*.30*profile.cover;
  const spot=zoneArc(p,clamp(x,-7.0,7.0),r);targets[p.id]=legal(p,spot.x,spot.z);
 }
 plan.targets=targets;plan.challenger=challenger;return plan;
}
function faceBall(p,dt){const b=M.ball,wanted=Math.atan2(b.x-p.x,b.z-p.z);p.angle+=Math.atan2(Math.sin(wanted-p.angle),Math.cos(wanted-p.angle))*Math.min(1,dt*10)}
// A coordinated attack retains handball roles. The nearest backs offer an
// outlet after a save, the wings maintain width, and the pivot seeks a gap.
function attackAnchor(p,ball,age,combo){
 const dir=direction(p.team),role=p.role,bx=ball.x,progress=clamp(ball.z*dir,-19,16);
 const settled=clamp((progress-3)/6,0,1),base=lanes[role],phase=age*.85+p.role*.9;
 let x=base,depth=0;
 if(role===6){
  x=clamp(bx*.36+Math.sin(phase)*1.45,-3.8,3.8);depth=13.12;
 }else if(role===1||role===5){
  const side=Math.sign(base),cut=(.5+.5*Math.sin(phase*.75))*settled;
  x=side*(8.60-1.05*cut);depth=15.3+cut*.75;
 }else{
  x=base+clamp(bx*.16,-.95,.95)+Math.sin(phase)*.5*settled;
  depth=role===3?9.35:10.1;if(role!==3&&Math.sign(base)===Math.sign(bx))depth+=.75*settled;
  if(combo&&(role===combo.a||role===combo.b)){
   const t=clamp((age-combo.start)/3.6,0,1),blend=Math.sin(Math.PI*t),other=role===combo.a?combo.b:combo.a;
   x+=(lanes[other]-base)*blend;depth+=(role===combo.a?1.35:-1.55)*blend;
  }
 }
 const lead=role===6?8.2:role===1||role===5?7.2:role===3?4.5:5.7;
 // Bring the opponent's backs to the curved 9 m line once the attack is
  // established, while keeping the wings wide and the pivot near 6 m.
  if(role!==6&&role!==1&&role!==5){
   const radius=role===3?9.12:8.95;
   const arc=arcDepth(x,radius);
   depth=mix(depth,Math.max(depth,arc),settled);
  }
  if(role===6)depth=Math.max(depth,arcDepth(x,6.65));
  const advance=clamp(progress+lead,-14,depth);
 return legal(p,x,dir*advance);
}
function makeAttackPlan(team,owner,dt){
 if(team===undefined){M.attackPlan=null;return}
 const profile=defenseProfile(team);
 if(!M.attackPlan||M.attackPlan.team!==team)M.attackPlan={team,age:0,refresh:0,targets:{},combo:null,nextCombo:3.0,finish:random()<mix(.42,.60,profile.tactics)?'drive':'outside'};
 const plan=M.attackPlan;plan.age+=dt;plan.refresh-=dt;if(plan.refresh>0)return;plan.refresh=profile.think;
 const dir=direction(team),ball=owner||M.ball,players=field(team),opponents=field(1-team),holder=owner?.team===team?owner:M.ball.flight?.target;
 if(plan.combo&&(plan.age-plan.combo.start>=3.6||[plan.combo.a,plan.combo.b].includes(holder?.role)))plan.combo=null;
 // Only initiate a crossing when both participating backs are without the ball.
 if(plan.age>=plan.nextCombo&&ball.z*dir>5&&!plan.combo){
  const pairs=ball.x<0?[[3,4],[2,3]]:[[2,3],[3,4]];
  const pair=pairs.find(pair=>!pair.includes(holder?.role)&&pair.every(role=>players.some(p=>p.role===role)));
  if(pair){plan.combo={a:pair[0],b:pair[1],start:plan.age};plan.nextCombo=plan.age+mix(10,5.5,profile.tactics)}
 }
 const chosen=[];
 // Plan the pivot and central outlet first, then the wings and backs.
 const order=[6,3,1,5,2,4];
 const ordered=players.slice().sort((a,b)=>order.indexOf(a.role)-order.indexOf(b.role));
 for(const p of ordered){
  if(p===holder&&owner===p)continue;
  const anchor=attackAnchor(p,ball,plan.age,plan.combo),role=p.role,receiving=M.ball.flight?.kind==='pass'&&M.ball.flight.target===p;
  if(receiving){plan.targets[p.id]=legal(p,M.ball.flight.to.x,M.ball.flight.to.z);chosen.push(plan.targets[p.id]);continue}
  const offsets=role===6?[[-1.55,0],[0,0],[1.55,0],[-.65,-.65],[.65,-.65]]:
   role===1||role===5?[[0,0],[0,-1.15],[Math.sign(lanes[role])*.55,.60],[-Math.sign(lanes[role])*.75,-.35]]:
   [[0,0],[-1.05,0],[1.05,0],[0,-1.05],[0,1.05],[-.7,.7],[.7,.7]];
  let best=null,score=-Infinity;
  for(const [dx,dz] of offsets){
   const x=role===6?clamp(anchor.x+dx,-4.2,4.2):clamp(anchor.x+dx,-9.25,9.25),q=legal(p,x,anchor.z+dir*dz);
   const room=Math.min(3,roomAt(q,opponents,profile.anticipate)),lane=Math.min(2.4,corridor(ball,q,opponents,profile.anticipate));
   const spacing=Math.min(2.4,...chosen.map(r=>dist(q,r)),holder?dist(q,holder):2.4),quality=shotQuality(q,team,opponents);
   const prev=plan.targets[p.id],value=room*(.65+.65*profile.tactics)+lane*(.52+.58*profile.tactics)+spacing*.92+quality*.85-dist(q,anchor)*.57-dist(q,p)*.07-(prev?dist(q,prev)*.14:0)-(spacing<1.35?(1.35-spacing)*3.2:0);
   if(value>score){score=value;best=q}
  }
  plan.targets[p.id]=best||anchor;chosen.push(plan.targets[p.id]);
 }
}
function formation(p,owner,defense){
 const has=owner?.team===p.team||M.ball.flight?.team===p.team;
 if(has)return M.attackPlan?.targets[p.id]||attackAnchor(p,owner||M.ball,0,null);
 return defense?.targets[p.id]||zoneBase(p,M.ball.x);
}
// Opponent ball carrier looks for a legal gap; select a new route only at its
// difficulty-specific thinking interval, avoiding direction changes every frame.
function carrierTarget(p,dt){
 const profile=defenseProfile(p.team),dir=direction(p.team),opponents=field(1-p.team);
 let plan=M.carrierPlan;if(!plan||plan.id!==p.id)plan=M.carrierPlan={id:p.id,refresh:0,target:null};
 plan.refresh-=dt;if(plan.refresh>0&&plan.target)return plan.target;plan.refresh=profile.think;
 const depth=p.z*dir,range=attackingArc(p,p.team),settled=depth>7,near=range<10.5,side=p.x<0?-1:1;
  const goalDepth=x=>arcDepth(x,6.65);
 const offsets=settled?[[0,2.1],[-1.5,1.65],[1.5,1.65],[-2.25,.25],[2.25,.25],[0,-.65]]:[[0,3.3],[-1.65,2.8],[1.65,2.8],[-2.5,1.9],[2.5,1.9]];
 let best=null,rank=-Infinity;
 for(const [dx,dz] of offsets){
  let x=clamp(p.x+dx,-8.5,8.5);if(near&&Math.abs(p.x)>6)x=clamp(x,side<0?-8.6:4,side<0?-4:8.6);
  const targetDepth=Math.min(goalDepth(x),depth+dz),q=legal(p,x,targetDepth*dir);
  const room=roomAt(q,opponents,profile.anticipate),path=corridor(p,q,opponents,profile.anticipate*.5);
  const quality=shotQuality(q,p.team,opponents),advance=(q.z-p.z)*dir;
  const newRange=attackingArc(q,p.team),approach=range-newRange;
   const score=Math.min(room,3.3)*(.64+.82*profile.tactics)+Math.min(path,2.4)*.52+advance*(near?.23:.55)+approach*(range>OPPONENT_SHOT_MAX?.78:.38)+quality*1.65+(newRange<=OPPONENT_SHOT_MAX&&range>OPPONENT_SHOT_MAX?.70:0)-Math.abs(q.x-p.x)*.12-(plan.target?dist(q,plan.target)*.13:0)-(room<.65?1.5:0);
  if(score>rank){rank=score;best=q}
 }
 plan.target=best||legal(p,p.x,dir*(depth+.8));return plan.target;
}
function shootOpponent(p){
 if(!opponentShotAllowed(p))return false;
 const profile=defenseProfile(p.team),dir=direction(p.team),g=keeper(1-p.team),opponents=field(1-p.team),quality=shotQuality(p,p.team,opponents);
 const projectedX=g.x+(g.vx||0)*profile.anticipate*.35;
 const corners=[[-1.12,.36],[-1.12,1.61],[1.12,.36],[1.12,1.61],[-.83,.88],[.83,.88]];
 let best=null,rank=-Infinity;
 for(const [x,y] of corners){
  const gap=Math.abs(x-projectedX),lane=corridor(p,{x,z:dir*20},opponents,.10);
  const value=gap*(.75+profile.tactics*.55)+Math.min(lane,1.5)*.30+Math.abs(y-1.08)*.42+random()*(1.15-profile.accuracy*.90);
  if(value>rank){rank=value;best={x,y}}
 }
 const error=(1-profile.accuracy)*.48+(1-quality)*.24,off=(!M.setPiece||M.setPiece.kind!=='seven')&&random()<clamp((1-quality)*(.36-profile.accuracy*.24)+(1-profile.accuracy)*.10,0,.33);
 const aimPoint={x:best.x+(random()-.5)*error+(off?Math.sign(best.x)*(.35+random()*.35):0),y:best.y+(random()-.5)*error};
 return shoot(p,0,aimPoint);
}
function opponentDecision(p){
 const profile=defenseProfile(p.team),opponents=field(1-p.team),range=attackingArc(p,p.team),pressure=roomAt(p,opponents,.10),quality=shotQuality(p,p.team,opponents);
 const options=passingOptions(p),best=options[0],urgency=clamp(((M.attackPlan?.age||0)-5.8)/6.5,0,1),threshold=mix(.43,.55,profile.patient)-.105*urgency,mustRelease=p.hold>2.45||p.staticHold>2.05;
 // From midfield and beyond 9 m, never shoot. Build up with a forward
 // pass or keep dribbling into the attacking zone. Release under pressure.
 if(!opponentShotAllowed(p)){
  const forward=options.find(o=>o.safe>.43&&attackingArc(o.q,p.team)<range-1.6);
  if(forward&&(p.hold>.55&&(pressure<1.3||forward.progress>2.0||p.hold>1.30))){pass(p,0,0,forward.q);return}
  if(best&&(mustRelease||pressure<.92&&best.safe>.32&&p.hold>.55)){pass(p,0,0,best.q);return}
  M.aiWait=profile.think;return;
 }
 // Shoot from the 9 m line if the lane is open; otherwise use combinations
 // to release the pivot, wings or to penetrate closer to the 6 m area.
 const inside=range<=7.55,better=options.find(o=>attackingArc(o.q,p.team)<=OPPONENT_SHOT_MAX&&o.safe>.58&&o.quality>quality+.12);
 const drive=M.attackPlan?.finish==='drive'&&!inside;
 if(drive){
  // While actively dribbling, allow a little more time for penetration;
  // the existing three-second stationary-ball rule still applies.
  const driveRelease=p.staticHold>2.05||p.hold>4.0;
  const close=options.find(o=>attackingArc(o.q,p.team)<=7.55&&o.safe>.30&&o.quality>=quality-.24);
  if(close&&p.hold>.42){pass(p,0,0,close.q);return}
  // Give the carrier time to attack the gap. If their holding window ends,
  // continue with a safe outlet instead of automatically shooting at 9 m.
  if(!driveRelease){
   if(pressure<.88&&best&&best.safe>.45&&p.hold>.65){pass(p,0,0,best.q);return}
   M.aiWait=profile.think;return;
  }
  const outlet=options.find(o=>o.safe>.48&&attackingArc(o.q,p.team)<range+.60&&o.q.id!==M.lastPass?.from);
  if(outlet&&(M.attackPlan?.age||0)<11){pass(p,0,0,outlet.q);return}
 }
 const clearRange=pressure>1.04&&quality>=threshold-(inside?.09:.035)&&p.hold>.54;
 const lateChance=urgency>.80&&pressure>.78&&quality>.34&&p.hold>.58;
 if((quality>=threshold||clearRange||lateChance)&&(!better||p.hold>1.25||quality>.74||lateChance)&&p.hold>.38){shootOpponent(p);return}
 if(better&&p.hold>.45){pass(p,0,0,better.q);return}
 if(best&&((best.safe>.48&&(pressure<1.03||p.hold>1.60&&best.progress>1.2))||mustRelease)){
  if(mustRelease&&quality>.34&&(inside||best.safe<.42)){shootOpponent(p);return}
  pass(p,0,0,best.q);return;
 }
 if(mustRelease){shootOpponent(p);return}
 M.aiWait=profile.think;
}
function advance(dt,controls){
 if(M.phase!=='play')return;
 if(M.refSignal)M.refSignal.age+=dt;
 M.tipTime=Math.max(0,M.tipTime-dt);M.aiWait=Math.max(0,M.aiWait-dt);M.stealWait=Math.max(0,M.stealWait-dt);M.selectWait=M.selectWait.map(n=>Math.max(0,n-dt));
 for(const g of M.players){if(g.keeperSave){g.keeperSave.age+=dt;if(g.keeperSave.age>g.keeperSave.duration+.72)g.keeperSave=null}}
 if(M.goalPause){
  for(const p of M.players){p.vx=p.vz=0;syncMotion(p,dt,undefined)}
  M.goalPause.time-=dt;const g=M.goalPause;
  if(g.time<=0){kickoff(g.team,g.msg);return}
  // The goal is already awarded. Let the ball continue visibly into the net.
  const age=g.duration-g.time,{sign,x,y,amp}=g.impact,travel=clamp(age/.14,0,1);
  const depth=goalNetDepth(y/2)+.10*Math.sin(Math.PI*y/2)*Math.cos(Math.PI*x/3);
  const after=Math.max(0,age-.14),bounce=Math.exp(-after*7)*Math.sin(after*22);
  M.ball.x=x;M.ball.y=Math.max(.095,y-.035*travel-4.9*after*after);
  M.ball.z=sign*(20+(depth-.095)*travel+amp*bounce*.65-.23*clamp(after/.48,0,1));return
 }
 if(M.restart>0){M.restart=Math.max(0,M.restart-dt);return}
 if(M.manualKickoff)return;
 if(updateSetPiece(dt))return;
 if(M.ball.flight?.setPiece&&M.ball.flight.elapsed<0){for(const p of M.players){p.vx=p.vz=0;const tr=p.throwAnim;if(tr)p.angle=tr.angle;syncMotion(p,dt,M.ball.flight.team)}updateFlight(dt);return}
  M.clock+=dt;if(M.clock>=M.halfLength){M.clock=M.halfLength;M.phase=M.half===1?'halftime':'finished';return}
 updatePenalties(dt);selectNearestBall();const o=M.ball.owner,controlled=[controlPlayer(0),controlPlayer(1)],attackTeam=o?.team??M.ball.flight?.team;
 if(o)o.hold+=dt;
 makeAttackPlan(attackTeam,o,dt);const blueDefense=makeDefensePlan(0,attackTeam,o,dt),redDefense=makeDefensePlan(1,attackTeam,o,dt),blueChaser=blueDefense?.challenger,redChaser=redDefense?.challenger;
 for(const p of M.players){
  if(!activePlayer(p))continue;
  p.action=Math.max(0,p.action-dt);
  if(p.throwAnim&&p.throwAnim.age<p.throwAnim.windup+.10){p.vx=p.vz=0;const tr=p.throwAnim,delta=Math.atan2(Math.sin(tr.angle-tr.startAngle),Math.cos(tr.angle-tr.startAngle));p.angle=tr.startAngle+delta*ease((tr.age+dt)/(tr.windup*.60));continue}
  if(p.role===0){
 const gz=ownGoal(p.team),dir=direction(p.team),b=M.ball,depth=Math.max(.2,(b.z-gz)*dir),baseAngle=dir<0?Math.PI:0;
 const threat=o?.team===p.team?0:1-clamp((depth-5)/19,0,1),wing=clamp(Math.abs(b.x)/9,0,1);
 const pose=p.keeperSave,react=pose&&pose.age>.12&&pose.age<pose.duration,holding=o===p;
 const x=react?clamp(pose.x*.66,-1.12,1.12):holding?p.x:clamp(b.x*(.12+threat*.24),-1.10,1.10);
 const z=react||holding?p.z:gz+dir*(.72+threat*(1.12-.60*wing)),prev=p.angle;
 move(p,x,z,dt,defenseProfile(p.team).keeperSpeed);
 const yaw=holding?0:clamp(Math.atan2((b.x-p.x)*dir,Math.max(.5,(b.z-p.z)*dir)),-.92,.92),wanted=baseAngle+yaw;
 p.angle=prev+Math.atan2(Math.sin(wanted-prev),Math.cos(wanted-prev))*Math.min(1,dt*9);continue
 }
  const defending=attackTeam!==undefined&&attackTeam!==p.team,defense=p.team===0?blueDefense:redDefense,challenger=defense?.challenger,profile=defenseProfile(p.team);
  // Direct joystick control always wins. The selected receiver may find an
  // outlet without input, but the AI never moves or shoots the user's ball carrier.
  if(p===controlled[p.team]){const input=controls[p.team]||{},ux=-axis(input.y),uz=axis(input.x),sprint=!!input.sprint;let l=Math.hypot(ux,uz);if(l>.06||o===p||p.blockTime>0||p.jumpTime>0){const prev=p.angle,scale=Math.max(1,l),speed=(sprint?4.7:3.8)*(p.blockTime>0?.65:p.jumpTime>0?.84:1);move(p,p.x+ux/scale*speed,p.z+uz/scale*speed,dt,speed*Math.min(1,l));if(p.blockTime>0){p.angle=prev;faceBall(p,dt)}continue}}
  let target=formation(p,o,defense),speed=defending?profile.zoneSpeed:profile.attackSpeed+(p.role===1||p.role===5?.18:p.role===6?-.24:0);
  if(p===o&&p!==controlled[p.team]){target=carrierTarget(p,dt);speed=profile.attackSpeed}
  else if(p===challenger)speed=profile.challengeSpeed;
  move(p,target.x,target.z,dt,speed*(p.blockTime>0?.65:1));if(defending||Math.hypot(p.vx,p.vz)<.22)faceBall(p,dt)
 }
 // Soft separation prevents players from occupying the same spot.
 for(let i=0;i<M.players.length;i++)for(let j=i+1;j<M.players.length;j++){let p=M.players[i],q=M.players[j];if(p.role===0||q.role===0||!activePlayer(p)||!activePlayer(q))continue;let dx=q.x-p.x,dz=q.z-p.z,d=Math.hypot(dx,dz);if(d<.58){if(d<.001){dx=.01;dz=0;d=.01}const k=(.58-d)*.5/d;for(const [r,s] of [[p,-1],[q,1]]){const pt=legal(r,r.x+dx*k*s,r.z+dz*k*s);r.x=pt.x;r.z=pt.z}}}
 for(const p of M.players)if(activePlayer(p))syncMotion(p,dt,attackTeam);
 if(M.ball.flight){updateFlight(dt);return}
 if(!o)return;M.ball.x=o.x;M.ball.z=o.z;M.ball.y=1.22;
 if(o.role!==0){o.staticHold=Math.hypot(o.vx,o.vz)>.28?0:(o.staticHold||0)+dt;if(o.staticHold>3.01){awardSetPiece(1-o.team,o,'free','3 SEKUNDY',null,null,o);return}}
 if(o.role===0)return;
 // Both ball carriers are player controlled.
 // The non-controlled home defender may close down and win a ball; the user's
 // selected defender keeps its manual ZÍSKAT MÍČ action. Both teams intercept.
 if(M.ball.owner===o&&M.stealWait<=0){
  const defensiveTeam=1-o.team,profile=defenseProfile(defensiveTeam),chaser=defensiveTeam===1?redChaser:blueChaser;
  if(chaser&&chaser!==controlled[defensiveTeam]&&dist(chaser,o)<profile.stealRange){M.stealWait=profile.stealDelay;contactChallenge(chaser,o,profile)}
 }
}
function nextHalf(){M.half=2;M.clock=0;M.phase='play';kickoff(1,'DRUHÝ POLOČAS')}

let halftime=0;
startMatch([60,180,300,600,1800].includes(length)?length:180,'medium');
function snapshot(target={}){
 const b=M.ball,f=b.flight;
 Object.assign(target,{mode:'match',score:M.score.slice(),t:(M.half-1)*M.halfLength+M.clock,half:M.half,halfLength:M.halfLength,clock:M.clock,done:M.phase==='finished',phase:M.phase,
 players:M.players.map(p=>({id:p.id,t:p.team,n:p.role,x:p.z+20,y:10-p.x,vx:p.vz,vy:-p.vx,angle:p.angle,step:p.step,motion:p.motion?{...p.motion}:null,keeperSave:p.keeperSave?{...p.keeperSave}:null,throwAnim:p.throwAnim?{...p.throwAnim}:null,jumpTime:p.jumpTime||0,blockTime:p.blockTime||0,catchTime:p.catchTime||0,substitute:p.substitute||0,penaltyRemaining:p.penaltyRemaining||0})),
 active:[controlPlayer(0).id,controlPlayer(1).id],ball:{x:b.z+20,y:10-b.x,height:b.y,owner:b.owner?.id??-1,kind:f?.kind||'',from:f?.thrower?.id??-1,team:f?.team??null,elapsed:f?.elapsed??0,duration:f?.duration??0},pause:M.goalPause?.time||M.restart||0,result:M.tipTime>0?M.tip:'',kickoff:!!M.manualKickoff,setPiece:M.setPiece?{team:M.setPiece.team,kind:M.setPiece.kind,ready:M.setPiece.ready}:null,referee:M.refSignal?{card:M.refSignal.card,reason:M.refSignal.reason,team:M.refSignal.team,age:M.refSignal.age}:null});
 return target;
}
function nativeSnapshot(){
 const b=M.ball,f=b.flight;
 return {score:M.score.slice(),clock:M.clock,half:M.half,halfLength:M.halfLength,phase:M.phase,difficulty:M.difficulty,selected:[controlPlayer(0).id,controlPlayer(1).id],
  players:M.players.map(p=>({...p})),ball:{x:b.x,y:b.y,z:b.z,owner:b.owner?.id??-1,flight:f?{kind:f.kind,team:f.team,elapsed:f.elapsed,duration:f.duration,thrower:f.thrower?.id??-1,target:f.target?.id??-1}:null},
  restart:M.restart,manualKickoff:M.manualKickoff,goalPause:M.goalPause?{...M.goalPause}:null,setPiece:M.setPiece?{...M.setPiece,taker:M.setPiece.taker?.id??-1}:null,refSignal:M.refSignal?{...M.refSignal}:null,tip:M.tip,tipTime:M.tipTime};
}
return {snapshot,nativeSnapshot,action(team,a){userAction(team,a);},tick(inputs,dt){
 if(M.phase==='halftime'){halftime+=dt;if(halftime>3){halftime=0;nextHalf();}return;}
 advance(dt,inputs);
}};
};
})();

