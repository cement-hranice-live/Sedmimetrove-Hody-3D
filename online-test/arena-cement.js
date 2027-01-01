import * as THREE from 'three';
import {buildCementHall} from './cement-hall.js?v=4';
import {createCementPlayers} from './cement-players.js?v=4';
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
export function makeArena(board,aim,failed,onStatus=()=>{}){
 const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.65));
 renderer.outputColorSpace=THREE.SRGBColorSpace;
 renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
 renderer.domElement.className='arena3d';renderer.domElement.setAttribute('aria-label','3D hala Cement Hranice');
 renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();failed();});
 const scene=new THREE.Scene();scene.background=new THREE.Color(0x9b9e9c);scene.fog=new THREE.Fog(0x9b9e9c,55,90);
 const camera=new THREE.PerspectiveCamera(42,2,.1,110);
 scene.add(new THREE.HemisphereLight(0xf0f6ff,0x7d7771,1.30));
 const light=new THREE.DirectionalLight(0xfff5e6,2.0);light.position.set(-8,15,5);scene.add(light);
 const fill=new THREE.DirectionalLight(0xc3dfff,.63);fill.position.set(9,8,-10);scene.add(fill);
 const hall=buildCementHall(scene,renderer,camera);
 const detailed=createCementPlayers(scene,{onStatus});
 // A consistent temporary set of low-cost rigs while the *whole* detailed team loads.
 const blue=new THREE.MeshStandardMaterial({color:0x245dbe}),red=new THREE.MeshStandardMaterial({color:0xbd3949}),
  skin=new THREE.MeshStandardMaterial({color:0xe4b18b}),dark=new THREE.MeshStandardMaterial({color:0x172437}),
  white=new THREE.MeshStandardMaterial({color:0xf0f3f5}),orange=new THREE.MeshStandardMaterial({color:0xe98b27}),green=new THREE.MeshStandardMaterial({color:0x2e9b65});
 const sphere=new THREE.SphereGeometry(1,12,8),cyl=new THREE.CylinderGeometry(1,1,1,10),box=new THREE.BoxGeometry(1,1,1);
 function part(parent,geo,mat,x,y,z,sx,sy,sz){const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);parent.add(m);return m;}
 function basic(team,role){
  const root=new THREE.Group(),body=new THREE.Group();root.add(body);scene.add(root);
  const kit=role===0?(team===0?orange:green):(team===0?blue:red);
  part(body,sphere,kit,0,1.23,0,.24,.34,.15);
  part(body,box,white,0,1.29,.15,.29,.055,.017);
  part(body,sphere,skin,0,1.72,.015,.11,.14,.11);
  part(body,sphere,dark,0,1.80,-.025,.115,.07,.10);
  part(body,sphere,dark,0,.87,0,.22,.16,.13);
  const arms=[],legs=[];
  for(const sign of [-1,1]){
   const arm=new THREE.Group();arm.position.set(sign*.23,1.43,.01);body.add(arm);arms.push(arm);
   part(arm,cyl,kit,0,-.10,0,.073,.22,.073);part(arm,cyl,role===0?kit:skin,0,-.28,.028,.052,.23,.052);
   part(arm,sphere,skin,0,-.415,.028,.063,.065,.063);
   const leg=new THREE.Group();leg.position.set(sign*.112,.83,0);body.add(leg);legs.push(leg);
   part(leg,cyl,dark,0,-.19,0,.09,.38,.09);part(leg,cyl,role===0?dark:skin,0,-.50,0,.063,.27,.063);
   part(leg,cyl,role===0?dark:white,0,-.67,0,.061,.16,.061);part(leg,box,white,0,-.775,.047,.145,.10,.24);
  }
  root.visible=false;return {root,body,arms,legs};
 }
 const simple=Array.from({length:14},(_,id)=>basic(Math.floor(id/7),id%7));
 const ball=hall.makeBall();scene.add(ball);
 const halo=new THREE.Mesh(new THREE.RingGeometry(.39,.49,36),new THREE.MeshBasicMaterial({color:0xffe45e,side:THREE.DoubleSide,depthTest:false,depthWrite:false}));halo.rotation.x=-Math.PI/2;halo.renderOrder=10;scene.add(halo);
 const ballMarker=new THREE.Mesh(new THREE.RingGeometry(.14,.20,24),new THREE.MeshBasicMaterial({color:0xfff06a,side:THREE.DoubleSide,depthTest:false,depthWrite:false}));ballMarker.rotation.x=-Math.PI/2;ballMarker.renderOrder=9;scene.add(ballMarker);
 const target=new THREE.Mesh(new THREE.RingGeometry(.065,.105,32),new THREE.MeshBasicMaterial({color:0xffe66d,side:THREE.DoubleSide,depthTest:false,depthWrite:false}));target.renderOrder=12;scene.add(target);
 const shadowTex=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),d=g.createRadialGradient(32,32,1,32,32,32);d.addColorStop(0,'rgba(22,28,36,.50)');d.addColorStop(1,'rgba(22,28,36,0)');g.fillStyle=d;g.fillRect(0,0,64,64);return new THREE.CanvasTexture(c)})();
 const shadows=Array.from({length:14},()=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(.95,.75),new THREE.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false,toneMapped:false}));m.rotation.x=-Math.PI/2;m.position.y=.045;scene.add(m);return m});
 const pState=Array.from({length:14},(_,id)=>({id,team:Math.floor(id/7),role:id%7,x:NaN,z:NaN,vx:0,vz:0,angle:0,step:id*.73,motion:{x:0,z:0,hold:0,def:0,receive:0,breath:id*.81}}));
 let last=null,viewer=0,mode='',lastSize='',lastTime=0,frameCount=0,elapsed=0,flightFrom=-1,flightAge=0,ratio=Math.min(devicePixelRatio||1,1.65),disposed=false;
 const ray=new THREE.Raycaster(),plane=new THREE.Plane(new THREE.Vector3(0,0,1),-20),point=new THREE.Vector3();
 renderer.domElement.addEventListener('pointerdown',e=>{
  if(last?.mode!=='pen'||last.shooter!==viewer||last.phase!=='aim')return;
  const r=renderer.domElement.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1),camera);
  if(ray.ray.intersectPlane(plane,point)&&Math.abs(point.x)<=1.5&&point.y>=0&&point.y<=2)aim(.5-point.x/3,1-point.y/2);
 });
 board.append(renderer.domElement);
 function size(){const r=board.getBoundingClientRect(),w=Math.round(r.width),h=Math.round(r.height);if(w<2||h<2)return false;const key=w+'x'+h;if(key!==lastSize){lastSize=key;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}return true;}
 function basicPose(p,visible,keeperReach=0){const u=simple[p.id];u.root.visible=visible;if(!visible)return;u.root.position.set(p.x,0,p.z);u.root.rotation.y=p.angle;
  const run=Math.min(1,Math.hypot(p.vx,p.vz)/3.8),gait=Math.sin(p.step)*run*.7;
  u.legs[0].rotation.x=gait;u.legs[1].rotation.x=-gait;
  u.arms[0].rotation.x=-gait*.8;u.arms[1].rotation.x=gait*.8;
  u.arms[0].rotation.z=p.role===0?-1.35:-.10;u.arms[1].rotation.z=p.role===0?1.35:.10;
  u.body.position.y=p.role===0?Math.max(0,keeperReach-.95)*.45:0;
 }
 function smoothPlayer(p,tx,tz,dt,holder,defending,facing){
  if(!Number.isFinite(p.x)||Math.hypot(tx-p.x,tz-p.z)>5){p.x=tx;p.z=tz;p.vx=p.vz=0;p.angle=facing;}
  const dx=tx-p.x,dz=tz-p.z,k=1-Math.exp(-dt*21),vx=dx*k/Math.max(.016,dt),vz=dz*k/Math.max(.016,dt);
  p.x+=dx*k;p.z+=dz*k;p.vx=vx;p.vz=vz;
  const speed=Math.hypot(vx,vz),wanted=speed>.22?Math.atan2(vx,vz):facing;
  p.angle+=Math.atan2(Math.sin(wanted-p.angle),Math.cos(wanted-p.angle))*Math.min(1,dt*13);
  p.step=(p.step+Math.min(speed,5.8)*dt*3.1)%(Math.PI*2);
  const m=p.motion,blend=Math.min(1,dt*9);m.x+=(vx-m.x)*blend;m.z+=(vz-m.z)*blend;m.hold+=((holder?1:0)-m.hold)*blend;m.def+=((defending?1:0)-m.def)*blend;m.breath+=dt*2.2;
 }
 function draw(s,me,dt,now){
  if(disposed||!size())return;
  last=s;viewer=me;
  if(mode!==s.mode){mode=s.mode;detailed.hide();flightFrom=-1;for(const p of pState){p.x=NaN;p.keeperSave=null;p.throwAnim=null;}detailed.ensure(mode);}
  if(mode==='match'){
   // Transform the online horizontal court (x along length) into the original
   // hall coordinates. The camera keeps right/up directions identical on both phones.
   const factor=Math.max(1,1.85/camera.aspect);
   camera.position.set(-16*factor,28*factor,0);camera.lookAt(0,0,0);
   const b=s.ball,owner=b.owner>=0?s.players[b.owner]:null;
   const thrower=b.owner<0&&['shot','pass'].includes(b.kind)&&Number.isInteger(b.from)?b.from:-1;
   if(thrower!==flightFrom){flightFrom=thrower;flightAge=0;}else flightAge+=dt;

   for(const p of pState){
    const src=s.players[p.id],tx=10-src.y,tz=src.x-20,home=(p.team===0)===(s.half===1)?0:Math.PI;
    const facing=p.role===0?Math.atan2((10-b.y)-tx,b.x-20-tz):home;
    smoothPlayer(p,tx,tz,dt,b.owner===p.id,!!owner&&owner.t!==p.team,facing);
    if(Number.isFinite(src.angle)){
      p.angle=src.angle;p.step=src.step;p.vx=-src.vy;p.vz=src.vx;p.motion=src.motion?{...src.motion}:p.motion;
      p.keeperSave=src.keeperSave;p.throwAnim=src.throwAnim;p.jumpTime=src.jumpTime;p.blockTime=src.blockTime;p.catchTime=src.catchTime;p.substitute=src.substitute;p.penaltyRemaining=src.penaltyRemaining;
    }else{p.keeperSave=null;p.throwAnim=null;p.penaltyRemaining=0;}
    shadows[p.id].visible=!(p.penaltyRemaining>0);shadows[p.id].position.set(p.x,.045,p.z);
   }
   const ballPose={x:10-b.y,z:b.x-20,y:Number.isFinite(b.height)?b.height:b.owner>=0?.75:b.kind==='shot'?1.25:.85,owner:b.owner};
   const result=detailed.renderMatch(pState,ballPose,s.active[me],dt);
   for(const p of pState)basicPose(p,!result&&!(p.penaltyRemaining>0));
   const player=pState[s.active[me]];halo.visible=true;halo.position.set(player.x,.07,player.z);
   if(result?.ownerBall)ball.position.set(...result.ownerBall);
   else if(owner){const p=pState[b.owner];ball.position.set(p.x+.27*Math.sin(p.angle),.5+.45*Math.abs(Math.sin(now*.012)),p.z+.27*Math.cos(p.angle));}
   else ball.position.set(ballPose.x,ballPose.y,ballPose.z);
   ballMarker.visible=true;ballMarker.position.set(ball.position.x,.071,ball.position.z);target.visible=false;
  }else{
   camera.position.set(0,1.18,20-Math.max(4.05,5.3/camera.aspect));camera.lookAt(0,1.06,20);
   const k=s.keeper,team=1-s.shooter,p=pState[team*7],ty=(1-k.y)*2,tx=(.5-k.x)*3;
   smoothPlayer(p,tx,19.65,dt,false,true,Math.PI);p.angle=Math.PI;
   p.throwAnim=null;p.penaltyRemaining=0;p.keeperSave={x:tx,y:ty,z:20,age:.4,duration:.72,at:.45,goalY:ty};
   const f=s.flight,t=f?clamp(f.elapsed/f.duration,0,1):0;
   if(f?.pos)ball.position.set(f.pos.x,f.pos.y,f.pos.z);else ball.position.set(f?(.5-f.x)*3*t:0,f?.65*(1-t)+(1-f.y)*2*t+Math.sin(t*Math.PI)*.2:.65,20-(f?2.65*(1-t)+.13*t:2.65));
   const ready=detailed.renderPenalty(p,{x:ball.position.x,y:ball.position.y,z:ball.position.z});
   for(const other of pState){basicPose(other,other===p&&!ready,ty);shadows[other.id].visible=other===p;if(other===p)shadows[other.id].position.set(p.x,.045,p.z);}
   target.visible=s.shooter===me&&s.phase==='aim';target.position.set((.5-s.aim.x)*3,(1-s.aim.y)*2,19.62);
   halo.visible=false;ballMarker.visible=false;
  }
  ball.rotation.x+=dt*8;ball.rotation.z+=dt*3;hall.update(s,dt);
  // Only reduce resolution, never switch individual players to different models.
  if(lastTime&&now-lastTime<500){elapsed+=now-lastTime;frameCount++;}lastTime=now;
  if(elapsed>1800){const avg=elapsed/Math.max(1,frameCount);if(avg>31&&ratio>.85){ratio=Math.max(.85,ratio*.83);renderer.setPixelRatio(ratio);lastSize='';}elapsed=frameCount=0;}
  renderer.render(scene,camera);
 }
 return {render:draw,show(on){renderer.domElement.hidden=!on;},dispose(){disposed=true;renderer.dispose();renderer.domElement.remove();}};
}
