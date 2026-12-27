import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const root=document.querySelector('#game');
const scene=new THREE.Scene();
scene.background=new THREE.Color(0x9bb4c2);
scene.fog=new THREE.Fog(0x9bb4c2,24,65);
const camera=new THREE.PerspectiveCamera(54,innerWidth/innerHeight,.1,120);
camera.position.set(0,2.25,10.8);
camera.lookAt(0,2.15,-7);
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.8));
renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.15;
root.prepend(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xdceeff,0x354452,2.0));
const sun=new THREE.DirectionalLight(0xffedcf,3.2);sun.position.set(-7,12,8);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-15;sun.shadow.camera.right=15;sun.shadow.camera.top=15;sun.shadow.camera.bottom=-15;scene.add(sun);
const fill=new THREE.DirectionalLight(0x75b9ff,1.1);fill.position.set(7,5,-8);scene.add(fill);
const mat=(color,roughness=.8,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
const floorMat=mat(0x286b78);
const floor=new THREE.Mesh(new THREE.PlaneGeometry(34,58),floorMat);floor.rotation.x=-Math.PI/2;floor.position.set(0,-.04,-8);floor.receiveShadow=true;scene.add(floor);
const lineMat=new THREE.MeshBasicMaterial({color:0xe9f3ee});
function line(x1,z1,x2,z2,w=.045){const len=Math.hypot(x2-x1,z2-z1);const m=new THREE.Mesh(new THREE.BoxGeometry(w,.018,len),lineMat);m.position.set((x1+x2)/2,.012,(z1+z2)/2);m.rotation.y=Math.atan2(x2-x1,z2-z1);scene.add(m)}
line(-4.5,2,4.5,2);line(-4.5,-4,4.5,-4);line(-4.5,-4,-4.5,2);line(4.5,-4,4.5,2);
const arc=new THREE.Mesh(new THREE.TorusGeometry(3.2,.035,8,90,Math.PI),lineMat);arc.rotation.x=Math.PI/2;arc.position.set(0,.02,-4.2);scene.add(arc);
// Goal frame and net
const postMat=mat(0xf1f4f4,.35,.25),red=mat(0xe34c46,.45);
function box(w,h,d,material,x,y,z){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;scene.add(m);return m}
const goalZ=-11.2, goalW=3.0, goalH=2.0;
box(.12,goalH,.12,postMat,-goalW/2,goalH/2,goalZ);box(.12,goalH,.12,postMat,goalW/2,goalH/2,goalZ);box(goalW+.12,.12,.12,postMat,0,goalH,goalZ);
const netMat=new THREE.LineBasicMaterial({color:0xe2e8e8,transparent:true,opacity:.48});
const netPoints=[];for(let i=0;i<=12;i++){let x=-goalW/2+i*goalW/12;netPoints.push(new THREE.Vector3(x,0,goalZ-.85),new THREE.Vector3(x,goalH,goalZ-.85));}
for(let j=0;j<=8;j++){let y=j*goalH/8;netPoints.push(new THREE.Vector3(-goalW/2,y,goalZ-.85),new THREE.Vector3(goalW/2,y,goalZ-.85));}
const netGeo=new THREE.BufferGeometry().setFromPoints(netPoints);scene.add(new THREE.LineSegments(netGeo,netMat));
// Goalkeeper: athletic, neutral stylized 3D mannequin with kit
const keeper=new THREE.Group();keeper.position.set(0,0,goalZ+.55);scene.add(keeper);
const skin=mat(0xb98261),shirt=mat(0xe0a52e),shorts=mat(0x172b3b),shoe=mat(0x101820),glove=mat(0xe9ece8);
function limb(parent,a,b,r1,r2,material){const d=new THREE.Vector3().subVectors(b,a);const mesh=new THREE.Mesh(new THREE.CylinderGeometry(r2,r1,d.length(),12),material);mesh.position.copy(a).add(b).multiplyScalar(.5);mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());mesh.castShadow=true;parent.add(mesh);return mesh}
const torso=new THREE.Mesh(new THREE.CapsuleGeometry(.29,.62,6,12),shirt);torso.position.y=1.25;torso.castShadow=true;keeper.add(torso);
const head=new THREE.Mesh(new THREE.SphereGeometry(.19,20,16),skin);head.position.set(0,1.92,0);head.castShadow=true;keeper.add(head);
const shortsMesh=new THREE.Mesh(new THREE.BoxGeometry(.52,.3,.3),shorts);shortsMesh.position.y=.78;shortsMesh.castShadow=true;keeper.add(shortsMesh);
for(const s of [-1,1]){
 limb(keeper,new THREE.Vector3(s*.14,.72,0),new THREE.Vector3(s*.17,.18,0),.105,.075,shorts);
 box(.23,.12,.38,shoe,s*.18,.09,.04).parent.remove; // shoe is placed separately below
 const sh=new THREE.Mesh(new THREE.BoxGeometry(.24,.12,.38),shoe);sh.position.set(s*.18,.09,.04);sh.castShadow=true;keeper.add(sh);
}
const arms=[];
for(const s of [-1,1]){
 const shoulder=new THREE.Vector3(s*.28,1.55,0),elbow=new THREE.Vector3(s*.58,1.82,.02),hand=new THREE.Vector3(s*.88,2.02,.02);
 const upper=limb(keeper,shoulder,elbow,.105,.085,shirt);const fore=limb(keeper,elbow,hand,.085,.065,skin);
 const palm=new THREE.Mesh(new THREE.SphereGeometry(.12,12,10),glove);palm.position.copy(hand);keeper.add(palm);arms.push({s,upper,fore,palm});
}
// Ball in foreground
const ballMat=mat(0xe86a28,.55);
const ball=new THREE.Mesh(new THREE.SphereGeometry(.19,24,18),ballMat);ball.position.set(0,.42,8.2);ball.castShadow=true;scene.add(ball);
const seams=new THREE.Group();ball.add(seams);const seamMat=new THREE.MeshBasicMaterial({color:0x252525});
for(let i=0;i<3;i++){const c=new THREE.Mesh(new THREE.TorusGeometry(.191,.008,5,50),seamMat);c.rotation.set(i*.9,i*.7,i*.4);seams.add(c)}
// Subtle arena background
const wall=mat(0x314757);box(34,9,.5,wall,0,4.5,-17);
for(let i=0;i<18;i++){const panel=box(1.35,2.4,.08,mat(i%2?0x476172:0x3b5667),-12+i*1.42,5,-16.7);panel.castShadow=false}
let aimX=0,aimY=1.15,score=0,throwing=false;
const marker=document.querySelector('#aimMarker'),aimText=document.querySelector('#aimText'),hint=document.querySelector('#hint'),result=document.querySelector('#result');
function setAim(clientX,clientY){const rect=renderer.domElement.getBoundingClientRect();const nx=(clientX-rect.left)/rect.width,ny=(clientY-rect.top)/rect.height;aimX=THREE.MathUtils.clamp((nx-.5)*5.1,-2.35,2.35);aimY=THREE.MathUtils.clamp(2.35-ny*2.7,.2,2.15);marker.style.left=(nx*100)+'%';marker.style.top=(ny*100)+'%';const horizontal=aimX<-.65?'LEVÁ STRANA':aimX>.65?'PRAVÁ STRANA':'STŘED BRANKY';const vertical=aimY>1.55?'HORNÍ ČÁST':aimY<.75?'DOLNÍ ČÁST':horizontal;aimText.textContent=vertical}
renderer.domElement.addEventListener('pointerdown',e=>{if(!throwing)setAim(e.clientX,e.clientY)});
renderer.domElement.addEventListener('pointermove',e=>{if(e.buttons&&!throwing)setAim(e.clientX,e.clientY)});
function showResult(text){result.textContent=text;result.classList.add('show');setTimeout(()=>result.classList.remove('show'),1450)}
function resetBall(){ball.position.set(0,.42,8.2);ball.scale.setScalar(1);throwing=false}
document.querySelector('#throwButton').addEventListener('click',()=>{
 if(throwing)return;throwing=true;hint.textContent='BRANKÁŘ REAGUJE…';
 const start=ball.position.clone();const target=new THREE.Vector3(aimX,aimY,goalZ+.2);const t0=performance.now();const duration=850;
 function fly(now){const t=Math.min((now-t0)/duration,1);const p=start.clone().lerp(target,t);p.y+=Math.sin(t*Math.PI)*1.6;ball.position.copy(p);ball.rotation.x+=.12;ball.rotation.z+=.08;
  if(t<1){requestAnimationFrame(fly)}else{
   const save=Math.abs(aimX)<.78&&aimY<1.85&&aimY>.42;
   if(save){showResult('BRANKÁŘ CHYTÁ!');keeper.rotation.z=aimX<0?-.22:.22}
   else{score++;document.querySelector('#score').textContent=score;showResult('GÓÓÓL!');}
   setTimeout(()=>{keeper.rotation.z=0;resetBall();hint.textContent='Zamíření změň tažením prstu po obrazovce'},1150);
  }
 }requestAnimationFrame(fly);
});
function animate(){requestAnimationFrame(animate);keeper.position.x=Math.sin(performance.now()*.0007)*.035;renderer.render(scene,camera)}
animate();
function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)}
addEventListener('resize',resize);
document.querySelector('#loading').classList.add('done');
setTimeout(()=>document.querySelector('#loading').remove(),500);