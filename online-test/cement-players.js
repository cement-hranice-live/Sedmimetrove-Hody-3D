import * as THREE from 'three';
// Same rig, kit materials, goalkeeper IK and field-pose animations as the offline game.
// The adapter below only maps authoritative snapshots into visual poses.
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
const JUMP_DURATION=.72,BLOCK_DURATION=.92;
function jumpLift(p){const t=clamp(1-(p.jumpTime||0)/JUMP_DURATION,0,1);return .43*4*t*(1-t)}
function blockWeight(p){const time=p.blockTime||0,t=clamp(Math.min((BLOCK_DURATION-time)/.12,time/.12),0,1);return t*t*(3-2*t)}
export function createCementPlayers(scene,{onStatus=()=>{}}={}){
const mobile=matchMedia('(pointer:coarse)').matches;
const M={ball:{owner:null,x:0,y:1,z:0}};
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
const keeperUp=new THREE.Vector3(0,1,0);
function keeperPrint(team,back){
 const c=document.createElement('canvas');c.width=512;c.height=512;const g=c.getContext('2d'),main=team===0?'#e98b27':'#2e9b65';
 g.fillStyle=main;g.fillRect(0,0,512,512);g.fillStyle='#243447';g.fillRect(0,0,60,512);g.fillRect(452,0,60,512);
 g.fillStyle='#f1f5f4';g.textAlign='center';g.font='800 44px Arial';g.fillText(team===0?'TJ CEMENT':'HOSTÉ',256,100);
 g.font=back?'900 210px Arial':'900 96px Arial';g.fillText('1',256,back?350:226);
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t
}
function copyMatchRig(source){
 const copy=source.clone(true),map=new Map();function pair(a,b){map.set(a,b);a.children.forEach((c,i)=>pair(c,b.children[i]))}pair(source,copy);
 source.traverse(o=>{if(o.isSkinnedMesh){const target=map.get(o),skeleton=o.skeleton.clone();skeleton.bones=o.skeleton.bones.map(b=>map.get(b));target.bind(skeleton,o.bindMatrix.clone())}});return copy
}
function addDetailedKeeper(rig,team,attach,makeAthlete){
 const palette={main:team===0?'#e98b27':'#2e9b65',accent:'#243447',trim:'#edf4f6'};
 attach(rig,null,()=>({name:team===0?'CEMENT':'HOSTÉ',number:1,kit:'original'}),[],{keeperPrints:[keeperPrint(team,false),keeperPrint(team,true)],getKeeperColors:()=>palette});
 rig.updateMatrixWorld(true);rig.traverse(o=>{if(o.isSkinnedMesh){o.skeleton.update();o.computeBoundingBox();o.computeBoundingSphere()}if(o.isMesh){o.castShadow=false;o.receiveShadow=false;o.frustumCulled=false}});
 const box=new THREE.Box3().setFromObject(rig),height=box.getSize(new THREE.Vector3()).y;if(height<.1)throw Error('Výška brankáře');
 rig.scale.multiplyScalar(1.86/height);rig.updateMatrixWorld(true);
 rig.position.y-=new THREE.Box3().setFromObject(rig).min.y;
 const joints={};rig.traverse(o=>{if(o.isBone)joints[o.name]=o});const sides=['Right','Left'],required=sides.flatMap(s=>['Arm','ForeArm','Hand','UpLeg','Leg','Foot'].map(n=>s+n));
 if(required.some(n=>!joints[n]))throw Error('Kostra brankáře');
 const pos=b=>b.getWorldPosition(new THREE.Vector3());rig.updateMatrixWorld(true);
 const right=pos(joints.RightArm).sub(pos(joints.LeftArm));right.y=0;right.normalize();const front=keeperUp.clone().cross(right).normalize();
 rig.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(keeperUp,-Math.atan2(front.x,front.z)));rig.updateMatrixWorld(true);
 const middle=pos(joints.RightFoot).add(pos(joints.LeftFoot)).multiplyScalar(.5);rig.position.x-=middle.x;rig.position.z-=middle.z;rig.updateMatrixWorld(true);
 const detail=makeAthlete(rig,{keeper:true}),neutralHead=joints.Head?.getWorldQuaternion(new THREE.Quaternion());
 const rest=Object.values(joints).map(b=>[b,b.quaternion.clone()]),feet=sides.map(s=>({position:pos(joints[s+'Foot']),rotation:joints[s+'Foot'].getWorldQuaternion(new THREE.Quaternion())}));
 const group=new THREE.Group();group.add(rig);scene.add(group);const k={group,rig,joints,rest,feet,detail,neutralHead,base:rig.position.clone(),last:-100,team};
 group.visible=false;return k
}
function keeperAimBone(b,child,wanted){
 const current=child.getWorldPosition(new THREE.Vector3()).sub(b.getWorldPosition(new THREE.Vector3())).normalize(),world=b.getWorldQuaternion(new THREE.Quaternion()),parent=b.parent.getWorldQuaternion(new THREE.Quaternion());
 if(current.lengthSq()<.5||wanted.lengthSq()<.0001)return;
 b.quaternion.copy(parent.invert().multiply(new THREE.Quaternion().setFromUnitVectors(current,wanted.clone().normalize())).multiply(world)).normalize();b.updateWorldMatrix(true,true)
}
function keeperLeg(top,mid,end,target,hint){
 const pos=b=>b.getWorldPosition(new THREE.Vector3()),p=pos(top),m=pos(mid),e=pos(end),a=p.distanceTo(m),b=m.distanceTo(e),axis=target.clone().sub(p),raw=axis.length();
 if(raw<.001||a<.001||b<.001)return;axis.divideScalar(raw);const d=clamp(raw,Math.abs(a-b)+.0001,a+b-.0001),bend=hint.clone().addScaledVector(axis,-hint.dot(axis));if(bend.lengthSq()<1e-8)bend.copy(keeperUp).addScaledVector(axis,-keeperUp.dot(axis));if(bend.lengthSq()<1e-8)bend.set(1,0,0).addScaledVector(axis,-axis.x);bend.normalize();const along=(a*a-b*b+d*d)/(2*d);
 const knee=p.clone().addScaledVector(axis,along).addScaledVector(bend,Math.sqrt(Math.max(0,a*a-along*along)));
 keeperAimBone(top,mid,knee.sub(p));keeperAimBone(mid,end,p.clone().addScaledVector(axis,d).sub(pos(mid)))
}
// Match adaptation of the training stance, two-bone IK and save techniques.
function updateDetailedKeeper(k,p){
 const {group,rig,joints,rest,feet,detail}=k,sides=['Right','Left'];
 group.position.set(p.x,0,p.z);group.rotation.y=p.angle;
 const now=performance.now()/1000;
 if(now-k.last<1/(mobile?18:24))return;k.last=now;
 const smooth=THREE.MathUtils.smoothstep,lerp=THREE.MathUtils.lerp;
 const pos=b=>b.getWorldPosition(new THREE.Vector3()),front=new THREE.Vector3(Math.sin(p.angle),0,Math.cos(p.angle)),right=new THREE.Vector3(front.z,0,-front.x);
 const dir=(x,y,z)=>right.clone().multiplyScalar(x).addScaledVector(keeperUp,y).addScaledVector(front,z).normalize();
 const setWorld=(b,q)=>{b.quaternion.copy(b.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q)).normalize();b.updateWorldMatrix(true,true)};
 const motion=clamp(Math.hypot(p.vx,p.vz)/2.5,0,1),cycle=p.step,s=p.keeperSave,holds=M.ball.owner===p;
 const px=s?new THREE.Vector3(s.x-p.x,0,s.z-p.z).dot(right):0,py=s?s.y:1.26,side=Math.sign(px)||1;
 const age=s?Math.max(0,s.age-.12):0,recovery=s?smooth(s.age,s.duration+.06,s.duration+.62):1;
 const reach=s?smooth(age,0,.225)*(1-recovery):0,hold=holds?(s?smooth(s.age,s.duration+.06,s.duration+.35):1):0,bodyReach=reach*(1-hold);
 const low=1-smooth(py,.43,.85),high=smooth(py,1.28,1.72),middle=Math.max(0,1-low-high),lateral=smooth(Math.abs(px),.16,1.12);
 const gap=Math.max((1-smooth(Math.abs(px),.22,.42))*(1-smooth(py,.48,.72)),s&&s.goalY<.35&&Math.abs(px)<.28?1:0),gapGuard=smooth(gap,.15,.65);
 const split=smooth(Math.abs(px),.26,1)*(1-gapGuard)*(1-smooth(py,.30,.68))*bodyReach;
 const kick=smooth(Math.abs(px),.26,1)*(1-gapGuard)*smooth(py,.29,.51)*(1-smooth(py,.87,1.23))*bodyReach;
 const stretch=smooth(Math.abs(px),.26,1)*smooth(py,1.27,1.82)*bodyReach;
 const close=gapGuard*smooth(age,0,.135)*(1-recovery)*(1-hold);
 const jumpT=s&&py>1.53?clamp((s.age-Math.max(.12,s.at-.22))/.52,0,1):0;
 const jump=4*(.20+.13*high)*jumpT*(1-jumpT)*(1-hold);
 const shift=clamp(px,-.49,.49)*bodyReach+side*(.13*split+.075*kick+.10*stretch);
 const pulse=.5+.5*Math.sin(now*4.8),idle=(1-bodyReach)*(1-hold);
 rig.position.copy(k.base);rig.position.x+=shift;
 rig.position.y+=-.13-.033*pulse*idle+bodyReach*(.04*high-.18*low-.055*middle)-.035*close-.17*split-.055*kick+.035*stretch + .10*smooth(jump,0,.20);
 for(const [bone,q] of rest)bone.quaternion.copy(q);
 group.updateMatrixWorld(true);
 const spine=joints.Spine01||joints.Spine;
 if(spine){
  const pitch=new THREE.Quaternion().setFromAxisAngle(right,-(.075+.13*low*bodyReach+.035*pulse*idle+.13*split));
  const lean=new THREE.Quaternion().setFromAxisAngle(front,-side*(lateral*bodyReach*(.12+.25*low+.08*middle)+.21*split+.10*kick+.14*stretch));
  setWorld(spine,lean.multiply(pitch).multiply(spine.getWorldQuaternion(new THREE.Quaternion())));
 }
 const localVx=p.vx*right.x+p.vz*right.z,localVz=p.vx*front.x+p.vz*front.z;
 for(let i=0;i<2;i++){
  const name=sides[i],sign=i===0?-1:1,leading=sign===side,foot=feet[i],wave=Math.sin(cycle+i*Math.PI);
  const target=group.localToWorld(foot.position.clone()),stride=wave*.105*motion*idle;
  target.addScaledVector(right,sign*.15+stride*(Math.abs(localVx)>Math.abs(localVz)?Math.sign(localVx):0));
  target.addScaledVector(front,stride*(Math.abs(localVz)>=Math.abs(localVx)?Math.sign(localVz):0));
  target.y+=Math.max(0,wave)*.065*motion*idle;
  if(leading){
   target.addScaledVector(right,clamp(px,-.69,.69)*bodyReach*(.8+.2*low)+side*(.20*split+.15*kick+.06*stretch));
   target.y+=lateral*(.052*low+.069*high)*Math.sin(Math.PI*bodyReach)+middle*lateral*.43*bodyReach*(jump>.02?0:1);
   target.addScaledVector(front,.14*low*bodyReach+.10*middle*lateral*bodyReach+.13*kick);
   if(jump<.02)target.y=lerp(target.y,clamp(py-.06,.29,.93),Math.min(1,kick*.95));
  }else{target.addScaledVector(right,-side*.24*split);target.addScaledVector(front,.07*split)}
  const closed=group.localToWorld(new THREE.Vector3(sign*.065,foot.position.y,sign>0?.10:.025));target.lerp(closed,close);target.y+=.021*Math.sin(Math.PI*close);
  const thigh=joints[name+'UpLeg'],shin=joints[name+'Leg'],footBone=joints[name+'Foot'];
  keeperLeg(thigh,shin,footBone,target,front.clone().addScaledVector(right,sign*((leading?.22*middle+.28*kick:.13*split)-.16*close)));
  const footTurn=new THREE.Quaternion().setFromAxisAngle(keeperUp,sign*(.22*bodyReach*lateral*(leading?1:.35)+.18*split+.12*kick*(leading?1:0)));
  setWorld(footBone,footTurn.multiply(group.quaternion.clone()).multiply(foot.rotation));
  const arm=joints[name+'Arm'],fore=joints[name+'ForeArm'],hand=joints[name+'Hand'],aa=pos(arm).distanceTo(pos(fore)),bb=pos(fore).distanceTo(pos(hand));
  const armPulse=Math.sin(now*3.4+sign*.85)*idle,upper=dir(sign*(.87+.035*armPulse),.30+.065*armPulse,.23+.045*pulse*idle),lower=dir(sign*.26,.90,.34+.065*pulse*idle);
  const ready=pos(arm).addScaledVector(upper,aa).addScaledVector(lower,bb);
  const targetHand=new THREE.Vector3(p.x,clamp(py+.065*low-jump,.25,2.01),p.z).addScaledVector(right,px+sign*lerp(.105,.025,lateral)).addScaledVector(front,.45);
  if(leading){targetHand.y-=.075*stretch;targetHand.addScaledVector(right,-side*.065*stretch)}
  else{const balance=pos(arm).addScaledVector(dir(sign*.78,.60,.25),aa).addScaledVector(dir(sign*.25,.83,.44),bb);targetHand.lerp(balance,clamp(lateral*.83+.12*kick+.08*split,0,1))}
  const armReach=reach*(1-gapGuard)*(1-.32*kick),desired=ready.lerp(targetHand,armReach);
  if(hold>0){const chest=pos(joints.RightArm).add(pos(joints.LeftArm)).multiplyScalar(.5);desired.lerp(chest.addScaledVector(keeperUp,-.24).addScaledVector(front,.40).addScaledVector(right,sign*.105),hold)}
  if(p.throwAnim){const t=p.throwAnim.age/p.throwAnim.windup,handPose=throwKey(t,false)[name==='Right'?0:1],target=group.localToWorld(new THREE.Vector3(...handPose));desired.lerp(target,1-ease((t-1.6)/.45))}
  keeperLeg(arm,fore,hand,desired,upper.clone().lerp(dir(sign*.90,-.20+.35*high,.18),armReach).normalize());
  const neutral=dir(sign*.10,.91,.26),finger=dir(side*lateral*(.55+.28*middle),.16+.86*high-.96*low,.22);
  if(!leading)finger.lerp(neutral,lateral*.9).normalize();
  neutral.lerp(finger,armReach).lerp(dir(sign*.15,.50,.70),hold).normalize();detail.aimPalm(name,neutral,front);
 }
 if(joints.Head&&k.neutralHead){
  const delta=new THREE.Vector3(M.ball.x,M.ball.y,M.ball.z).sub(pos(joints.Head)),yaw=clamp(Math.atan2(delta.dot(right),Math.max(.35,delta.dot(front))),-.31,.31),pitch=clamp(-Math.atan2(delta.y,Math.hypot(delta.x,delta.z)),-.45,.25);
  setWorld(joints.Head,new THREE.Quaternion().setFromAxisAngle(keeperUp,yaw*.65).multiply(new THREE.Quaternion().setFromAxisAngle(right,pitch*.65)).multiply(group.quaternion).multiply(k.neutralHead));
 }
 rig.position.y+=jump;group.updateMatrixWorld(true);detail.updateElbows();
}
function compactFieldBody(rig,indices,sourceVertexCount,sourceIndexCount){
 let body=null;rig.traverse(o=>{if(o.isSkinnedMesh&&(!body||o.geometry.attributes.position.count>body.geometry.attributes.position.count))body=o});
 if(!body||body.geometry.attributes.position.count!==sourceVertexCount||body.geometry.index?.count!==sourceIndexCount)throw Error('Neshoda verze modelu hráče');
 const old=body.geometry,remap=new Int32Array(sourceVertexCount).fill(-1),used=[],out=new Uint16Array(indices.length);
 for(let i=0;i<indices.length;i++){const j=indices[i];if(j>=sourceVertexCount)throw Error('Index hráče mimo geometrii');if(remap[j]<0){remap[j]=used.length;used.push(j)}out[i]=remap[j]}
 if(used.length>=65536)throw Error('Příliš velká geometrie hráče');
 const g=new THREE.BufferGeometry();
 for(const [name,a] of Object.entries(old.attributes)){
  if(a.isInterleavedBufferAttribute)throw Error('Neočekávaný formát modelu');
  const data=new a.array.constructor(used.length*a.itemSize);
  for(let i=0;i<used.length;i++)for(let j=0;j<a.itemSize;j++)data[i*a.itemSize+j]=a.array[used[i]*a.itemSize+j];
  g.setAttribute(name,new THREE.BufferAttribute(data,a.itemSize,a.normalized));
 }
 g.setIndex(new THREE.BufferAttribute(out,1));g.computeBoundingBox();g.computeBoundingSphere();body.geometry=g;
 return {vertices:used.length,triangles:out.length/3};
}
async function setupCloseField(rig,attach,makeAthlete,loadKit,official=false,field=null){
 const textures=await loadKit(),refresh=[],jersey={name:field?.team===1?'HOSTÉ':'CEMENT',number:field?field.role+1:2,kit:field?.team===1?'alternate':'original'};
 attach(rig,textures,()=>jersey,refresh,{fieldCache:field?.cache,printSize:512});
 rig.updateMatrixWorld(true);rig.traverse(o=>{if(o.isSkinnedMesh){o.skeleton.update();o.computeBoundingBox();o.computeBoundingSphere()}});
 const height=new THREE.Box3().setFromObject(rig).getSize(new THREE.Vector3()).y;if(height<.1)throw Error('Výška hráče');
 rig.scale.multiplyScalar(1.82/height);rig.updateMatrixWorld(true);
 rig.position.y-=new THREE.Box3().setFromObject(rig).min.y;
 const joints={};rig.traverse(o=>{if(o.isBone)joints[o.name]=o;if(o.isMesh){o.castShadow=false;o.receiveShadow=false;o.frustumCulled=false}});
 const sides=['Right','Left'];if(sides.some(n=>['Arm','ForeArm','Hand','UpLeg','Leg','Foot'].some(q=>!joints[n+q])))throw Error('Kostra hráče');
 const pos=b=>b.getWorldPosition(new THREE.Vector3()),right=pos(joints.RightArm).sub(pos(joints.LeftArm));right.y=0;right.normalize();
 const front=keeperUp.clone().cross(right).normalize();
 rig.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(keeperUp,-Math.atan2(front.x,front.z)));rig.updateMatrixWorld(true);
 const middle=pos(joints.RightFoot).add(pos(joints.LeftFoot)).multiplyScalar(.5);rig.position.x-=middle.x;rig.position.z-=middle.z;rig.updateMatrixWorld(true);
 let athlete=null;try{athlete=makeAthlete(rig,{keeper:true,sharedHandAxes:field?.cache})}catch(e){console.warn('Detail dlaní:',e)}
 const rest=Object.values(joints).map(b=>[b,b.quaternion.clone()]),feet=sides.map(n=>joints[n+'Foot'].getWorldQuaternion(new THREE.Quaternion()));
 const group=new THREE.Group();group.add(rig);scene.add(group);group.visible=false;
 const k={group,rig,joints,rest,feet,athlete,base:rig.position.clone(),jersey,refresh,id:field?.id??-1,last:-100,official};return k;
}
function updateCloseField(k,p,pose){
 const {group,rig,joints,rest,feet,jersey,refresh}=k;
 group.position.set(p.x,0,p.z);group.rotation.y=p.angle;
 const changed=!k.official&&(k.id!==p.id||jersey.number!==p.role+1+7*(p.substitute||0)),now=performance.now()/1000;
 if(changed){k.id=p.id;jersey.name=p.team===0?'CEMENT':'HOSTÉ';jersey.number=p.role+1+7*(p.substitute||0);jersey.kit=p.team===0?'original':'alternate';for(const repaint of refresh)repaint()}
 const hz=mobile?(k.priority?24:15):(k.priority?30:20);
 if(!changed&&now-k.last<1/hz)return;k.last=now+(k.official?0:(p.id%4)*.004);
 for(const [bone,q] of rest)bone.quaternion.copy(q);
 rig.position.copy(k.base);rig.position.y+=pose.root;group.updateMatrixWorld(true);
 const pos=b=>b.getWorldPosition(new THREE.Vector3());
 const world=a=>group.localToWorld(new THREE.Vector3(...a));
 const setWorld=(b,q)=>{b.quaternion.copy(b.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q)).normalize();b.updateWorldMatrix(true,true)};
 const spine=joints.Spine01||joints.Spine,front=new THREE.Vector3(Math.sin(p.angle),0,Math.cos(p.angle)),right=new THREE.Vector3(front.z,0,-front.x);
 if(spine){const pitch=new THREE.Quaternion().setFromAxisAngle(right,pose.pitch),roll=new THREE.Quaternion().setFromAxisAngle(front,-pose.roll),twist=new THREE.Quaternion().setFromAxisAngle(keeperUp,pose.twist||0);setWorld(spine,twist.multiply(roll).multiply(pitch).multiply(spine.getWorldQuaternion(new THREE.Quaternion())))}
 for(const [index,name] of ['Right','Left'].entries()){
  const limb=pose.limbs[name==='Right'?0:1],thigh=joints[name+'UpLeg'],shin=joints[name+'Leg'],foot=joints[name+'Foot'];
  keeperLeg(thigh,shin,foot,world(limb.foot),world(limb.knee).sub(pos(thigh)));
  const stepPitch=limb.footPitch||0;
  setWorld(foot,new THREE.Quaternion().setFromAxisAngle(right,stepPitch).multiply(group.quaternion).multiply(feet[index]));
  const upper=joints[name+'Arm'],fore=joints[name+'ForeArm'],hand=joints[name+'Hand'];
  keeperLeg(upper,fore,hand,world(limb.hand),world(limb.elbow).sub(pos(upper)));
  if(k.athlete){k.athlete.aimPalm(name,pos(hand).sub(pos(fore)).normalize(),front)}
 }
 if(k.athlete?.updateElbows)k.athlete.updateElbows();
 group.updateMatrixWorld(true);
}
const keepers=[],fieldRigs=new Map(),cache={};
let bundle=null,loadPromise=null,fieldPromise=null,keeperReady=false,fieldReady=false,failed=false;
const nextFrame=()=>new Promise(resolve=>setTimeout(resolve,0));
function ensure(mode){
 if(!loadPromise){
  onStatus('Načítám modely a klubové dresy…');
  loadPromise=(async()=>{
   const [{GLTFLoader},{attachCementKit,makeCementAthlete,loadCementKit},fieldData]=await Promise.all([
    import('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js'),
    import('../test-modelu/cement-athlete.js?v=__ATHLETE_HASH__'),import('../test-modelu/match-player-index.js?v=__BUILD_VERSION__')]);
   if(fieldData.fieldModelHash!=='__MODEL_HASH__')throw Error('Neshoda modelu a optimalizované geometrie');
   const [model,textures,indices]=await Promise.all([new GLTFLoader().loadAsync('../test-postav/cement-player.glb?v=__MODEL_HASH__'),loadCementKit(['../test-modelu/kit-blue.webp?v=__BLUE_HASH__','../test-modelu/kit-red.webp?v=__RED_HASH__']),fieldData.fieldIndices()]);
   const source=model.scene,fieldSource=copyMatchRig(source);compactFieldBody(fieldSource,indices,fieldData.sourceVertexCount,fieldData.sourceIndexCount);
   bundle={source:fieldSource,attachCementKit,makeCementAthlete,textures};
   const rigs=[source,copyMatchRig(source)];
   const pending=[];
   try{for(let team=0;team<2;team++){await nextFrame();pending.push(addDetailedKeeper(rigs[team],team,attachCementKit,makeCementAthlete));}}
   catch(e){for(const k of pending)scene.remove(k.group);throw e;}
   keepers.push(...pending);keeperReady=true;
   return bundle;
  })().catch(e=>{failed=true;console.warn('Cement modely:',e);onStatus('Detailní modely nedostupné · jednotná náhradní grafika');return null;});
 }
 if(mode==='match'&&!fieldPromise){
  fieldPromise=loadPromise.then(async b=>{
   if(!b)return;
   const pending=new Map();
   try{
    for(let id=0;id<14;id++){
     if(id%7===0)continue;await nextFrame();
     const k=await setupCloseField(copyMatchRig(b.source),b.attachCementKit,b.makeCementAthlete,()=>Promise.resolve(b.textures),false,{id,team:Math.floor(id/7),role:id%7,cache});
     if(!k.athlete){scene.remove(k.group);throw Error('Model hráče '+id);}
     pending.set(id,k);onStatus('Načítám jednotné hráče '+pending.size+'/12…');
    }
    if(pending.size!==12)throw Error('Chybí hráči');
    for(const [id,k] of pending)fieldRigs.set(id,k);
    fieldReady=true;onStatus('Grafika Cementu · detailní hráči a hala');
   }catch(e){for(const k of pending.values())scene.remove(k.group);fieldRigs.clear();failed=true;console.warn('Detailní hráči:',e);onStatus('Detailní hráči nedostupní · jednotná náhradní grafika');}
  });
 }else if(mode==='pen')loadPromise.then(b=>{if(b)onStatus('Grafika Cementu · detailní brankáři a hala');});
}
function hide(){for(const k of keepers)k.group.visible=false;for(const k of fieldRigs.values())k.group.visible=false;}
function renderMatch(players,ball,me,dt){
 if(!fieldReady||!keeperReady)return false;
 M.ball={x:ball.x,y:ball.y,z:ball.z,owner:ball.owner>=0?players[ball.owner]:null};
 let ownerBall=null;
 try{
  for(const p of players){
   const owner=M.ball.owner===p;
   if(p.penaltyRemaining>0&&p.role!==0){fieldRigs.get(p.id).group.visible=false;continue;}
   if(p.role===0){const k=keepers[p.team];k.group.visible=true;updateDetailedKeeper(k,p);continue;}
   const k=fieldRigs.get(p.id);k.group.visible=true;k.priority=p.id===me||owner;const pose=fieldPose(p,owner,M.ball.owner&&M.ball.owner.team!==p.team,false);
   updateCloseField(k,p,pose);if(owner)ownerBall=localToMatch(p,pose.ballLocal);
  }
  return {ownerBall};
 }catch(e){console.warn('Animace Cement:',e);hide();fieldReady=false;failed=true;onStatus('Detailní animace nedostupné · jednotná náhradní grafika');return false;}
}
function renderPenalty(p,ball){
 if(!keeperReady||failed&&!keepers.length)return false;
 M.ball={...ball,owner:null};for(const k of fieldRigs.values())k.group.visible=false;
 for(const k of keepers)k.group.visible=k.team===p.team;
 try{updateDetailedKeeper(keepers[p.team],p);return true;}catch(e){console.warn('Brankář Cement:',e);hide();keeperReady=false;onStatus('Detailní brankář nedostupný · náhradní grafika');return false;}
}
return {ensure,hide,renderMatch,renderPenalty,ready:mode=>mode==='pen'?keeperReady:fieldReady&&keeperReady};
}

