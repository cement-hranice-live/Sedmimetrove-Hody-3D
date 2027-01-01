import * as THREE from 'three';
export function makeCementAthlete(model,{keeper=false,sharedHandAxes=null}={}){
 const joints={},rest=new Map();
 model.traverse(o=>{if(o.isBone){joints[o.name]=o;rest.set(o,o.quaternion.clone());}});
 model.updateMatrixWorld(true);
 const up=new THREE.Vector3(0,1,0),pos=b=>b.getWorldPosition(new THREE.Vector3());
 function aimBone(b,child,target){
  const d=pos(child).sub(pos(b)).normalize();if(d.lengthSq()<1e-8||target.lengthSq()<1e-8)return;
  const world=b.getWorldQuaternion(new THREE.Quaternion()),parent=b.parent.getWorldQuaternion(new THREE.Quaternion());
  b.quaternion.copy(parent.invert().multiply(new THREE.Quaternion().setFromUnitVectors(d,target.clone().normalize())).multiply(world)).normalize();
  model.updateMatrixWorld(true);
 }
 // Preserve elbow volume with a bank of intermediate skin transforms.
 // The original glTF uses linear blend skinning, which collapses a cross
 // section when two arm bones bend and twist in different directions.
 // Each elbow vertex now blends only between adjacent small rotations.
 const elbowPatches=[],ELBOW_STEPS=8;
 function installElbowHelpers(){
  model.traverse(mesh=>{
   if(!mesh.isSkinnedMesh)return;
   const source=mesh.skeleton,indices=mesh.geometry.getAttribute('skinIndex'),weights=mesh.geometry.getAttribute('skinWeight'),position=mesh.geometry.getAttribute('position');
   if(!indices||!weights||!position)return;
   const banks=[];
   for(const side of ['Right','Left']){
    const upper=source.bones.indexOf(joints[side+'Arm']),fore=source.bones.indexOf(joints[side+'ForeArm']);
    if(upper<0||fore<0)continue;
    const pivot=new THREE.Vector3().setFromMatrixPosition(source.boneInverses[fore].clone().invert());
    banks.push({side,upper,fore,pivot,vertices:[]});
   }
   if(!banks.length)return;
   const ix=new Uint16Array(indices.count*4),wt=new Float32Array(weights.count*4);
   const v=new THREE.Vector3(),skinV=new THREE.Vector3();
   for(let i=0;i<indices.count;i++){
    const off=i*4;
    for(let k=0;k<4;k++){ix[off+k]=indices.getComponent(i,k);wt[off+k]=weights.getComponent(i,k);}
    for(const bank of banks){
     let a=-1,b=-1;
     for(let k=0;k<4;k++){
      if(ix[off+k]===bank.upper&&wt[off+k]>.0001)a=k;
      if(ix[off+k]===bank.fore&&wt[off+k]>.0001)b=k;
     }
     if(a<0||b<0)continue;
     const sum=wt[off+a]+wt[off+b];
     if(sum<.70)continue; // do not touch unrelated shoulders or hands
     // Restrict correction to the actual neighborhood of the elbow in bind space.
     v.fromBufferAttribute(position,i);skinV.copy(v).applyMatrix4(mesh.bindMatrix);
     // Skin bind space for this asset is in metres; local bone axes may use centimetres.
     if(skinV.distanceTo(bank.pivot)>.15)continue;
     bank.vertices.push({off,a,b,sum,ratio:wt[off+b]/sum});
    }
   }
   const active=banks.filter(b=>b.vertices.length);
   if(!active.length)return;
   const bones=source.bones.slice(),inverses=source.boneInverses.slice();
   for(const bank of active){
    bank.ids=[bank.upper];bank.helpers=[];
    for(let j=1;j<ELBOW_STEPS;j++){
     const helper=new THREE.Bone();helper.name=bank.side+'ElbowVolume'+j;helper.matrixAutoUpdate=false;
     bank.ids.push(bones.length);bank.helpers.push(helper);bones.push(helper);inverses.push(new THREE.Matrix4());
    }
    bank.ids.push(bank.fore);
    for(const {off,a,b,sum,ratio} of bank.vertices){
     const x=THREE.MathUtils.clamp(ratio*ELBOW_STEPS,0,ELBOW_STEPS),lo=Math.min(ELBOW_STEPS-1,Math.floor(x)),f=x-lo;
     ix[off+a]=bank.ids[lo];ix[off+b]=bank.ids[lo+1];
     wt[off+a]=sum*(1-f);wt[off+b]=sum*f;
    }
   }
   // Only the body has arm weights; its original skeleton remains intact
   // for the gameplay joints, and the shoes retain their original skeleton.
   mesh.geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(ix,4));
   mesh.geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(wt,4));
   mesh.skeleton=new THREE.Skeleton(bones,inverses);
   elbowPatches.push({mesh,source,banks:active});
  });
  updateElbowHelpers();
 }
 // The solver runs for every active detailed athlete. Reuse its scratch
 // values so repeated saves/throws do not generate garbage on Android.
 const elbowScratch={a:new THREE.Matrix4(),b:new THREE.Matrix4(),pa:new THREE.Vector3(),pb:new THREE.Vector3(),
  qa:new THREE.Quaternion(),qb:new THREE.Quaternion(),sa:new THREE.Vector3(),sb:new THREE.Vector3(),
  pivotA:new THREE.Vector3(),pivotB:new THREE.Vector3(),p:new THREE.Vector3(),offset:new THREE.Vector3(),
  scale:new THREE.Vector3(),rotation:new THREE.Quaternion()};
 function updateElbowHelpers(){
  const {a,b,pa,pb,qa,qb,sa,sb,pivotA,pivotB,p,offset,scale,rotation}=elbowScratch;
  for(const patch of elbowPatches){
   for(const bank of patch.banks){
    const src=patch.source;
    a.multiplyMatrices(src.bones[bank.upper].matrixWorld,src.boneInverses[bank.upper]);
    b.multiplyMatrices(src.bones[bank.fore].matrixWorld,src.boneInverses[bank.fore]);
    a.decompose(pa,qa,sa);b.decompose(pb,qb,sb);
    pivotA.copy(bank.pivot).applyMatrix4(a);pivotB.copy(bank.pivot).applyMatrix4(b);
    for(let i=0;i<bank.helpers.length;i++){
     const t=(i+1)/ELBOW_STEPS;
     rotation.copy(qa).slerp(qb,t);scale.copy(sa).lerp(sb,t);
     offset.copy(bank.pivot).multiply(scale).applyQuaternion(rotation);
     p.copy(pivotA).lerp(pivotB,t).sub(offset);
     bank.helpers[i].matrixWorld.compose(p,rotation,scale);
    }
   }
  }
 }
 // The new model has one bone for each hand. Derive the palm axes from the
 // actual skinned vertices of the right hand, so a change of the mesh cannot
 // turn an arbitrary rig/bone axis into an unnatural wrist angle.
 let handAxis=null,palmAxis=null,gripCenter=null,leftGrip=null,rightGrip=null;
 const idleGrip=new Map();

 function readHandAxes(hand){
  if(!hand)return null;
  let handAxis=null,palmAxis=null,gripCenter=null;
  const wrist=pos(hand),samples=[];let maxDistance=0;
  model.traverse(o=>{
   if(!o.isSkinnedMesh)return;
   const jointIndex=o.skeleton.bones.indexOf(hand);
   const inds=o.geometry.getAttribute('skinIndex'),weights=o.geometry.getAttribute('skinWeight');
   if(jointIndex<0||!inds||!weights)return;
   o.skeleton.update();
   const v=new THREE.Vector3();
   for(let i=0;i<inds.count;i++){
    let weight=0;
    if(inds.getX(i)===jointIndex)weight+=weights.getX(i);if(inds.getY(i)===jointIndex)weight+=weights.getY(i);if(inds.getZ(i)===jointIndex)weight+=weights.getZ(i);if(inds.getW(i)===jointIndex)weight+=weights.getW(i);
    if(weight<=.5)continue;
    o.getVertexPosition(i,v).applyMatrix4(o.matrixWorld);
    const dist=v.distanceTo(wrist);
    if(!Number.isFinite(dist)||dist<.005||dist>.35)continue;
    maxDistance=Math.max(maxDistance,dist);
    samples.push({v:hand.worldToLocal(v.clone()),dist,weight});
   }
  });
  const center=new THREE.Vector3();let total=0;
  for(const s of samples)if(s.dist>maxDistance*.56){center.addScaledVector(s.v,s.weight);total+=s.weight;}
  if(total<1||center.lengthSq()<1e-8)return;
  handAxis=center.divideScalar(total).normalize();
  // Estimate the width direction in the plane normal to the hand, then
  // obtain the palm's plane. Its orientation is chosen once in the rest pose.
  const u=new THREE.Vector3(1,0,0).addScaledVector(handAxis,-handAxis.x);
  if(u.lengthSq()<1e-4)u.set(0,1,0).addScaledVector(handAxis,-handAxis.y);u.normalize();
  const v=handAxis.clone().cross(u).normalize();
  let su=0,sv=0,suu=0,svv=0,suv=0,count=0;
  for(const s of samples){const x=s.v.dot(u),y=s.v.dot(v),w=s.weight;su+=x*w;sv+=y*w;suu+=x*x*w;svv+=y*y*w;suv+=x*y*w;count+=w;}
  if(count>0){
   const angle=.5*Math.atan2(2*(suv-su*sv/count),suu-su*su/count-svv+sv*sv/count);
   const width=u.multiplyScalar(Math.cos(angle)).addScaledVector(v,Math.sin(angle)).normalize();
   palmAxis=handAxis.clone().cross(width).normalize();
   // Curl of the fingertips identifies the palmar side (the other side is
   // the back of the hand). Confirmed against renders of the actual mesh.
   const unit=hand.getWorldScale(new THREE.Vector3()).x;
   const length=maxDistance/unit;let mid=0,tip=0,mw=0,tw=0;
   for(const s of samples){
    const l=s.v.dot(handAxis)/length,h=s.v.dot(palmAxis);
    if(l>.35&&l<.65){mid+=h*s.weight;mw+=s.weight;}
    if(l>.88){tip+=h*s.weight;tw+=s.weight;}
   }
   if(tw&&mw&&tip/tw<mid/mw)palmAxis.negate();
   // Place the ball against the palm and within the existing curled fingers.
   // The mesh has no individual finger joints, so grip remains a fixed pose.
   gripCenter=handAxis.clone().multiplyScalar(.114/unit).addScaledVector(palmAxis,.092/unit);
   return {handAxis,palmAxis,gripCenter,unit};
  }
  return null;
 }
 function findRightHandAxes(){
  const r=readHandAxes(joints.RightHand);if(r){rightGrip=r;({handAxis,palmAxis,gripCenter}=r);}
  leftGrip=readHandAxes(joints.LeftHand);
 }
 function rotateWorldBone(b,axis,angle){
   const world=b.getWorldQuaternion(new THREE.Quaternion()),parent=b.parent.getWorldQuaternion(new THREE.Quaternion());
   b.quaternion.copy(parent.invert().multiply(new THREE.Quaternion().setFromAxisAngle(axis,angle)).multiply(world)).normalize();
   model.updateMatrixWorld(true);
 }
 // Analytic two-bone reach for the relaxed, two-handed ball hold.
 function aimHandGrip(side,axes,target,axis,normal,right,forward){
  const upper=joints[side+'Arm'],fore=joints[side+'ForeArm'],hand=joints[side+'Hand'];
  if(!upper||!fore||!hand||!axes)return;
  axis=axis.clone().normalize();normal=normal.clone().addScaledVector(axis,-normal.dot(axis)).normalize();
  const shoulder=pos(upper),l1=pos(fore).distanceTo(shoulder),l2=pos(hand).distanceTo(pos(fore));
  // Match the ball center of the true geometry, not just the joint origin.
  const wrist=target.clone().addScaledVector(axis,-.114).addScaledVector(normal,-.092);
  const dir=wrist.clone().sub(shoulder),dist=THREE.MathUtils.clamp(dir.length(),Math.abs(l1-l2)+.001,l1+l2-.001);
  dir.normalize();const along=(l1*l1-l2*l2+dist*dist)/(2*dist),height=Math.sqrt(Math.max(0,l1*l1-along*along));
  const sign=side==='Right'?1:-1;
  const pole=right.clone().multiplyScalar(sign*.25).addScaledVector(up,-1).addScaledVector(forward,.20);
  pole.addScaledVector(dir,-pole.dot(dir)).normalize();
  const elbow=shoulder.clone().addScaledVector(dir,along).addScaledVector(pole,height);
  aimBone(upper,fore,elbow.clone().sub(shoulder));aimBone(fore,hand,wrist.clone().sub(elbow));
  const foreDir=pos(hand).sub(pos(fore)).normalize();
  function align(){
    const q=hand.getWorldQuaternion(new THREE.Quaternion()),observed=axes.handAxis.clone().applyQuaternion(q).normalize();
    const parent=hand.parent.getWorldQuaternion(new THREE.Quaternion());
    hand.quaternion.copy(parent.invert().multiply(new THREE.Quaternion().setFromUnitVectors(observed,axis)).multiply(q)).normalize();
    model.updateMatrixWorld(true);
  }
  function correction(){
   const a=axes.palmAxis.clone().applyQuaternion(hand.getWorldQuaternion(new THREE.Quaternion()));
   a.addScaledVector(axis,-a.dot(axis)).normalize();return Math.atan2(axis.dot(a.clone().cross(normal)),a.dot(normal));
  }
  align();rotateWorldBone(fore,foreDir,correction());align();rotateWorldBone(hand,axis,correction());
 }
 function prepareIdleGrip(){
  if(!gripCenter||!leftGrip)return;
  rest.forEach((q,b)=>b.quaternion.copy(q));model.updateMatrixWorld(true);
  const right=pos(joints.RightArm).sub(pos(joints.LeftArm));right.y=0;right.normalize();const forward=up.clone().cross(right).normalize();
  const center=pos(joints.RightArm).add(pos(joints.LeftArm)).multiplyScalar(.5).addScaledVector(up,-.195).addScaledVector(forward,.37);
  // Fingers angle forward/up; palms face each other around the sphere.
  for(const [side,sign,axes] of [['Right',1,{handAxis,palmAxis,gripCenter}],['Left',-1,leftGrip]]){
   const axis=forward.clone().addScaledVector(right,-sign*.54).addScaledVector(up,.10).normalize();
   const normal=right.clone().multiplyScalar(-sign).addScaledVector(up,.10).addScaledVector(forward,-.74).normalize();
   aimHandGrip(side,axes,center,axis,normal,right,forward);
  }
  for(const side of ['Right','Left'])for(const name of ['Arm','ForeArm','Hand']){const bone=joints[side+name];idleGrip.set(bone,bone.quaternion.clone());}
  rest.forEach((q,b)=>b.quaternion.copy(q));model.updateMatrixWorld(true);
 }
 function straightenRightWrist(t,right,forward){
  const fore=joints.RightForeArm,hand=joints.RightHand;if(!handAxis||!fore||!hand)return;
  const foreDir=pos(hand).sub(pos(fore)).normalize();
  // Wrist is raised a little before release, then flexes after the ball leaves.
  const extension=Math.exp(-Math.pow((t-.80)/.14,2));
  const snap=Math.exp(-Math.pow((t-.93)/.12,2));
  const wanted=foreDir.clone().addScaledVector(up,.43*extension-.20*snap).normalize();
  function align(){
   const q=hand.getWorldQuaternion(new THREE.Quaternion()),axis=handAxis.clone().applyQuaternion(q).normalize();
   const parent=hand.parent.getWorldQuaternion(new THREE.Quaternion());
   hand.quaternion.copy(parent.invert().multiply(new THREE.Quaternion().setFromUnitVectors(axis,wanted)).multiply(q)).normalize();
   model.updateMatrixWorld(true);
  }
  align();
  if(palmAxis){
   // Sagittal-plane normal: forward when the fingers point up, downward as
   // they reach forward. A small inward rotation supports the ball at rest.
   const normal=wanted.clone().cross(right).normalize();
   const restRoll=.58*(1-THREE.MathUtils.smoothstep(t,.12,.43)+THREE.MathUtils.smoothstep(t,1.30,1.82));
   normal.applyAxisAngle(wanted,-restRoll);
   function rollCorrection(){
    const a=palmAxis.clone().applyQuaternion(hand.getWorldQuaternion(new THREE.Quaternion()));
    a.addScaledVector(wanted,-a.dot(wanted));const b=normal.clone().addScaledVector(wanted,-normal.dot(wanted));
    if(a.lengthSq()<1e-8||b.lengthSq()<1e-8)return 0;
    a.normalize();b.normalize();
    return Math.atan2(wanted.dot(a.clone().cross(b)),a.dot(b));
   }
   // Set the forearm's axial orientation rather than twisting the hand bone
   // through a half turn. Full correction is continuous across ±π.
   const angle=rollCorrection();
   rotateWorldBone(fore,foreDir,angle);align();
   rotateWorldBone(hand,wanted,rollCorrection());
  }
 }
 const poseKeys=[
  [0,[.50,-.82,.22],[.18,.43,.88],[-.32,-.93,.12],[-.18,-.82,.54]],
  [.24,[.63,-.43,.30],[.26,.78,.56],[-.38,-.55,.65],[-.10,.28,.96]],
  [.46,[.74,.22,-.48],[.05,.78,-.60],[-.42,-.19,.85],[-.14,.36,.91]],
  [.66,[.79,.32,-.48],[-.08,.72,-.70],[-.24,-.54,.80],[.16,.33,.92]],
  [.74,[.64,.70,-.31],[.05,.82,-.57],[-.24,-.78,.44],[.18,.34,.92]],
  [.80,[.52,.82,.15],[.04,.93,-.35],[-.22,-.90,.20],[.18,.32,.94]],
  [.86,[.32,.86,.40],[.04,.91,.41],[-.21,-.94,.11],[.11,-.18,.95]],
  [.94,[.12,.53,.84],[-.08,.40,.91],[-.22,-.96,.11],[.09,-.30,.95]],
  [1.01,[.09,.28,.96],[-.13,.04,.99],[-.22,-.96,.11],[.08,-.42,.90]],
  [1.13,[-.28,-.35,.90],[-.36,-.43,.83],[-.24,-.94,.08],[-.12,-.60,.79]],
  [1.36,[-.10,-.83,.47],[-.15,-.66,.73],[-.26,-.95,.10],[-.15,-.91,.37]],
  [1.82,[.50,-.82,.22],[.18,.43,.88],[-.32,-.93,.12],[-.18,-.82,.54]]
 ];
 function poseAt(t,moveBall=true){
  if(!joints.RightArm||!joints.LeftArm)return;
  rest.forEach((q,b)=>b.quaternion.copy(q));model.updateMatrixWorld(true);
  const torso=joints.Spine01||joints.Spine;
  if(torso&&t>0){
    const twist=-.20*Math.sin(Math.PI*Math.min(1,t/.78))+.15*Math.sin(Math.PI*THREE.MathUtils.clamp((t-.72)/.66,0,1));
    const world=torso.getWorldQuaternion(new THREE.Quaternion()),parent=torso.parent.getWorldQuaternion(new THREE.Quaternion());
    const axis=pos(joints.RightArm).sub(pos(joints.LeftArm));axis.y=0;axis.normalize();
    // The trunk follows the arm after the ball has gone, then returns to rest.
    const follow=.065*Math.sin(Math.PI*THREE.MathUtils.clamp((t-.86)/.65,0,1));
    const turn=new THREE.Quaternion().setFromAxisAngle(up,twist);
    const lean=new THREE.Quaternion().setFromAxisAngle(axis,follow);
    torso.quaternion.copy(parent.invert().multiply(lean).multiply(turn).multiply(world));model.updateMatrixWorld(true);
  }
  const right=pos(joints.RightArm).sub(pos(joints.LeftArm));right.y=0;right.normalize();const forward=up.clone().cross(right).normalize();
  const toWorld=v=>right.clone().multiplyScalar(v.x).addScaledVector(up,v.y).addScaledVector(forward,v.z).normalize();
  let i=0;while(i<poseKeys.length-2&&t>poseKeys[i+1][0])i++;
  const a=poseKeys[i],b=poseKeys[i+1],u=THREE.MathUtils.clamp((t-a[0])/(b[0]-a[0]),0,1);
  function d(k){
   const prev=poseKeys[Math.max(0,i-1)],next=poseKeys[Math.min(poseKeys.length-1,i+2)];
   const av=new THREE.Vector3(...a[k]),bv=new THREE.Vector3(...b[k]),span=b[0]-a[0];
   const m0=i===0?new THREE.Vector3():bv.clone().sub(new THREE.Vector3(...prev[k])).multiplyScalar(span/(b[0]-prev[0]));
   const m1=i===poseKeys.length-2?new THREE.Vector3():new THREE.Vector3(...next[k]).sub(av).multiplyScalar(span/(next[0]-a[0]));
   const u2=u*u,u3=u2*u;
   return toWorld(av.multiplyScalar(2*u3-3*u2+1).addScaledVector(m0,u3-2*u2+u).addScaledVector(bv,-2*u3+3*u2).addScaledVector(m1,u3-u2));
  }
  for(const [side,k] of [['Right',1],['Left',3]]){
   const a=joints[side+'Arm'],b=joints[side+'ForeArm'],c=joints[side+'Hand'];
   if(a&&b&&c){aimBone(a,b,d(k));aimBone(b,c,d(k+1));if(side==='Right')straightenRightWrist(t,right,forward);}
  }
  if(idleGrip.size){
   const mix=1-THREE.MathUtils.smoothstep(t,.025,.32)+THREE.MathUtils.smoothstep(t,1.42,1.82);
   if(mix>0){idleGrip.forEach((q,b)=>b.quaternion.slerp(q,mix).normalize());model.updateMatrixWorld(true);}
  }
  if(moveBall)updateElbowHelpers();
 }

 if(sharedHandAxes?.rightGrip&&sharedHandAxes?.leftGrip){
  rightGrip=sharedHandAxes.rightGrip;leftGrip=sharedHandAxes.leftGrip;
  ({handAxis,palmAxis,gripCenter}=rightGrip);
 }else{
  findRightHandAxes();
  if(sharedHandAxes&&rightGrip&&leftGrip){sharedHandAxes.rightGrip=rightGrip;sharedHandAxes.leftGrip=leftGrip;}
 }
 if(keeper){
  // The detailed mesh has a single hand bone (no individual finger rig).
  // Determine the actual palm orientation from the skinned hand vertices.
  // Never apply the shooter's throw or ball-holding pose to the goalkeeper.
  if(!rightGrip||!leftGrip)throw new Error('Chybí orientace dlaní brankáře.');
  installElbowHelpers();
  const axesFor=side=>side==='Right'?rightGrip:leftGrip;
  function aimPalm(side,goal,front){
   const hand=joints[side+'Hand'],fore=joints[side+'ForeArm'],axes=axesFor(side);
   const along=pos(hand).sub(pos(fore)).normalize();
   // Aim the fingers close to the forearm instead of hinging the wrist.
    const desired=goal&&goal.lengthSq()>1e-8?goal.clone().normalize():along.clone();
    const angle=Math.acos(THREE.MathUtils.clamp(along.dot(desired),-1,1));
    const bend=Math.min(.38,angle*.56);
    const swing=new THREE.Quaternion().setFromUnitVectors(along,desired);
    const wanted=along.clone().applyQuaternion(new THREE.Quaternion().slerp(swing,angle>1e-5?bend/angle:0)).normalize();
   function align(){
    const q=hand.getWorldQuaternion(new THREE.Quaternion()),from=axes.handAxis.clone().applyQuaternion(q).normalize();
    const parent=hand.parent.getWorldQuaternion(new THREE.Quaternion());
    hand.quaternion.copy(parent.invert().multiply(new THREE.Quaternion().setFromUnitVectors(from,wanted)).multiply(q)).normalize();
    model.updateMatrixWorld(true);
   }
   function roll(){
    const a=axes.palmAxis.clone().applyQuaternion(hand.getWorldQuaternion(new THREE.Quaternion()));
    a.addScaledVector(wanted,-a.dot(wanted));const b=front.clone().addScaledVector(wanted,-front.dot(wanted));
    if(a.lengthSq()<1e-8||b.lengthSq()<1e-8)return 0;
    a.normalize();b.normalize();return Math.atan2(wanted.dot(a.clone().cross(b)),a.dot(b));
   }
   align();
   // Distribute twist through the forearm, then the wrist, with a bound.
   rotateWorldBone(fore,along,THREE.MathUtils.clamp(roll()*.82,-1.35,1.35));align();
   rotateWorldBone(hand,wanted,THREE.MathUtils.clamp(roll(),-.52,.52));
  }
  function handCenter(side){
   const a=axesFor(side),hand=joints[side+'Hand'];
   return hand.localToWorld(a.handAxis.clone().multiplyScalar(.075/a.unit).addScaledVector(a.palmAxis,.013/a.unit));
  }
  model.userData.cementAthlete=true;
  return {aimPalm,handCenter,updateElbows:updateElbowHelpers};
 }
 prepareIdleGrip();
 if(!gripCenter||!leftGrip||!idleGrip.size)throw new Error('Úchop nového hráče chybí.');
 const names=['RightArm','RightForeArm','RightHand','LeftArm','LeftForeArm','LeftHand',joints.Spine01?'Spine01':'Spine'];
 const times=[...new Set([...Array.from({length:219},(_,i)=>i/120).filter(t=>t<1.82),...poseKeys.map(k=>k[0]),.83,1.82])].sort((a,b)=>a-b);
 const vals=names.map(()=>[]);
 for(const t of times){poseAt(t,false);names.forEach((n,i)=>{
   const q=joints[n].quaternion.clone().normalize(),v=vals[i],k=v.length;
   if(k&&q.x*v[k-4]+q.y*v[k-3]+q.z*v[k-2]+q.w*v[k-1]<0)q.set(-q.x,-q.y,-q.z,-q.w);
   v.push(q.x,q.y,q.z,q.w);
 });}
 const tracks=names.map((n,i)=>new THREE.QuaternionKeyframeTrack(n+'.quaternion',times,vals[i]));
 rest.forEach((q,b)=>b.quaternion.copy(q));model.updateMatrixWorld(true);
 installElbowHelpers();
 model.userData.cementAthlete=true;
 return {tracks,ballHand:joints.RightHand,ballAnchor:gripCenter.clone(),updateElbows:updateElbowHelpers};
}
export async function loadCementKit(urls=['./kit-blue.webp','./kit-red.webp']){
 const loader=new THREE.TextureLoader();
 const textures=await Promise.all(urls.map(url=>loader.loadAsync(url)));
 for(const tex of textures){tex.flipY=false;tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;tex.needsUpdate=true;}
 return textures;
}
// Keep the immutable vertex buffers shared; each rig gets its own geometry
// wrapper because the elbow solver replaces only skinIndex/skinWeight.
function sharedFieldCopy(g){
 const copy=new THREE.BufferGeometry();for(const [name,attr] of Object.entries(g.attributes))copy.setAttribute(name,attr);
 copy.setIndex(g.index);for(const group of g.groups)copy.addGroup(group.start,group.count,group.materialIndex);
 copy.boundingBox=g.boundingBox?.clone()||null;copy.boundingSphere=g.boundingSphere?.clone()||null;
 return copy;
}
export function attachCementKit(rig,textures,getJersey,refresh,{keeperPrints=null,getKeeperColors=null,fieldCache=null,printSize=1024}={}){
 const keeper=!!keeperPrints;
 rig.updateMatrixWorld(true);
 let mesh=null;
 rig.traverse(o=>{if(o.isSkinnedMesh&&(!mesh||o.geometry.attributes.position.count>mesh.geometry.attributes.position.count))mesh=o;});
 if(!mesh||Array.isArray(mesh.material))throw new Error('Nenalezen dres nového hráče.');
 const size=printSize,make=()=>{const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;
 return {canvas,texture,ctx:canvas.getContext('2d')};};
 const front=keeper?{texture:keeperPrints[0]}:make(),back=keeper?{texture:keeperPrints[1]}:make();
 if(!keeper&&fieldCache?.geometry){
  mesh.geometry=sharedFieldCopy(fieldCache.geometry);
 }else{
 const rootInv=rig.matrixWorld.clone().invert();
 const count=mesh.geometry.attributes.position.count,coords=new Float32Array(count*3),v=new THREE.Vector3();
 const bodyGeometry=mesh.geometry.clone();mesh.geometry=bodyGeometry;
 const positions=bodyGeometry.getAttribute('position'),normals=bodyGeometry.getAttribute('normal'),delta=new THREE.Vector3();
 const keeperMasks=keeper?new Float32Array(count*3):null;
 // In the scan's bind pose the arms hang at hip height: Y alone cannot
 // identify trousers. Classify by skin weights BEFORE modifying geometry.
 // Only pelvis/leg-weighted vertices are allowed to become trousers.
 const trouserWeight=keeper?new Float32Array(count):null;
 if(keeper){
  const indices=bodyGeometry.getAttribute('skinIndex'),weights=bodyGeometry.getAttribute('skinWeight');
  if(!indices||!weights)throw new Error('Chybí váhy kostry brankáře.');
  const lowerBones=new Set(mesh.skeleton.bones.flatMap((b,i)=>/^(Hips|(?:Right|Left)(?:UpLeg|Leg|Foot|ToeBase))$/i.test(b.name)?[i]:[]));
  if(!lowerBones.size)throw new Error('Chybí kostra nohou brankáře.');
  for(let i=0;i<count;i++){
   let lower=0;
   for(let j=0;j<4;j++)if(lowerBones.has(indices.getComponent(i,j)))lower+=weights.getComponent(i,j);
   trouserWeight[i]=THREE.MathUtils.smoothstep(lower,.45,.85);
  }
 }
 const jointLocal=name=>rig.getObjectByName(name).getWorldPosition(new THREE.Vector3()).applyMatrix4(rootInv);
 const armFrames=keeper?['Right','Left'].map(side=>{
   const arm=jointLocal(side+'Arm'),elbow=jointLocal(side+'ForeArm'),wrist=jointLocal(side+'Hand');
   return {arm,elbow,wrist,along:wrist.clone().sub(elbow).normalize()};
 }):null;
 const smooth=THREE.MathUtils.smoothstep;
 function segmentDistance(a,b,p){const d=b.clone().sub(a);return p.distanceTo(a.clone().addScaledVector(d,THREE.MathUtils.clamp(p.clone().sub(a).dot(d)/d.lengthSq(),0,1)));}
 const feet=['Right','Left'].map(side=>({
   ankle:rig.getObjectByName(side+'Foot').getWorldPosition(new THREE.Vector3()).applyMatrix4(rootInv),
   toe:rig.getObjectByName(side+'ToeBase').getWorldPosition(new THREE.Vector3()).applyMatrix4(rootInv)
 }));
 // Tapered fabric volume follows the existing skinned legs.
 const pantLegs=keeper?['Right','Left'].map(side=>({
   hip:jointLocal(side+'UpLeg'),knee:jointLocal(side+'Leg'),ankle:jointLocal(side+'Foot')
 })):null;
 const pantCenter=(leg,y)=>{
   const a=y>leg.knee.y?leg.knee:leg.ankle,b=y>leg.knee.y?leg.hip:leg.knee;
   return a.clone().lerp(b,THREE.MathUtils.clamp((y-a.y)/Math.max(.001,b.y-a.y),0,1));
 };
 // Measure the actual upper-leg silhouette before changing any vertices.
 // This replaces the scanned shorts' abrupt hem with a continuous fabric
 // profile; the original bone weights remain intact.
 const pantRadii=keeper?[[],[]]:null;
 const nearestPantLeg=p=>{
   const centers=pantLegs.map(leg=>pantCenter(leg,p.y));
   const distances=centers.map(c=>Math.hypot(p.x-c.x,p.z-c.z));
   const side=distances[0]<=distances[1]?0:1;
   return {side,center:centers[side],other:centers[1-side],radius:distances[side]};
 };
 for(let i=0;i<count;i++){
   mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld).applyMatrix4(rootInv);
   coords.set([v.x,v.y,v.z],i*3);
   if(keeper&&trouserWeight[i]>.95){
     const f=nearestPantLeg(v),leg=pantLegs[f.side];
     const t=(v.y-leg.knee.y)/Math.max(.001,leg.hip.y-leg.knee.y);
     if(t>.36&&t<.70&&f.radius>.035&&f.radius<.21)pantRadii[f.side].push(f.radius);
   }
 }
 const thighRadii=keeper?pantRadii.map(list=>{
   list.sort((a,b)=>a-b);
   return THREE.MathUtils.clamp(list.length?list[Math.floor((list.length-1)*.70)]:.115,.10,.145);
 }):null;
 for(let i=0;i<count;i++){
  v.fromArray(coords,i*3);
  if(keeper){
   const x=Math.abs(v.x),y=v.y;
   // Rest-space garment masks travel with the skin instead of sliding when
   // elbows bend. Long sleeves end just before the actual wrist plane.
   const frame=armFrames[v.x<0?0:1];
   const dist=Math.min(segmentDistance(frame.arm,frame.elbow,v),segmentDistance(frame.elbow,frame.wrist,v));
   const cuffPlane=v.clone().sub(frame.wrist).dot(frame.along);
   const sleeve=smooth(x,.18,.24)*(1-smooth(dist,.105,.15))*(1-smooth(cuffPlane,-.014,.005));
   const neckline=1.435+.12*Math.min(x,.22);
   const torso=smooth(y,.91,.945)*(1-smooth(y,neckline,neckline+.025))*(1-smooth(x,.20,.27));
   const shirt=Math.max(torso,sleeve);
   const pant=trouserWeight[i]*smooth(y,.105,.122)*(1-smooth(y,.925,.96));
   if(pant>.01){
     const f=nearestPantLeg(v),leg=pantLegs[f.side],r=f.radius;
     if(r>.006){
       const along=THREE.MathUtils.clamp((y-leg.ankle.y)/Math.max(.001,leg.knee.y-leg.ankle.y),0,1);
       const upper=THREE.MathUtils.clamp((y-leg.knee.y)/Math.max(.001,leg.hip.y-leg.knee.y),0,1);
       const thigh=thighRadii[f.side];
       // One uninterrupted taper, with no change of width at the old shorts hem.
       let target=thigh*(.57+.20*smooth(along,0,.62)+.04*smooth(along,.62,1)+.19*upper);
       const nx=(v.x-f.center.x)/r,nz=(v.z-f.center.z)/r;
       target*=1+.06*nz*nz;
       const towards=(f.other.x-f.center.x)*nx+(f.other.z-f.center.z)*nz;
       if(towards>0)target=Math.min(target,Math.max(.045,Math.hypot(f.other.x-f.center.x,f.other.z-f.center.z)*.49));
       const blend=pant*smooth(y,.108,.18)*(1-smooth(y,leg.hip.y-.12,leg.hip.y-.015));
       const change=(target-r)*blend;
       positions.setXYZ(i,positions.getX(i)+nx*change,positions.getY(i),positions.getZ(i)+nz*change);
       if(normals&&blend>.001){
         const n=new THREE.Vector3().fromBufferAttribute(normals,i);
         const radial=new THREE.Vector3(nx,-.10,nz).normalize();
         // Smooth the old sewn hem while keeping the original hip and shoe normals.
         n.lerp(radial,.86*blend).normalize();normals.setXYZ(i,n.x,n.y,n.z);
       }
     }
   }
   const cuff=sleeve*smooth(cuffPlane,-.053,-.038);
   const sleeveSide=smooth(x,.175,.245);
   keeperMasks.set([shirt,pant,Math.max(cuff,sleeveSide*.77)],i*3);
  }
  // Keep the sock and bare-foot mesh within the existing indoor shoe, even
  // when the rear heel lifts. Do not change the outside shoe dimensions.
  if(v.y<.145&&Math.abs(v.x)>.04){
   const f=v.x<0?feet[0]:feet[1];
   const center=f.ankle.clone().lerp(f.toe,.42);
   const compact=.48*(1-THREE.MathUtils.smoothstep(v.y,.060,.145));
   // GLB vertices and bind-space points share metre coordinates. Skinning
   // already cancels the 0.01 node scale; applying its inverse here would
   // multiply the displacement by 100.
   delta.set((center.x-v.x)*compact,0,(center.z-v.z)*compact);
   positions.setXYZ(i,positions.getX(i)+delta.x,positions.getY(i)+delta.y,positions.getZ(i)+delta.z);
  }
 }
 positions.needsUpdate=true;if(keeper&&normals)normals.needsUpdate=true;
 bodyGeometry.computeBoundingBox();bodyGeometry.computeBoundingSphere();
 mesh.geometry.setAttribute('cementKitPos',new THREE.BufferAttribute(coords,3));
 if(keeper)mesh.geometry.setAttribute('cementKeeperMask',new THREE.BufferAttribute(keeperMasks,3));
 if(!keeper&&fieldCache)fieldCache.geometry=sharedFieldCopy(mesh.geometry);
 }
 const keeperMain={value:new THREE.Color()},keeperAccent={value:new THREE.Color()},keeperTrim={value:new THREE.Color()};
 const mat=mesh.material.clone();mesh.material=mat;
 // Shared PBR response for every detailed athlete (training, defence and match).
 // Keep the existing scanned colours, normal maps and custom jersey prints.
 mat.metalness=0;mat.roughness=Math.max(.70,mat.roughness);
 mat.envMapIntensity=.32;
 mat.onBeforeCompile=shader=>{
  shader.uniforms.cementFront={value:front.texture};shader.uniforms.cementBack={value:back.texture};
  shader.vertexShader='attribute vec3 cementKitPos; varying vec3 vCementKitPos;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvCementKitPos=cementKitPos;');
  shader.fragmentShader='uniform sampler2D cementFront; uniform sampler2D cementBack; varying vec3 vCementKitPos;\n'+shader.fragmentShader;
  if(keeper){
   shader.uniforms.cementKeeperMain=keeperMain;shader.uniforms.cementKeeperAccent=keeperAccent;shader.uniforms.cementKeeperTrim=keeperTrim;
   shader.vertexShader='attribute vec3 cementKeeperMask; varying vec3 vCementKeeperMask;\n'+shader.vertexShader;
   shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvCementKeeperMask=cementKeeperMask;');
   shader.fragmentShader='varying vec3 vCementKeeperMask; uniform vec3 cementKeeperMain; uniform vec3 cementKeeperAccent; uniform vec3 cementKeeperTrim;\n'+shader.fragmentShader;
   shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
    vec3 kp=vCementKitPos;
    vec2 uvk=clamp(vec2((kp.x+.225)/.45,(kp.y-.94)/.53),vec2(0.),vec2(1.));
    vec3 kfront=texture2D(cementFront,uvk).rgb;
    vec3 kback=texture2D(cementBack,vec2(1.-uvk.x,uvk.y)).rgb;
    float facing=smoothstep(-.09,.025,kp.z);
    vec3 printColor=mix(kback,kfront,facing);
    float arm=smoothstep(.175,.245,abs(kp.x));
    float cuff=smoothstep(.80,.995,vCementKeeperMask.z);
    vec3 sleeves=mix(cementKeeperMain,cementKeeperAccent,.24+.76*cuff);
    float stripes=(1.-smoothstep(.005,.010,abs(abs(kp.x)-.24)))*arm;
    sleeves=mix(sleeves,cementKeeperTrim,stripes*.72);
    vec3 shirt=mix(printColor,sleeves,arm);
    // Fade the weave at subpixel scale instead of shimmering on mobile.
    vec2 weave=vec2(kp.x*510.,kp.y*620.);
    float weaveAA=1.-smoothstep(.65,3.14159,max(fwidth(weave.x),fwidth(weave.y)));
    float knit=1.+.035*sin(weave.x)*sin(weave.y)*weaveAA;
    float seam=1.-smoothstep(.0015,.0045,abs(abs(kp.x)-.185));
    float fabricFold=sin(kp.y*48.+kp.z*19.)*.018;
    shirt*=1.+fabricFold-.055*seam;
    float clothShade=clamp(.84+.16*dot(diffuseColor.rgb,vec3(.2126,.7152,.0722)),.84,1.);
    float pantFold=sin(kp.y*63.+kp.z*16.)*.047+sin(kp.y*109.-kp.x*25.)*.023;
    float ankleCuff=1.-smoothstep(.128,.178,kp.y);
    float cuffRib=sin(kp.x*395.+kp.z*260.)*.028*ankleCuff;
    vec3 trousers=cementKeeperAccent*(.91+pantFold-.11*ankleCuff+cuffRib);
    // Uniform textile from waistband to ankle; no old shorts contrast stripe.
    // Keep the socks under the trousers instead of painting over the cuffs.
    float sockLower=1.-smoothstep(.133,.158,kp.y);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.77,.81,.85),sockLower);
    diffuseColor.rgb=mix(diffuseColor.rgb,trousers*knit,vCementKeeperMask.y);
    diffuseColor.rgb=mix(diffuseColor.rgb,shirt*knit*clothShade,vCementKeeperMask.x);
   `);
   // Hide the scanned short-leg cloth relief and material boundary only on
   // the new trousers. Preserve the face, jersey, arms and shoes.
   shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',
     'vec3 pantBaseNormal=normal;\n#include <normal_fragment_maps>\nnormal=normalize(mix(normal,pantBaseNormal,vCementKeeperMask.y));');
   shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',
     '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.84,max(vCementKeeperMask.x,vCementKeeperMask.y));');
  }else {shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
  vec2 cuv=vec2((vCementKitPos.x+.37)/.74,(vCementKitPos.y-.87)/.66);
  vec4 cfront=texture2D(cementFront,clamp(cuv,vec2(0.),vec2(1.)));
  vec4 cback=texture2D(cementBack,clamp(vec2(1.-cuv.x,cuv.y),vec2(0.),vec2(1.)));
  // The scanned surface has inconsistent rest normals on the back. Use its
  // actual front/back depth, so lettering never breaks into fragments.
  float rear=1.-smoothstep(-.095,-.055,vCementKitPos.z);
  float fore=smoothstep(-.015,.025,vCementKitPos.z);
  float cmask=(1.-smoothstep(.18,.205,abs(vCementKitPos.x)))*step(.97,vCementKitPos.y)*step(vCementKitPos.y,1.47);
  diffuseColor.rgb=mix(diffuseColor.rgb,cback.rgb,cback.a*cmask*rear);
  diffuseColor.rgb=mix(diffuseColor.rgb,cfront.rgb,cfront.a*cmask*fore);
  // Textile relief remains in the bind pose, so it travels with the jersey.
  vec3 cp=vCementKitPos;
  float torsoCloth=(1.-smoothstep(.19,.235,abs(cp.x)))*smoothstep(.94,.99,cp.y)*(1.-smoothstep(1.43,1.48,cp.y));
  vec2 weave=vec2(cp.x*510.,cp.y*620.);
  float aa=1.-smoothstep(.65,3.14159,max(fwidth(weave.x),fwidth(weave.y)));
  float seam=1.-smoothstep(.0015,.005,abs(abs(cp.x)-.175));
  float folds=.018*sin(cp.y*48.+cp.z*19.)+.012*sin(cp.x*35.+cp.y*19.);
  diffuseColor.rgb*=1.+torsoCloth*(folds+.035*sin(weave.x)*sin(weave.y)*aa-.045*seam);
  // Extend the fabric sock below the shoe opening; there is no skin-coloured heel.
  float sockLower=1.-smoothstep(.133,.158,vCementKitPos.y);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.77,.81,.85),sockLower);
  `);
   shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',
     '#include <roughnessmap_fragment>\nfloat clothMask=(1.-smoothstep(.19,.235,abs(vCementKitPos.x)))*smoothstep(.94,.99,vCementKitPos.y)*(1.-smoothstep(1.43,1.48,vCementKitPos.y));\nroughnessFactor=mix(roughnessFactor,.82,clothMask);');
  }
 };
 mat.customProgramCacheKey=()=> keeper?'cement-detail-keeper-v5':'cement-jersey-v3';
 function label(ctx,value,x,y,height,width){
   if(!value)return;let font=Math.round(size*height/.66);
   ctx.font='900 '+font+'px Arial, sans-serif';
   const max=size*width/.74;
   while(ctx.measureText(value).width>max&&font>9){font--;ctx.font='900 '+font+'px Arial, sans-serif';}
   const cx=size*(x+.37)/.74,cy=size*(1.53-y)/.66;
   ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
   // Dark lettering with a strong light contour is legible on both colour
   // panels, including the white half, at the mobile camera distance.
   ctx.lineWidth=Math.max(6,font*.105);ctx.strokeStyle='#ffffff';ctx.strokeText(value,cx,cy);
   ctx.fillStyle='#101b2c';ctx.fillText(value,cx,cy);
 }
 function repaint(){
  if(keeper){
   const c=getKeeperColors();keeperMain.value.set(c.main);keeperAccent.value.set(c.accent);keeperTrim.value.set(c.trim);
   return;
  }
  for(const p of [front,back])p.ctx.clearRect(0,0,size,size);
  const jersey=getJersey(),number=String(jersey.number);
  label(front.ctx,number,.093,1.385,.088,.12);
  label(back.ctx,jersey.name,0,1.399,.082,.31);
  label(back.ctx,number,0,1.226,.275,.25);
  front.texture.needsUpdate=back.texture.needsUpdate=true;
  const nextMap=textures[jersey.kit==='alternate'?1:0];if(mat.map!==nextMap){mat.map=nextMap;mat.needsUpdate=true;}
 }
 repaint();refresh.push(repaint);
}
