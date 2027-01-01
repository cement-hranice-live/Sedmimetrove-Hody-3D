import * as THREE from 'three';
// Online visual adapter, extracted from the user-owned SH Žáčkova scene in test-modelu/match.html.
// Game progression and score are exclusively the online host's snapshots.
export function buildCementHall(scene,renderer,camera){
const mobile=matchMedia('(pointer:coarse)').matches;
const direction=team=>team===0?1:-1;
const M={clock:0,score:[0,0],phase:'play',goalPause:null};
function buildHallEnvironment(){
 const c=document.createElement('canvas');c.width=512;c.height=256;const g=c.getContext('2d');
 const grad=g.createLinearGradient(0,0,0,256);
 grad.addColorStop(0,'#aab7c8');grad.addColorStop(.26,'#929da5');grad.addColorStop(.49,'#555d64');grad.addColorStop(.69,'#514c44');grad.addColorStop(1,'#787269');
 g.fillStyle=grad;g.fillRect(0,0,512,256);
 for(let i=0;i<8;i++){const x=i*64+32,y=55+(i%2)*10;
  const glow=g.createRadialGradient(x,y,1,x,y,24);glow.addColorStop(0,'#fffdf7');glow.addColorStop(.24,'rgba(215,232,248,.65)');glow.addColorStop(1,'rgba(215,232,248,0)');
  g.fillStyle=glow;g.fillRect(x-25,y-24,50,48);
  g.fillStyle='#fffcf4';g.fillRect(x-12,y-2,24,4);
 }
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.mapping=THREE.EquirectangularReflectionMapping;
 const pmrem=new THREE.PMREMGenerator(renderer);const env=pmrem.fromEquirectangular(t);scene.environment=env.texture;t.dispose();pmrem.dispose();
}
try{if(renderer.capabilities.isWebGL2)buildHallEnvironment()}catch(e){console.warn('Reflexní materiály:',e)}
const mat=(color,roughness=.85)=>new THREE.MeshStandardMaterial({color,roughness});
const wood=mat(0xb77b3f),wall=mat(0xc39554),baseMat=mat(0x253d58),steel=mat(0x74476b),blue=mat(0x235c97),white=mat(0xf5f2ea),stepMat=mat(0x82858b),rubber=mat(0x263244);
const boxGeo=new THREE.BoxGeometry(1,1,1),boxBatches=new Map();
function box(w,h,d,x,y,z,material){if(!boxBatches.has(material))boxBatches.set(material,[]);boxBatches.get(material).push([w,h,d,x,y,z])}
function flushBoxes(){const o=new THREE.Object3D();for(const [material,items] of boxBatches){const m=new THREE.InstancedMesh(boxGeo,material,items.length);items.forEach(([w,h,d,x,y,z],i)=>{o.position.set(x,y,z);o.scale.set(w,h,d);o.updateMatrix();m.setMatrixAt(i,o.matrix)});scene.add(m)}boxBatches.clear()}
// SH Žáčkova: textured grey sports surface and blue perimeter.
function matchFloorTexture(){
 const c=document.createElement('canvas');c.width=c.height=512;const g=c.getContext('2d');let seed=4417;
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 g.fillStyle='#b9bcba';g.fillRect(0,0,512,512);
 for(let i=0;i<22000;i++){const x=rand()*512,y=rand()*512,size=.5+rand()*1.5;g.fillStyle=rand()>.5?'rgba(75,70,65,.09)':'rgba(250,248,241,.12)';g.fillRect(x,y,size,size)}
 for(let i=0;i<70;i++){const x=rand()*512,y=rand()*512,l=3+rand()*19;g.strokeStyle='rgba(65,49,38,.06)';g.lineWidth=.5+rand();g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+l*.6,y+3,x+l,y+(rand()-.5)*5);g.stroke()}
 const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.repeat.set(5,10);tex.anisotropy=Math.min(12,renderer.capabilities.getMaxAnisotropy());return tex
}
const floorTexture=matchFloorTexture();
// Satin indoor sport flooring, with micrograin and soft overhead highlights.
const matchFloorMat=new THREE.MeshPhysicalMaterial({map:floorTexture,roughness:.57,color:0xd9dfe1,clearcoat:.32,clearcoatRoughness:.44,envMapIntensity:.82});
const zoneFloorMat=new THREE.MeshPhysicalMaterial({map:floorTexture,roughness:.59,color:0x205dbe,clearcoat:.28,clearcoatRoughness:.45,envMapIntensity:.74});
function floorLighting(material){
 material.onBeforeCompile=shader=>{
 shader.vertexShader='varying vec3 vCourtWorld;\n'+shader.vertexShader;
 shader.vertexShader=shader.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvCourtWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
 shader.fragmentShader='varying vec3 vCourtWorld;\n'+shader.fragmentShader;
 shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
 float side=smoothstep(7.5,10.,abs(vCourtWorld.x)),end=smoothstep(16.7,20.5,abs(vCourtWorld.z));
 float lamp=pow(.5+.5*cos((vCourtWorld.z+1.6)*1.2083),3.);
 float exposure=1.045-.13*side-.055*end+.035*lamp;
 float grain=sin(vCourtWorld.x*410.)*sin(vCourtWorld.z*380.);
 float aa=1.-smoothstep(.65,3.14159,max(fwidth(vCourtWorld.x*410.),fwidth(vCourtWorld.z*380.)));
 diffuseColor.rgb*=exposure*(1.+.021*grain*aa);
 `);
 };
 material.customProgramCacheKey=()=> 'court-satin-v1';
}
floorLighting(matchFloorMat);floorLighting(zoneFloorMat);
blue.roughness=.60;blue.envMapIntensity=.55;
white.roughness=.52;white.envMapIntensity=.65;
box(26.5,.16,51,0,-.10,-1.7,blue);
const playingSurface=new THREE.Mesh(new THREE.PlaneGeometry(20,40),matchFloorMat);playingSurface.rotation.x=-Math.PI/2;playingSurface.position.y=.008;scene.add(playingSurface);
const lineMat=new THREE.MeshBasicMaterial({color:0xf9fcff,toneMapped:false});const lineGeo=new THREE.PlaneGeometry(1,1),lineItems=[];
function stripe(x1,z1,x2,z2,width=.05){let dx=x2-x1,dz=z2-z1;lineItems.push([(x1+x2)/2,(z1+z2)/2,width,Math.hypot(dx,dz),Math.atan2(dx,dz)])}
function flushLines(){const m=new THREE.InstancedMesh(lineGeo,lineMat,lineItems.length),o=new THREE.Object3D();lineItems.forEach(([x,z,w,l,r],i)=>{o.rotation.set(-Math.PI/2,0,r);o.position.set(x,.037,z);o.scale.set(w,l,1);o.updateMatrix();m.setMatrixAt(i,o.matrix)});scene.add(m)}
// Court lines and both goal areas: straight section plus quarter-circle arcs.
for(const x of [-10,10])stripe(x,-20,x,20);for(const z of [-20,0,20])stripe(-10,z,10,z);
function areaPath(sign,r){let pts=[];for(let i=0;i<=24;i++){let t=Math.PI/2*i/24;pts.push([-1.5-r*Math.cos(t),sign*(20-r*Math.sin(t))])}pts.push([1.5,sign*(20-r)]);for(let i=1;i<=24;i++){let t=Math.PI/2*(1-i/24);pts.push([1.5+r*Math.cos(t),sign*(20-r*Math.sin(t))])}return pts}
function pathLine(pts,dashed=false){let total=0;for(let i=1;i<pts.length;i++){let [x,z]=pts[i-1],[u,v]=pts[i],d=Math.hypot(u-x,v-z);if(!dashed)stripe(x,z,u,v);else{for(let k=0;k<d;){let f=(total+k)%.30,step=Math.min(d-k,.30-f);if(f<.15){let end=Math.min(step,.15-f);stripe(x+(u-x)*k/d,z+(v-z)*k/d,x+(u-x)*(k+end)/d,z+(v-z)*(k+end)/d,.044)}k+=Math.max(step,.0001)}total+=d}}}
for(const s of [-1,1]){pathLine(areaPath(s,6));pathLine(areaPath(s,9),true);stripe(-.5,s*13,.5,s*13);stripe(-.075,s*16,.075,s*16)}
for(const sign of [-1,1]){
 const shape=new THREE.Shape(),path=areaPath(sign,6);shape.moveTo(path[0][0],-path[0][1]);for(const [x,z] of path.slice(1))shape.lineTo(x,-z);shape.closePath();
 const geo=new THREE.ShapeGeometry(shape),p=geo.attributes.position,uv=geo.attributes.uv;
 for(let i=0;i<p.count;i++)uv.setXY(i,(p.getX(i)+10)/20,(p.getY(i)+20)/40);
 const m=new THREE.Mesh(geo,zoneFloorMat);m.rotation.x=-Math.PI/2;m.position.y=.012;scene.add(m);
}

// Fine, open goal nets: shared edge nodes, soft sag, fixed frame and floor.
const goalNets=new Map();
const netFarMat=new THREE.LineBasicMaterial({color:0xf1eee8,transparent:false,depthWrite:true});
const netCordMat=new THREE.MeshStandardMaterial({color:0xf4f5f2,roughness:.88,metalness:0,envMapIntensity:.4});
const netCordGeo=new THREE.CylinderGeometry(.0034,.0034,1,5,1,true);
const cordA=new THREE.Vector3(),cordB=new THREE.Vector3(),cordDir=new THREE.Vector3(),cordUp=new THREE.Vector3(0,1,0),cordTransform=new THREE.Object3D();
function goalNetDepth(v){return .91-.29*v}
function rearX(u,v){return -1.5+3*u+.006*Math.sin(Math.PI*u)*Math.sin(21*u+7*v)}
function rearY(u,v){return 2*v-.012*Math.sin(Math.PI*v)*(.64+.36*Math.sin(13*u+8*v))}
function syncGoalCords(n){
 const p=n.geo.attributes.position.array;
 for(let i=0;i<p.length;i+=6){
   cordA.fromArray(p,i);cordB.fromArray(p,i+3);cordDir.subVectors(cordB,cordA);
   const length=cordDir.length();
   cordTransform.position.copy(cordA).add(cordB).multiplyScalar(.5);
   cordTransform.scale.set(1,length+.0016,1);
   cordTransform.quaternion.setFromUnitVectors(cordUp,cordDir.divideScalar(Math.max(length,1e-8)));
   cordTransform.updateMatrix();n.cords.setMatrixAt(i/6,cordTransform.matrix);
 }
 n.cords.instanceMatrix.needsUpdate=true;n.cordsDirty=false;
}
function goal(s){const z=s*20;
 for(let side of [-1,1])for(let i=0;i<10;i++)box(.08,.2,.08,side*1.54,.1+i*.2,z,i%2?white:blue);
 for(let i=0;i<16;i++)box(3.16/16,.08,.08,-1.58+(i+.5)*3.16/16,2.04,z,i%2?white:blue);
 const vertices=[],nx=24,ny=16,nz=7;
 const rear=(u,v)=>{const x=rearX(u,v),y=rearY(u,v);return [x,y,z+s*(goalNetDepth(v)+.10*Math.sin(Math.PI*v)*Math.sin(Math.PI*u))]};
 const side=(sign,t,v)=>[sign*(1.5+.045*Math.sin(Math.PI*t)*Math.sin(Math.PI*v)),rearY(sign<0?0:1,v),z+s*goalNetDepth(v)*t];
 const roof=(u,t)=>[-1.5+3*u+(rearX(u,1)-(-1.5+3*u))*t,2-.047*Math.sin(Math.PI*t)*Math.sin(Math.PI*u),z+s*goalNetDepth(1)*t];
 function grid(point,nu,nv,drawU,drawV){
  for(let i=0;i<=nu;i++)if(drawU(i))for(let j=0;j<nv;j++)vertices.push(...point(i/nu,j/nv),...point(i/nu,(j+1)/nv));
  for(let j=0;j<=nv;j++)if(drawV(j))for(let i=0;i<nu;i++)vertices.push(...point(i/nu,j/nv),...point((i+1)/nu,j/nv))
 }
 grid(rear,nx,ny,()=>true,()=>true);
 for(const sideSign of [-1,1])grid((t,v)=>side(sideSign,t,v),nz,ny,i=>i<nz,()=>true);
 grid(roof,nx,nz,i=>i>0&&i<nx,j=>j<nz);
 const geo=new THREE.BufferGeometry(),positions=new THREE.Float32BufferAttribute(vertices,3);
 positions.setUsage(THREE.DynamicDrawUsage);geo.setAttribute('position',positions);
 const lines=new THREE.LineSegments(geo,netFarMat);lines.frustumCulled=false;scene.add(lines);
 const cords=new THREE.InstancedMesh(netCordGeo,netCordMat,vertices.length/6);
 cords.instanceMatrix.setUsage(THREE.DynamicDrawUsage);cords.frustumCulled=false;cords.visible=false;scene.add(cords);
 const n={sign:s,z,geo,rest:positions.array.slice(),lines,cords,cordsDirty:true,age:-1};goalNets.set(s,n);
}
goal(-1);goal(1);
function updateGoalNets(){
 const g=M.goalPause,active=g?.impact,elapsed=g?g.duration-g.time-.14:-1;
 for(const n of goalNets.values()){
   const detail=(Math.abs(camera.position.z-n.z)<10&&camera.position.y<5&&Math.abs(camera.position.x)<8)||(M.phase==='aim'&&n.sign===direction(0)&&Math.hypot(camera.position.x,camera.position.z-n.z)<24);
   n.lines.visible=!detail;n.cords.visible=detail;
   const age=active?.sign===n.sign&&elapsed>=0?elapsed:-1;
   // Animate only the impacted net (30/24 Hz). Shared endpoints stay joined.
   if((age<0&&n.age>=0)||(age>=0&&(n.age<0||age-n.age>=1/(mobile?24:30)))){
     const pos=n.geo.attributes.position,arr=pos.array,rest=n.rest;
     if(age<0)arr.set(rest);
     else for(let i=0;i<arr.length;i+=3){
       const x=rest[i],y=rest[i+1],depth=(rest[i+2]-n.z)*n.sign;
       const r=Math.hypot(x-active.x,y-active.y);
       const tension=Math.min(1,depth/.62)*Math.max(0,Math.sin(Math.PI*y/2));
       const localAge=age-r*.10,fade=Math.exp(-r*r/1.05)*Math.exp(-Math.max(0,localAge)*5.2);
       const wave=localAge<0?0:active.amp*fade*Math.sin(localAge*20)*tension;
       arr[i]=x;arr[i+1]=y;arr[i+2]=rest[i+2]+n.sign*wave;
     }
     pos.needsUpdate=true;n.age=age;n.cordsDirty=true;
   }
   if(detail&&n.cordsDirty)syncGoalCords(n)
 }
}
// Match hall reuses the photo-based training reconstruction at true match coordinates.
let updateHallScore=()=>{},paintCenterCrest=()=>{};
{
 function hallTexture(){
   const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');
   g.fillStyle='#ded9d8';g.fillRect(0,0,256,256);
   let seed=12719;for(let i=0;i<9800;i++){seed=(1664525*seed+1013904223)>>>0;const x=seed%256;seed=(1664525*seed+1013904223)>>>0;const y=seed%256;g.fillStyle=i%2?'rgba(234,236,237,.11)':'rgba(55,61,64,.08)';g.fillRect(x,y,1,1);}
   const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(3,3);return t;
 }
 // Procedurální dřevěné palubky: vlastní kresba vláken, spár a sukovitosti.
 function hallWood(){
   const c=document.createElement('canvas');c.width=1024;c.height=512;const g=c.getContext('2d');let seed=8193;
   const rnd=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
   const widths=[80,88,82,91,79,85,87,83,90,81,91,87];let x=0;
   for(const width of widths){
     const shade=(rnd()-.5)*24,r=192+shade,green=134+shade*.8,b=73+shade*.45;
     const gr=g.createLinearGradient(x,0,x+width,0);
     gr.addColorStop(0,'rgb('+(r-14)+','+(green-12)+','+(b-8)+')');
     gr.addColorStop(.12,'rgb('+r+','+green+','+b+')');
     gr.addColorStop(.66,'rgb('+(r+8)+','+(green+5)+','+(b+2)+')');
     gr.addColorStop(1,'rgb('+(r-9)+','+(green-8)+','+(b-5)+')');
     g.fillStyle=gr;g.fillRect(x,0,width,512);
     for(let j=0;j<68;j++){
       const gx=x+rnd()*width,drift=(rnd()-.5)*5;g.strokeStyle=rnd()>.49?'rgba(74,38,10,.12)':'rgba(255,215,151,.15)';g.lineWidth=.35+rnd()*.8;
       g.beginPath();g.moveTo(gx,-10);g.bezierCurveTo(gx+drift,170,gx-drift*.6,340,gx+drift*.4,522);g.stroke();
     }
     if(rnd()>.39){
       const kx=x+width*(.23+.54*rnd()),ky=45+rnd()*421;
       for(let j=0;j<6;j++){g.strokeStyle='rgba(81,43,17,'+(.15-j*.018)+')';g.lineWidth=.68;g.beginPath();g.ellipse(kx,ky,1.3+j*1.35,3+j*4.3,.04,0,Math.PI*2);g.stroke();}
     }
     g.fillStyle='rgba(45,28,12,.43)';g.fillRect(x,0,1.5,512);g.fillStyle='rgba(246,207,146,.24)';g.fillRect(x+2,0,1,512);x+=width;
   }
   const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(10,1);t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return t;
 }
 const concrete=hallTexture(),wood=hallWood();
 const matWall=new THREE.MeshStandardMaterial({map:concrete,color:0xf4eeeb,roughness:.91,envMapIntensity:.22});
 const matBack=matWall.clone();
 const matWood=new THREE.MeshStandardMaterial({map:wood,color:0xffffff,roughness:.63,envMapIntensity:.37});
 const matBeam=new THREE.MeshStandardMaterial({color:0x764522,roughness:.70,envMapIntensity:.28});
 const matBase=new THREE.MeshStandardMaterial({color:0x82736e,roughness:.84});
 const matColumn=new THREE.MeshStandardMaterial({color:0xd9d3ce,roughness:.76,envMapIntensity:.35});
 const matNavySteel=new THREE.MeshStandardMaterial({color:0x243b62,roughness:.58,metalness:.22,envMapIntensity:.35});
 const matGalvanized=new THREE.MeshStandardMaterial({color:0xb9bec1,roughness:.65,metalness:.24});
 const matGalleryWire=new THREE.MeshStandardMaterial({color:0xc2bdbb,roughness:.68,metalness:.15});
 const matDoor=new THREE.MeshStandardMaterial({color:0x684627,roughness:.8});
 const matBlueWall=new THREE.MeshStandardMaterial({color:0x214e92,roughness:.74});
 const matRoof=new THREE.MeshStandardMaterial({color:0x303d43,roughness:.9});
 const matAcoustic=new THREE.MeshStandardMaterial({color:0x9e573d,roughness:.96});
 const matOchre=new THREE.MeshStandardMaterial({map:concrete,color:0xc39243,roughness:.9,envMapIntensity:.16});
 const matPanelJoint=new THREE.MeshStandardMaterial({color:0x807d72,roughness:.9});
 const matDarkWindow=new THREE.MeshStandardMaterial({color:0x202c30,roughness:.66});
 const matSeatFrame=new THREE.MeshStandardMaterial({color:0x713a59,roughness:.53,metalness:.24,envMapIntensity:.35});
 function curtainTexture(){
   const c=document.createElement('canvas');c.width=512;c.height=256;const g=c.getContext('2d');
   g.fillStyle='#b7434d';g.fillRect(0,0,512,256);
   for(let x=0;x<512;x+=32){const fold=g.createLinearGradient(x,0,x+32,0);fold.addColorStop(0,'rgba(63,15,28,.30)');fold.addColorStop(.42,'rgba(239,131,129,.11)');fold.addColorStop(.78,'rgba(95,21,34,.10)');fold.addColorStop(1,'rgba(63,15,28,.30)');g.fillStyle=fold;g.fillRect(x,0,32,256);}
   const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
 }
 const matCurtain=new THREE.MeshStandardMaterial({map:curtainTexture(),roughness:.96,side:THREE.DoubleSide});
 // Závěsy tvoří skutečné vlny tkaniny, ne ploché obdélníky.
 const curtainGeo=new THREE.PlaneGeometry(4.70,3.39,38,10),curtainPos=curtainGeo.attributes.position;
 for(let i=0;i<curtainPos.count;i++){
   const x=curtainPos.getX(i),y=curtainPos.getY(i),u=(x+2.35)/4.7,v=(y+1.695)/3.39;
   const wave=.065*Math.sin(u*Math.PI*24+.18*Math.sin(v*4))+.024*Math.sin(u*Math.PI*49+v*.65);
   curtainPos.setXYZ(i,x,y-.016*Math.sin(u*Math.PI*24)*(1-v),wave*(.75+.25*v));
 }
 curtainGeo.computeVertexNormals();
 const matWindowPillar=new THREE.MeshStandardMaterial({color:0xbec2bd,roughness:.75});
 const matGlass=new THREE.MeshStandardMaterial({color:0xa9bbc3,emissive:0xa5bcce,emissiveIntensity:.42,roughness:.36,envMapIntensity:.6});
 // Vodorovná vlákna lakovaného dřeva podle fotografie skutečných lavic.
 function benchWood(){
   const c=document.createElement('canvas');c.width=1024;c.height=128;const g=c.getContext('2d');
   let seed=38127;const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
   const base=g.createLinearGradient(0,0,0,128);
   base.addColorStop(0,'#a67743');base.addColorStop(.12,'#c79862');base.addColorStop(.52,'#bd8d56');base.addColorStop(.9,'#b0824d');base.addColorStop(1,'#946539');
   g.fillStyle=base;g.fillRect(0,0,1024,128);
   for(let i=0;i<190;i++){const y=rnd()*128,d=(rnd()-.5)*8;g.strokeStyle=rnd()>.48?'rgba(75,40,18,.16)':'rgba(255,215,154,.19)';g.lineWidth=.25+rnd()*1.1;g.beginPath();g.moveTo(-20,y);g.bezierCurveTo(340,y+d,680,y-d,1044,y);g.stroke();}
   for(let i=0;i<4;i++){const x=90+rnd()*850,y=15+rnd()*98;for(let j=0;j<5;j++){g.strokeStyle='rgba(80,43,21,.14)';g.lineWidth=.8;g.beginPath();g.ellipse(x,y,5+j*7,1.4+j*1.6,0,0,Math.PI*2);g.stroke();}}
   const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return t;
 }
 const matBench=new THREE.MeshStandardMaterial({map:benchWood(),color:0xffffff,roughness:.59,envMapIntensity:.29});
 const matPurple=new THREE.MeshStandardMaterial({color:0x784c78,roughness:.52,metalness:.18,envMapIntensity:.45});
 const matMetal=new THREE.MeshStandardMaterial({color:0x42474d,roughness:.54,metalness:.38,envMapIntensity:.62});
 const matRubber=new THREE.MeshStandardMaterial({color:0x393638,roughness:.92});
 const matLight=new THREE.MeshBasicMaterial({color:0xfffdf5,toneMapped:false});
 const matLampHousing=new THREE.MeshStandardMaterial({color:0xb6b9b8,roughness:.42,metalness:.28,envMapIntensity:.45});
 const hallDecor=new THREE.Group();hallDecor.name='SH Žáčkova – rekonstrukce pro zápas';hallDecor.position.z=-13.8;scene.add(hallDecor);
 const boxGeo=new THREE.BoxGeometry(1,1,1),hallBatches=new Map(),audienceSeats=[];
 function hallBox(w,h,d,x,y,z,material){hallInstances([[w,h,d,x,y,z]],material);}
 function hallInstances(items,material){if(!items.length)return;if(!hallBatches.has(material))hallBatches.set(material,[]);hallBatches.get(material).push(...items)}
 function flushHall(){const o=new THREE.Object3D();for(const [material,items] of hallBatches){const m=new THREE.InstancedMesh(boxGeo,material,items.length);items.forEach((v,i)=>{o.scale.set(v[0],v[1],v[2]);o.position.set(v[3],v[4],v[5]);o.rotation.set(0,v[6]??0,0);o.updateMatrix();m.setMatrixAt(i,o.matrix)});hallDecor.add(m)}hallBatches.clear()}
 // SH TJ Cement Hranice, Žáčkova – vlastní 3D geometrie a materiály podle dodaných fotografií.
 hallBox(23.2,2.77,.22,0,1.385,-9.62,matWood);
 hallBox(23.2,.10,.20,0,.05,-9.48,matRubber);
 hallBox(23.2,.18,.27,0,2.77,-9.48,matBeam);
 hallBox(26.5,4.90,.25,0,5.25,-13.02,matBack);
 hallBox(23.2,.23,3.58,0,2.79,-11.25,matBase);
 hallBox(23.2,.29,.26,0,2.92,-9.44,matPurple);
 const posts=[],rails=[],wires=[],woodColumns=[],benches=[],benchBacks=[],riser=[],roofBeams=[],roofLamps=[],upperColumns=[],sideDecks=[],sideFascias=[],lowerBraces=[],upperBraces=[],ventFrames=[],ventSlats=[],benchSupports=[];
 const mainStandSections=[[-10.15,1.7],[-4.70,7.8],[4.70,7.8]];
 const lowerBenchRows=[],lowerBenchPlatforms=[],lowerBenchSteps=[],teamBenchRows=[];
 const matLowerSteps=new THREE.MeshStandardMaterial({color:0x9b9da0,roughness:.89,envMapIntensity:.12});
 // Jeden model pro všechny tři druhy lavic, včetně čelní hrany sedáku,
 // dvojice širokých opěrných prken a vínového trubkového rámu.
 function addHallBench(x,seatY,z,w,yaw,depth=.36,baseY=seatY-.40,kind='audience',footDrop=.435){
   if(kind==='audience')audienceSeats.push({x,y:seatY+.037,z,w,yaw,drop:footDrop,tight:seatY>2.9,near:seatY<1});
   const c=Math.cos(yaw),s=Math.sin(yaw),back=-depth*.53;
   const box=(list,l,h,d,u,v,t)=>list.push([l,h,d,x+u*c+t*s,seatY+v,z-u*s+t*c,yaw]);
   const plank=(depth-.016)/3;
   for(let i=0;i<3;i++)box(benches,w,.071,plank,0,0,(-1+i)*(plank+.008));
   box(benchSupports,w,.045,.045,0,-.061,depth*.47);
   box(benchSupports,w,.045,.045,0,-.061,back);
   for(const v of [.15,.275])box(benchBacks,w,.105,.047,0,v,back);
   box(benchSupports,w,.038,.044,0,.345,back-.014);
   box(benchSupports,w,.039,.043,0,.085,back-.014);
   const count=Math.max(2,Math.ceil(w/1.35)+1);
   for(let i=0;i<count;i++){
     const u=(w-.10)*(i/(count-1)-.5),leg=seatY-baseY-.055;
     for(const t of [depth*.38,back])box(benchSupports,.043,leg,.048,u,-.055-leg*.5,t);
     box(benchSupports,.045,.041,depth+.025,u,-.071,0);
     box(benchSupports,.042,.41,.045,u,.145,back-.015);
   }
 }
 for(let i=0;i<=22;i++)posts.push([.045,.90,.045,-11+i,3.40,-9.44]);
 for(const y of [2.99,3.84])rails.push([22.3,.055,.055,0,y,-9.44]);
 for(const y of [3.19,3.39,3.60])wires.push([22.3,.015,.015,0,y,-9.44]);
 for(let i=0;i<=9;i++)woodColumns.push([.115,2.72,.14,-11+i*2.445,1.39,-9.48]);
 for(const side of [-1,1]){
   const x=side*9.55;hallBox(1.03,2.19,.06,x,1.095,-9.46,matDoor);
   hallBox(.052,.15,.06,x-side*.36,1.10,-9.41,matGalvanized);
 }
 // Sedm strmějších řad s centrální nástupní uličkou mezi sektory.
 for(let row=0;row<7;row++){
   const y=2.94+row*.355,z=-9.89-row*.45;
   for(const [x,w] of mainStandSections){
     riser.push([w,.34,.46,x,y+.10,z]);
     addHallBench(x,y+.40,z,w,0,.33,y+.27,'audience',row===0?.435:.475);
   }
 }
 function beamItem(list,a,b,width,depth=width){list.push({a,b,width,depth});}
 function hallBeams(items,mat){
   if(!items.length)return;
   const inst=new THREE.InstancedMesh(boxGeo,mat,items.length),o=new THREE.Object3D(),a=new THREE.Vector3(),b=new THREE.Vector3(),axis=new THREE.Vector3(),up=new THREE.Vector3(0,1,0);
   items.forEach((v,i)=>{a.fromArray(v.a);b.fromArray(v.b);axis.subVectors(b,a);o.position.copy(a).lerp(b,.5);o.scale.set(v.width,axis.length(),v.depth);o.quaternion.setFromUnitVectors(up,axis.normalize());o.updateMatrix();inst.setMatrixAt(i,o.matrix);});
   inst.receiveShadow=true;hallDecor.add(inst);
 }
 // Horní tribuna – betonové schodiště mezi dvěma hlavními sektory,
 // dva skutečné stupně na jednu řadu, bez zásahu pod ochoz nebo do hřiště.
 const standSteps=[],standNoses=[],standHandrails=[],standHandrailPosts=[];
 const stairWidth=1.48,stairStartZ=-9.665,stairRun=.225,stairBase=2.905,stairRise=(5.34-stairBase)/14;
 const matStairStep=new THREE.MeshStandardMaterial({color:0x9e9790,roughness:.88,envMapIntensity:.22});
 const matStairNose=new THREE.MeshStandardMaterial({color:0x5c5753,roughness:.84});
 for(let i=0;i<14;i++){
   const top=stairBase+(i+1)*stairRise,z=stairStartZ-i*stairRun-stairRun*.5;
   standSteps.push([stairWidth,top-stairBase,stairRun+.002,0,(top+stairBase)*.5,z]);
   // Tenká protiskluzová hrana na každém nášlapu.
   standNoses.push([stairWidth-.05,.012,.043,0,top+.006,z+stairRun*.5-.035]);
 }
 for(const x of [-.67,.67]){
   for(const i of [0,3,6,9,13]){
     const y=stairBase+(i+1)*stairRise,z=stairStartZ-i*stairRun-stairRun*.5;
     standHandrailPosts.push([.045,.84,.045,x,y+.42,z]);
   }
   for(let j=0;j<2;j++){
     const h=j===0?.84:.40;
     beamItem(standHandrails,[x,stairBase+stairRise+h,stairStartZ-stairRun*.5],[x,5.34+h,stairStartZ-13.5*stairRun],j===0?.055:.028,j===0?.055:.028);
   }
 }
 hallInstances(standSteps,matStairStep);hallInstances(standNoses,matStairNose);
 hallInstances(standHandrailPosts,matPurple);hallBeams(standHandrails,matPurple);
 // Čelo pod hlavní tribunou: tmavá okna, vyšší ochraná síť a modré nosníky.
 for(const [x,w] of [[-2.85,2.30],[.0,.73],[.94,.72]]){
   hallBox(w,.83,.045,x,1.40,-9.485,matDarkWindow);
   for(const y of [.96,1.84])hallBox(w+.12,.045,.055,x,y,-9.45,matBeam);
   for(const dx of [-w*.5,0,w*.5])hallBox(.04,.84,.05,x+dx,1.40,-9.45,matBeam);
 }
 for(const x of [-10.5,-4.7,4.7,10.5])hallBox(.20,4.45,.24,x,5.08,-12.76,matNavySteel);
 for(let y=5.28;y<7.3;y+=.85)hallBox(25.9,.033,.03,0,y,-12.86,matPanelJoint);
 for(let x=-12;x<=12;x+=1.75)hallBox(.028,4.66,.025,x,5.06,-12.86,matPanelJoint);
 // Dřevěné boční stěny, odsazený ochoz, fialové zábradlí, ocelové vzpěry.
 for(const side of [-1,1]){
   const x=side*11.6,outer=side*13.15,inner=side*11.38;
   const sideWood=matWood.clone();sideWood.map=wood.clone();sideWood.map.repeat.set(21,1);sideWood.map.needsUpdate=true;sideWood.color.set(0xefdbc3);
   hallBox(.22,2.77,46.2,x,1.385,13.43,side===-1?matOchre:sideWood);hallBox(.23,.095,46.2,inner,.05,13.43,matRubber);
   hallBox(.25,4.88,49.5,outer,5.22,11.72,matWall);
   sideDecks.push([1.86,.22,46.2,side*12.23,2.78,13.43]);sideFascias.push([.25,.34,46.2,inner,2.92,13.43]);
   if(side===1)hallBox(.51,1.28,46.2,side*11.74,5.82,13.43,matWall);
   // Naproti reklamnímu ochozu jsou červené okenní závěsy a horní lavice.
   if(side===-1){
     for(let z=-7.65;z<33;z+=5.2){
       hallBox(.08,3.55,4.95,side*13.0,5.20,z+2.6,matGlass);
       const curtain=new THREE.Mesh(curtainGeo,matCurtain);curtain.rotation.y=Math.PI/2;curtain.position.set(side*12.89,5.20,z+2.6);curtain.receiveShadow=true;hallDecor.add(curtain);
       hallBox(.11,3.65,.10,side*12.82,5.16,z+.13,matWindowPillar);
       hallBox(.12,.06,4.65,side*12.82,6.78,z+2.6,matGalvanized);
       for(let row=0;row<2;row++){
         if(row===1)hallBox(.52,.24,4.60,side*12.37,3.01,z+2.6,matBase);
          addHallBench(side*(11.84+row*.53),3.29+row*.24,z+2.6,4.55,Math.PI/2,.33,2.89+row*.24,'audience',row===0?.437:.47);
       }
     }
   }
   // Dvě řady spodních lavic jako ve skutečné hale: první na podlaze,
   // druhá na nízkém vínovém ochozu. Obě směřují do hřiště.
   for(let z=-7.6;z<33;z+=5.2){
     const center=z+2.6;
     if(side===1&&Math.abs(center-15.8)<.2)continue; // místo stolku časoměřičů
     const yaw=-side*Math.PI/2;
     if(side===1){
       // Střídačky družstev u časoměřičů mají jen jedinou řadu.
       addHallBench(11.12,.40,center,4.58,yaw,.43,0,'team');
       if(Math.abs(center-15.8)<10.5)teamBenchRows.push({x:11.12,y:.437,z:center,w:4.58,yaw,drop:.437,near:true,team:center<15.8?'blue':'red'});
       continue;
     }
     lowerBenchPlatforms.push([.65,.32,4.42,side*11.145,.16,center]);
     for(const [distance,seatY,baseY] of [[10.49,.40,0],[11.15,.72,.32]]){
       const x=side*distance;
       addHallBench(x,seatY,center,4.40,yaw,.40,baseY);
       lowerBenchRows.push({x,y:seatY+.0375,z:center,yaw,drop:seatY+.0375-baseY});
     }
     // Dva šedé stupně v každé uličce, přední hrana mimo postranní čáru.
     if(z+5.2<33){
       const aisle=center+2.6;
       lowerBenchSteps.push([.94,.16,.70,side*11.00,.08,aisle],[.56,.16,.70,side*11.19,.24,aisle]);
     }
   }
   for(let z=-9.2;z<=36.2;z+=1.34)posts.push([.048,.91,.048,inner,3.40,z]);
   for(const y of [2.99,3.84])rails.push([.055,.055,45.7,inner,y,13.43]);
   for(const y of [3.19,3.39,3.60])wires.push([.015,.015,45.7,inner,y,13.43]);
   for(let z=-7.65;z<36;z+=5.2){
     upperColumns.push([.23,4.42,.24,side*12.64,5.03,z]);
     if(side===-1)upperColumns.push([.20,2.72,.19,inner,1.39,z]);
     else woodColumns.push([.135,2.72,.14,inner,1.39,z]);
     if(z+4.2<36){
       if(side===1){
         beamItem(upperBraces,[side*12.62,3.05,z+.36],[side*12.62,5.32,z+2.55],.10,.10);
         beamItem(upperBraces,[side*12.62,5.32,z+2.55],[side*12.62,3.05,z+4.72],.10,.10);
       }
       if(Math.round((z+7.65)/5.2)%2===0){
         beamItem(lowerBraces,[side*11.42,.11,z+.45],[side*11.42,2.7,z+2.58],.145,.145);
         beamItem(lowerBraces,[side*11.42,2.7,z+2.58],[side*11.42,.11,z+4.68],.145,.145);
       }
     }
   }
   for(const z of [-3.9,8.2,20.4,29.0]){
     ventFrames.push([.055,.34,1.04,side*11.46,2.31,z]);
     for(let r=0;r<5;r++)ventSlats.push([.065,.027,.93,side*11.42,2.20+r*.055,z]);
   }
   // Boční výstupové schodiště dříve zasahovalo do kamery za střelcem.
   // V herní hale je vynechané včetně madel a sloupků.
 }
 // Stolek zapisovatelů a časoměřičů na reklamní straně u středu hřiště.
 const deskMat=new THREE.MeshStandardMaterial({color:0xc69b61,roughness:.72,envMapIntensity:.22});
 // Leave room between the desk and wall for seated timekeepers, entirely off court.
 hallBox(.77,.085,2.7,10.78,.82,15.8,deskMat);
 hallBox(.08,.72,2.59,10.43,.40,15.8,deskMat);
 for(const z of [14.55,17.05])hallBox(.69,.72,.07,10.78,.40,z,deskMat);
 for(const z of [15.25,16.35]){
  hallBox(.34,.055,.36,11.27,.425,z,matSeatFrame);
  hallBox(.045,.40,.34,11.44,.64,z,matSeatFrame);
  for(const dz of [-.13,.13])for(const x of [11.14,11.39])hallBox(.035,.40,.035,x,.20,z+dz,matMetal);
 }
 // Timekeeping console, monitor, score sheets and two bottles on the tabletop.
 hallBox(.32,.055,.51,10.75,.885,15.8,matMetal);hallBox(.19,.035,.28,10.73,.931,15.8,matDarkWindow);
 hallBox(.035,.27,.39,10.65,1.02,15.25,matDarkWindow);hallBox(.014,.22,.34,10.674,1.02,15.25,matGlass);
 hallBox(.27,.012,.34,10.79,.873,16.35,matWall);hallBox(.038,.014,.20,10.81,.89,16.52,matNavySteel);
 // Vlastní textové materiály; fotografie sloužily jako předloha, ne pozadí.
 const hallSignCache=new Map();
 function hallSign(text,bg,fg){
   const id=JSON.stringify([text,bg,fg]);if(hallSignCache.has(id))return hallSignCache.get(id);
   const c=document.createElement('canvas');c.width=768;c.height=288;const g=c.getContext('2d');
   g.fillStyle=bg;g.fillRect(0,0,c.width,c.height);g.fillStyle=fg;g.textAlign='center';g.textBaseline='middle';
   const words=Array.isArray(text)?text:[text];words.forEach((w,i)=>{g.font='800 '+(words.length>1?57:78)+'px Arial,sans-serif';g.fillText(w,c.width/2,c.height/2+(i-(words.length-1)/2)*82,c.width-40);});
   const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
   const mat=new THREE.MeshStandardMaterial({map:t,roughness:.83,metalness:0,side:THREE.DoubleSide});hallSignCache.set(id,mat);return mat;
 }
 function signAt(w,h,x,y,z,rotation,material){
   const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),material);m.position.set(x,y,z);m.rotation.y=rotation;hallDecor.add(m);return m;
 }
 // Reklamní strana s klubovým nápisem a zavěšenými dresy, podle fotografie.
 const sideSigns=[[-5.3,'Alpacem','#e6eff5','#224c7e',2.4],[-1.9,'PANDÝSEK','#f5ede6','#623b42',2.5],[3.8,'IDEÁLNÍ MÍSTO','#191c21','#f0c84b',2.65],[11.3,'MIJOKA','#28704e','#f3f5e9',2.85],[18.1,'Cement Hranice','#f3f4f2','#1b4776',2.8],[26.7,'Nixski','#eef0ee','#373c3c',2.4]];
 for(const [z,name,bg,fg,w] of sideSigns)signAt(w,.64,11.475,5.76,z,-Math.PI/2,hallSign(name,bg,fg));
 for(const z of [-3,8.6,20.2,31.0])signAt(10.9,.78,11.205,3.36,z,-Math.PI/2,hallSign('SPOJUJE NÁS CEMENT','#e4e0d9','#3a3b3a'));
 signAt(3.35,.8,11.475,1.82,13.8,-Math.PI/2,hallSign('TJ Cement Hranice','#ecebea','#244475'));
 signAt(3.62,.92,11.47,1.95,9.3,-Math.PI/2,hallSign(['TJ Cement Hranice','GRATULUJEME!'],'#e2dac7','#2d435f'));
 signAt(3.62,.92,11.47,1.95,20.5,-Math.PI/2,hallSign(['TJ Cement Hranice','2015 – 2016'],'#e2dac7','#2d435f'));
 function jerseyMaterial(number,red=false){
   const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');
   g.beginPath();g.moveTo(77,30);g.lineTo(106,18);g.quadraticCurveTo(128,49,150,18);g.lineTo(179,30);g.lineTo(234,74);g.lineTo(207,122);g.lineTo(180,105);g.lineTo(180,231);g.lineTo(76,231);g.lineTo(76,105);g.lineTo(49,122);g.lineTo(22,74);g.closePath();g.fillStyle=red?'#b65764':'#277bad';g.fill();
   g.textAlign='center';g.fillStyle='#f0eee3';g.font='700 18px Arial';g.fillText('Cement Hranice',128,78,100);g.font='900 83px Arial';g.fillText(number,128,164);
   const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;
   return new THREE.MeshStandardMaterial({map:t,transparent:true,alphaTest:.25,roughness:.92,side:THREE.DoubleSide});
 }
 for(const [i,n] of [8,3,10,1,7].entries())signAt(1.48,1.48,12.99,6.65,6+i*3.4,-Math.PI/2,jerseyMaterial(n,n===1));
 signAt(2.5,.66,-3.15,.64,-9.42,0,hallSign('Olomoucký kraj','#edede5','#244475'));
 signAt(3.4,.36,5.6,5.55,-12.73,0,hallSign('FAN CLUB CEMENT HRANICE','#c5c6bc','#263742'));
 // Druhé čelo: skutečná velká bílomodrá plachta a tabule nad ní.
 hallBox(26.5,7.35,.25,0,3.675,36.55,matWall);
 hallBox(23.2,2.85,.18,0,1.425,36.37,matBlueWall);
 hallBox(23.2,.19,.19,0,.095,36.26,new THREE.MeshStandardMaterial({color:0x9b3736,roughness:.8}));
 hallInstances(posts,matPurple);hallInstances(rails,matPurple);hallInstances(wires,matGalleryWire);hallInstances(woodColumns,matBeam);
 hallInstances(riser,matBase);hallInstances(lowerBenchPlatforms,matPurple);hallInstances(lowerBenchSteps,matLowerSteps);hallInstances(benches,matBench);hallInstances(benchBacks,matBench);hallInstances(benchSupports,matSeatFrame);
 hallInstances(upperColumns,matNavySteel);hallInstances(sideDecks,matBase);hallInstances(sideFascias,matPurple);hallInstances(ventFrames,matColumn);hallInstances(ventSlats,matMetal);
 hallBeams(lowerBraces,matBeam);hallBeams(upperBraces,matGalvanized);
 signAt(.58,.22,-7.1,2.45,-9.41,0,hallSign('EXIT','#276e4f','#fff'));
 signAt(.58,.22,7.1,2.45,-9.41,0,hallSign('EXIT','#276e4f','#fff'));
 const centerCanvas=document.createElement('canvas');centerCanvas.width=centerCanvas.height=1024;
 const centerPaint=centerCanvas.getContext('2d');
 const centerTex=new THREE.CanvasTexture(centerCanvas);centerTex.colorSpace=THREE.SRGBColorSpace;centerTex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
 // The club crest is the only centre-court artwork; reuse the same original emblem as the banner.
 paintCenterCrest=(crest)=>{
  centerPaint.clearRect(0,0,1024,1024);
  if(crest?.naturalWidth&&crest?.naturalHeight){
   const ratio=Math.min(864/crest.naturalWidth,864/crest.naturalHeight),w=crest.naturalWidth*ratio,h=crest.naturalHeight*ratio;
   centerPaint.drawImage(crest,(1024-w)/2,(1024-h)/2,w,h);
  }else{
   // A clearly readable temporary club emblem if the logo is not available offline.
   centerPaint.beginPath();centerPaint.arc(512,512,370,0,Math.PI*2);centerPaint.fillStyle='#f0eee7';centerPaint.fill();centerPaint.lineWidth=28;centerPaint.strokeStyle='#205896';centerPaint.stroke();
   centerPaint.textAlign='center';centerPaint.fillStyle='#205896';centerPaint.font='bold 118px Arial';centerPaint.fillText('TJ',512,390);centerPaint.font='bold 91px Arial';centerPaint.fillText('CEMENT',512,535);centerPaint.font='bold 87px Arial';centerPaint.fillText('HRANICE',512,650);
  }
  centerTex.needsUpdate=true;
 };
 paintCenterCrest(null);
 const centerDecal=new THREE.Mesh(new THREE.PlaneGeometry(6.7,6.7),new THREE.MeshStandardMaterial({map:centerTex,transparent:false,alphaTest:.12,roughness:.68,depthWrite:true}));
 centerDecal.rotation.x=-Math.PI/2;centerDecal.position.set(0,.022,13.8);centerDecal.receiveShadow=true;hallDecor.add(centerDecal);


 // Side light fixtures only: the elevated match camera must never be blocked by a roof.
 for(const side of [-1,1])for(let z=-7.65;z<34;z+=5.2){
  hallBox(.48,.16,2.1,side*11.05,6.65,z+2.6,matLampHousing);
  hallBox(.33,.035,1.88,side*11.05,6.55,z+2.6,matLight);
 }
 // Authoritative scoreboard in the hall, matching the real end wall. Live HUD is unchanged.
 hallBox(4.0,1.13,.14,0,5.27,36.21,matNavySteel);
 const clockCanvas=document.createElement('canvas');clockCanvas.width=512;clockCanvas.height=128;
 const clockPaint=clockCanvas.getContext('2d'),clockTex=new THREE.CanvasTexture(clockCanvas);clockTex.colorSpace=THREE.SRGBColorSpace;
 const hallScoreMat=new THREE.MeshBasicMaterial({map:clockTex});
 signAt(3.82,.99,0,5.27,36.126,Math.PI,hallScoreMat);
 let scoreCache='';updateHallScore=()=>{const sec=Math.floor(M.clock),time=String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0'),key=M.score.join(':')+time;if(key===scoreCache)return;scoreCache=key;clockPaint.fillStyle='#10171c';clockPaint.fillRect(0,0,512,128);clockPaint.textAlign='center';clockPaint.fillStyle='#ced7da';clockPaint.font='bold 21px Arial';clockPaint.fillText('CEMENT',85,27);clockPaint.fillText('HOSTÉ',427,27);clockPaint.font='bold 55px monospace';clockPaint.fillStyle='#ffb157';clockPaint.fillText(M.score[0],85,92);clockPaint.fillText(M.score[1],427,92);clockPaint.fillStyle='#f9dd74';clockPaint.font='bold 43px monospace';clockPaint.fillText(time,256,89);clockTex.needsUpdate=true};
 // Instanced spectator and bench models with varied silhouettes, clothes and seated poses.
 let fanSeed=9203;const randomFan=()=>((fanSeed=(Math.imul(fanSeed,1664525)+1013904223)>>>0)/4294967296);
 const pick=a=>a[Math.floor(randomFan()*a.length)],fanSkin=[0xd7a37d,0xc79068,0xe4bf9e,0x986c51,0xb38362,0xe5ae8a],
 fanHair=[0x302820,0x4e3a2a,0x241e1b,0x9a7848,0x624834,0x96928a,0x3c2b23],
 fanShirts=[0x244d7c,0x215ea1,0xe5e4dc,0x344055,0x57534c,0x923942,0xb79979,0x3e615b,0x6a7283,0x314155,0x8b7b63],
 fanPants=[0x262e3b,0x465776,0x343b47,0x64625d,0x22272b,0x374b69];
 const lathe=(points,n)=>new THREE.LatheGeometry(points.map(([x,y])=>new THREE.Vector2(x,y)),n);
 const fanShapes={round:new THREE.SphereGeometry(1,10,5),limb:new THREE.CylinderGeometry(.88,1,1,8,1),
 torso:lathe([[.73,-1],[.80,-.75],[.79,-.28],[.92,.31],[1,.70],[.85,.89],[.49,1],[0,1]],8),
 head:lathe([[0,-1],[.49,-.93],[.76,-.70],[.94,-.30],[1,.14],[.92,.56],[.62,.86],[0,1]],8),
 hair:new THREE.SphereGeometry(1,8,4,0,Math.PI*2,0,Math.PI*.61),box:new THREE.BoxGeometry(1,1,1)};
 const fanBatches=new Map(),fanMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.82,metalness:0});
 const fanObj=new THREE.Object3D(),fanUp=new THREE.Vector3(0,1,0),fanA=new THREE.Vector3(),fanB=new THREE.Vector3(),fanAxis=new THREE.Vector3();
 function fanPosition(f,x,y,z,out){const a=Math.cos(f.yaw),b=Math.sin(f.yaw),k=f.scale||1;return out.set(f.x+(x*a+z*b)*k,f.y+y*k,f.z+(-x*b+z*a)*k)}
 function fanStamp(kind,color){fanObj.updateMatrix();if(!fanBatches.has(kind))fanBatches.set(kind,[]);fanBatches.get(kind).push({matrix:fanObj.matrix.clone(),color})}
 function fanPart(f,kind,x,y,z,sx,sy,sz,color,pitch=0,roll=0,turn=0){
  const k=f.scale||1;fanPosition(f,x,y,z,fanObj.position);fanObj.rotation.set(pitch,f.yaw+turn,roll,'YXZ');fanObj.scale.set(sx*k,sy*k,sz*k);fanStamp(kind,color);
 }
 function fanLimb(f,a,b,width,color,depth=width){
  fanPosition(f,...a,fanA);fanPosition(f,...b,fanB);fanAxis.subVectors(fanB,fanA);const len=fanAxis.length(),k=f.scale||1;
  if(len<.001)return;fanObj.position.copy(fanA).lerp(fanB,.5);fanObj.quaternion.setFromUnitVectors(fanUp,fanAxis.divideScalar(len));fanObj.scale.set(width*k,len+.035*k,depth*k);fanStamp('limb',color);
 }
 function fanAt(row,offset,extra={}){
  const a=Math.cos(row.yaw),b=Math.sin(row.yaw);
  return {...row,x:row.x+offset*a,z:row.z-offset*b,shirt:pick(fanShirts),skin:pick(fanSkin),hair:pick(fanHair),pants:pick(fanPants),shoe:pick([0x343740,0xdddcd4,0x7d7771,0x243442]),scale:.89+randomFan()*.18,width:.91+randomFan()*.18,lean:(randomFan()-.35)*.12,turn:(randomFan()-.5)*.23,pose:Math.floor(randomFan()*4),...extra};
 }
 // Models have recognizable human proportions, arms, shoes and natural postures.
 // Detail is concentrated in the nearby rows and střídačky; no per-frame crowd updates.
 function seatedFan(f){
  const close=f.near||!!f.team||f.staff||f.coach,athlete=!!f.team&&!f.coach,track=!!f.coach||f.staff,standing=!!f.standing;
  const w=f.width,lean=f.lean,shirt=f.shirt,skin=f.skin,base=standing?.89:.085;
  const headY=base+.675,shoulderY=base+.44,neckY=base+.525,hipZ=-.025,shoulderZ=hipZ+lean,headZ=shoulderZ+.021;
  const legColor=athlete?0x252c39:f.pants,armColor=track?shirt:skin;
  fanPart(f,'torso',0,base+.24,hipZ+lean*.55,.195*w,.255,.128,shirt,lean*1.1);
  fanPart(f,'round',0,base-.016,hipZ,.149*w,.099,.115,legColor);
  fanPart(f,'limb',0,neckY,shoulderZ,.056,.075,.057,skin);
  fanPart(f,'head',0,headY,headZ,.101,.132,.096,skin,0,0,f.turn);
  fanPart(f,'hair',0,headY+.016,headZ-.010,.106,.133+(f.pose===2?.016:0),.103,f.hair,0,0,f.turn);
  if(close){
   for(const q of [-1,1]){
    fanPart(f,'round',q*.099,headY-.006,headZ-.006,.020,.035,.018,skin);
    fanPart(f,'round',q*.037,headY+.026,headZ+.091,.010,.009,.006,0x3d3632,0,0,f.turn);
   }
   fanPart(f,'round',0,headY-.004,headZ+.098,.023,.028,.024,skin);
   fanPart(f,'round',0,headY-.053,headZ+.089,.029,.005,.006,0x946959);
  }
  for(const q of [-1,1]){
   const hip=[q*.098*w,base,hipZ],kneez=standing?.015:f.tight?.22:f.x<-10&&f.x>-10.7?.24:.29,
   knee=[q*(standing?.112:.126)*w,standing?.465:base-.039,kneez+q*.017*f.pose],
   floor=standing?0:-(f.drop||.435)/(f.scale||1),ankle=[q*.121*w,floor+.085,kneez+.016],toe=[ankle[0],floor+.038,ankle[2]+.057];
   if(athlete){
    const hem=hip.map((v,i)=>v+(knee[i]-v)*.66);fanLimb(f,hip,hem,.094,legColor,.10);fanLimb(f,hem,knee,.075,skin);fanLimb(f,knee,ankle,.062,skin);
    const sock=ankle.map((v,i)=>v+(knee[i]-v)*.35);fanLimb(f,sock,ankle,.065,0xe7ebeb);
   }else{fanLimb(f,hip,knee,.090,legColor,.087);fanLimb(f,knee,ankle,.073,legColor,.070)}
   if(close)fanPart(f,'round',...knee,.071,.071,.075,athlete?skin:legColor);
   fanPart(f,'round',...toe,.079,.047,.125,athlete?0xe2e5e7:f.shoe);
   if(close)fanPart(f,'box',toe[0],floor+.012,toe[2]+.008,.147,.020,.195,0x30343a);
   const shoulder=[q*.179*w,shoulderY,shoulderZ],elbow=[q*.214*w,base+.215,shoulderZ+.057];
   let hand=[q*.126*w,base+.053,kneez-.018];
   if(f.pose===1&&!standing){hand=[q*.063,base+.37,shoulderZ+.23];elbow[1]+=.055;elbow[2]+=.08}
   if(f.pose===2||f.coach){hand=[-q*.065,base+.31,shoulderZ+.16];elbow[1]+=.055;elbow[2]+=.045}
   if(standing&&!f.coach){hand=[q*.225,base-.10,shoulderZ+.03];elbow[1]=base+.15}
   if(f.staff){hand=[q*.12,base+.38,shoulderZ+.34];elbow[1]=base+.29;elbow[2]+=.10}
   const sleeve=shoulder.map((v,i)=>v+(elbow[i]-v)*.47);
   fanLimb(f,shoulder,track?elbow:sleeve,.086,shirt);if(!track)fanLimb(f,sleeve,elbow,.060,skin);
   fanLimb(f,elbow,hand,.049,armColor);fanPart(f,'round',...hand,.047,.055,.036,skin);
   if(athlete&&close){const a=shoulder.map((v,i)=>v+(elbow[i]-v)*.35);fanLimb(f,a,sleeve,.089,0xe9ebeb)}
  }
  if(athlete){
   fanPart(f,'box',0,base+.42,shoulderZ+.113,.29*w,.040,.026,0xf0f0ee);
   fanPart(f,'box',-.087,base+.35,shoulderZ+.132,.049,.044,.014,0xe9ecec);
  }else if(!track&&f.scarf){
   fanPart(f,'box',0,neckY-.045,shoulderZ+.117,.235,.055,.037,0x245d9c);
   for(const q of [-1,1]){fanPart(f,'box',q*.064,base+.325,shoulderZ+.145,.064,.23,.025,0x2464ac,0,q*.08);fanPart(f,'box',q*.064,base+.275,shoulderZ+.163,.069,.065,.016,0xeceee9)}
  }
 }
 const fans=[];
 for(const row of audienceSeats){
  const n=Math.floor(row.w/(row.near?.65:.68));
  for(let i=0;i<n;i++){
   const filled=row.near?(mobile?.72:.83):(mobile?.57:.73);
   if(randomFan()>filled)continue;
   const pos=(i+.5-n/2)*row.w/n+(randomFan()-.5)*.07;fans.push(fanAt(row,pos,{scarf:randomFan()<.29}));
  }
 }
 // Separate team areas: substitute players in blue and red, coaches and equipment.
 // Purely decorative; the game roster and sanctions are not modified.
 const teamSlots={blue:0,red:0};
 for(const row of teamBenchRows){
  const blue=row.team==='blue',color=blue?0x1767b8:0xc52c41,slot=teamSlots[row.team]++;
  for(const [i,offset] of [-1.40,-.68,.04,.76].entries())fans.push(fanAt(row,offset,{team:row.team,shirt:color,pants:0x26303d,scale:.98+randomFan()*.05,pose:i%3,lean:.05}));
  const bag=fanAt(row,1.70,{y:0,scale:1,lean:0});
  fanPart(bag,'round',0,.17,.13,.30,.15,.19,0x28313a);fanPart(bag,'box',0,.18,.27,.38,.15,.08,color);fanPart(bag,'box',0,.30,.12,.17,.025,.060,0x171e25);
  const towel=fanAt(row,1.56,{scale:1});fanPart(towel,'box',0,.028,-.025,.34,.055,.24,blue?0xe9efed:0xc43e47);
  for(let i=0;i<3;i++){const bottle=fanAt(row,1.28+i*.19,{y:0,scale:1});fanPart(bottle,'limb',0,.12,.38,.032,.22,.032,i===1?0xe3e6e5:0x3e88b1);fanPart(bottle,'limb',0,.238,.38,.024,.035,.024,0x293d53)}
  if(blue?slot===1:slot===0){
   const offset=blue?2.01:-2.01;fans.push(fanAt(row,offset,{x:10.80,y:0,scale:1,shirt:blue?0x27435d:0x54323b,pants:0x232b34,coach:true,standing:true,pose:2,turn:.05}));
  }
 }
 for(const z of [15.25,16.35]){
  fans.push(fanAt({x:11.27,y:.452,z,w:.4,yaw:-Math.PI/2,drop:.452,near:true},0,{staff:true,shirt:z<16?0x32465d:0x5d6570,pants:0x292f39,scale:.94,pose:0,lean:.085}));
  const bottle={x:10.90,y:.865,z:z-.26,yaw:0,scale:1};fanPart(bottle,'limb',0,.09,0,.028,.166,.028,0x74a7c8);fanPart(bottle,'limb',0,.181,0,.022,.025,.022,0xdedbd4);
 }
 for(const f of fans)seatedFan(f);
 for(const [kind,items] of fanBatches){
  const mesh=new THREE.InstancedMesh(fanShapes[kind],fanMat,items.length);mesh.name='Publikum a lavičky – '+kind;
  for(let i=0;i<items.length;i++){mesh.setMatrixAt(i,items[i].matrix);mesh.setColorAt(i,new THREE.Color(items[i].color))}
  mesh.computeBoundingSphere();hallDecor.add(mesh);
 }
 flushHall();

}
 // The original training artwork, including the two slogans and cement bag,
 // is reused as one canvas texture for both ends of the match arena.
 const cBanner=document.createElement('canvas');cBanner.width=3072;cBanner.height=640;
 const cb=cBanner.getContext('2d');
 const bTex=new THREE.CanvasTexture(cBanner);bTex.colorSpace=THREE.SRGBColorSpace;bTex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
 // Tištěná klubová plachta: matná tkanina, jemné švy a nepravidelné
 // měkké záhyby. Grafika i rozložení původní velké reklamy zůstávají.
 function paintCementBanner(crest){
   const W=cBanner.width,H=cBanner.height;
   const fabric=cb.createLinearGradient(0,0,0,H);
   fabric.addColorStop(0,'#e7e2d9');fabric.addColorStop(.075,'#f3efe7');
   fabric.addColorStop(.47,'#f7f4ed');fabric.addColorStop(.94,'#eee9df');
   fabric.addColorStop(1,'#e3ddd2');cb.fillStyle=fabric;cb.fillRect(0,0,W,H);
   // Nízkokontrastní struktura tkaniny – nikoli hustý kovový rastr.
   cb.fillStyle='rgba(78,66,54,.027)';for(let x=2;x<W;x+=9)cb.fillRect(x,0,1,H);
   cb.fillStyle='rgba(255,255,255,.085)';for(let y=2;y<H;y+=7)cb.fillRect(0,y,W,1);
   cb.textAlign='center';cb.textBaseline='middle';cb.fillStyle='#282a2d';cb.font='900 87px Arial,sans-serif';
   cb.fillText('SPOJUJE NÁS CEMENT',735,86,1250);
   cb.fillText('KDO VYHRAJE, CEMENT',2337,86,1250);
   cb.fillStyle='#19477c';cb.font='800 79px Arial,sans-serif';
   cb.fillText('Cement Hranice',735,231,1050);
   cb.fillText('Cement Hranice',2337,231,1050);
   // Spodní modrá reklamní část je součástí jediné zavěšené plachty.
   const band=cb.createLinearGradient(0,330,0,620);band.addColorStop(0,'#274f8c');band.addColorStop(1,'#153e79');
   cb.fillStyle=band;cb.fillRect(0,330,W,290);cb.fillStyle='#9e363b';cb.fillRect(0,620,W,20);
   for(const x of [515,1536,2557]){
     cb.textAlign='left';cb.fillStyle='#f6f2e7';cb.font='800 52px Arial,sans-serif';
     cb.fillText('KVALITA OD',x-300,415,460);cb.fillText('ZÁKLADŮ',x-300,477,460);
     // Naplněný šedý papírový pytel s vyboulenými boky, švy, zeleným potiskem a stínováním.
     cb.save();cb.translate(x+217,475);cb.rotate(.17);
     const bagPath=()=>{
       cb.beginPath();cb.moveTo(-64,-105);
       cb.quadraticCurveTo(-20,-111,48,-107);cb.quadraticCurveTo(62,-108,67,-96);
       cb.bezierCurveTo(77,-73,77,-32,78,0);cb.bezierCurveTo(79,35,77,77,65,99);
       cb.quadraticCurveTo(59,109,38,109);cb.quadraticCurveTo(-13,107,-62,104);
       cb.quadraticCurveTo(-76,101,-78,86);cb.bezierCurveTo(-82,58,-84,26,-82,-8);
       cb.bezierCurveTo(-81,-44,-81,-77,-72,-94);cb.quadraticCurveTo(-70,-101,-64,-105);cb.closePath();
     };
     cb.save();cb.translate(7,6);bagPath();cb.fillStyle='rgba(15,26,38,.36)';cb.fill();cb.restore();
     bagPath();cb.save();cb.clip();
     const paper=cb.createLinearGradient(-84,0,80,0);
     paper.addColorStop(0,'#777a78');paper.addColorStop(.13,'#b4b6b0');paper.addColorStop(.40,'#d1d1cb');
     paper.addColorStop(.68,'#b6b9b3');paper.addColorStop(.85,'#a4a7a1');paper.addColorStop(1,'#737771');
     cb.fillStyle=paper;cb.fillRect(-86,-112,174,225);
     // Zelený svislý pruh je potištěný na prohnutém papíru, ne přilepený obdélník.
     const green=cb.createLinearGradient(10,0,82,0);
     green.addColorStop(0,'#53764b');green.addColorStop(.35,'#477b45');green.addColorStop(.7,'#3e6c3e');green.addColorStop(1,'#284b2e');
     cb.beginPath();cb.moveTo(20,-110);cb.bezierCurveTo(24,-64,15,12,21,55);cb.quadraticCurveTo(24,83,18,112);
     cb.lineTo(82,112);cb.lineTo(82,-110);cb.closePath();cb.fillStyle=green;cb.fill();
     const folds=cb.createLinearGradient(0,-110,0,110);
     folds.addColorStop(0,'rgba(40,43,39,.33)');folds.addColorStop(.08,'rgba(255,255,255,.25)');
     folds.addColorStop(.20,'rgba(30,34,32,0)');folds.addColorStop(.77,'rgba(30,34,32,0)');
     folds.addColorStop(.90,'rgba(38,42,38,.18)');folds.addColorStop(.98,'rgba(245,245,238,.18)');folds.addColorStop(1,'rgba(40,43,39,.26)');
     cb.fillStyle=folds;cb.fillRect(-84,-112,166,224);
     // Slisované rohy, papírové přehyby a zavřený horní i dolní šev.
     cb.lineCap='round';
     for(const side of [-1,1]){
       cb.strokeStyle='rgba(54,58,53,.28)';cb.lineWidth=2;
       cb.beginPath();cb.moveTo(side*63,-104);cb.quadraticCurveTo(side*49,-84,side*61,-67);cb.stroke();
       cb.beginPath();cb.moveTo(side*66,103);cb.quadraticCurveTo(side*51,87,side*55,77);cb.stroke();
       cb.strokeStyle='rgba(247,248,241,.25)';cb.lineWidth=1.3;
       cb.beginPath();cb.moveTo(side*69,-98);cb.quadraticCurveTo(side*60,-87,side*67,-72);cb.stroke();
     }
     for(const y of [-96,94]){cb.strokeStyle='rgba(60,64,59,.34)';cb.lineWidth=1.5;cb.beginPath();cb.moveTo(-71,y);cb.quadraticCurveTo(-5,y+4,70,y);cb.stroke();}
     for(let i=0;i<42;i++){const u=Math.sin(i*12.9898)*43758.5453,v=Math.sin(i*78.233)*12345.6789;const xx=-68+(u-Math.floor(u))*137,yy=-87+(v-Math.floor(v))*174;cb.fillStyle=i%2?'rgba(246,246,238,.13)':'rgba(65,68,63,.12)';cb.fillRect(xx,yy,1.3,1.1);}
     cb.textAlign='center';cb.fillStyle='#454c46';cb.font='900 22px Arial';cb.fillText('CEMENT',-26,-25,93);
     cb.fillStyle='rgba(69,76,70,.55)';for(let j=0;j<3;j++)cb.fillRect(-57,44+j*5,57-j*8,1.5);
     cb.fillStyle='#e5eadc';cb.font='800 17px Arial';cb.save();cb.translate(48,4);cb.rotate(-Math.PI/2);cb.fillText('CEMENT',0,0,130);cb.restore();
     cb.restore();bagPath();cb.strokeStyle='rgba(60,64,59,.65)';cb.lineWidth=1.6;cb.stroke();cb.restore();
   }
   cb.textAlign='center';cb.fillStyle='#19477c';
   if(crest&&crest.naturalWidth&&crest.naturalHeight){
     const scale=Math.min(270/crest.naturalWidth,270/crest.naturalHeight),w=crest.naturalWidth*scale,hh=crest.naturalHeight*scale;
     cb.drawImage(crest,1536-w/2,173-hh/2,w,hh);
   }else{
     cb.font='800 46px Arial,sans-serif';cb.fillText('TJ',1536,111,290);cb.fillText('CEMENT',1536,192,290);cb.fillText('HRANICE',1536,273,290);
   }
   // Široké, neperiodické stíny záhybů i přes samotný potisk.
   const folds=[[-28,148,.095],[196,180,.075],[460,110,.066],[751,208,.087],
     [1098,124,.055],[1393,202,.067],[1748,124,.053],[2031,203,.086],
     [2364,126,.055],[2615,175,.075],[2920,190,.093]];
   for(let i=0;i<folds.length;i++){
     const [x,width,alpha]=folds[i],skew=(i%3-1)*23;
     cb.save();cb.translate(x,0);cb.transform(1,0,skew/H,1,0,0);
     const g=cb.createLinearGradient(0,0,width,0);
     g.addColorStop(0,'rgba(61,56,51,0)');g.addColorStop(.24,'rgba(61,56,51,'+alpha+')');
     g.addColorStop(.48,'rgba(255,255,255,.12)');g.addColorStop(.83,'rgba(255,255,255,.03)');g.addColorStop(1,'rgba(255,255,255,0)');
     cb.fillStyle=g;cb.fillRect(0,0,width,H);cb.restore();
   }
   // Založené a prošité lemy plachty s drobnými upevňovacími oky.
   cb.fillStyle='rgba(86,78,67,.08)';cb.fillRect(0,0,W,10);cb.fillRect(0,H-11,W,11);
   cb.strokeStyle='rgba(119,109,96,.31)';cb.lineWidth=1.5;
   for(const y of [10,14,H-14,H-10]){cb.beginPath();cb.moveTo(0,y);cb.lineTo(W,y);cb.stroke();}
   cb.strokeStyle='rgba(135,121,105,.24)';for(const x of [8,W-8]){cb.beginPath();cb.moveTo(x,0);cb.lineTo(x,H);cb.stroke();}
   for(let x=32;x<W;x+=172){
     for(const y of [9,H-9]){
       cb.beginPath();cb.arc(x,y,3.8,0,Math.PI*2);cb.fillStyle='#d3cfc5';cb.fill();
       cb.strokeStyle='#9a978e';cb.lineWidth=1.1;cb.stroke();
       cb.beginPath();cb.arc(x,y,1.55,0,Math.PI*2);cb.fillStyle='#7e7b72';cb.fill();
     }
   }
   bTex.needsUpdate=true;
 }
 paintCementBanner(null);
 const matchCrest=new Image();
 matchCrest.onload=()=>{paintCementBanner(matchCrest);paintCenterCrest(matchCrest)};
 matchCrest.src='/Cement-Hranice-Live/znak-tj-cement-hranice-1.png?v=3';
 const matchBannerGeo=new THREE.PlaneGeometry(10.8,2.60,72,14);
 const bp=matchBannerGeo.attributes.position;
 for(let i=0;i<bp.count;i++){
   const x=bp.getX(i),y=bp.getY(i),u=(x+5.4)/10.8,v=(y+1.3)/2.6;
   const edge=Math.sin(Math.PI*v),anchor=Math.sin(Math.PI*15*u)**2;
   bp.setXYZ(i,x,y-.016*anchor,.022+edge*(.025*Math.sin(u*19*Math.PI+v)+.013*Math.sin(u*41*Math.PI-v*2))+.008*anchor);
 }
 matchBannerGeo.computeVertexNormals();
 const bannerMaterial=new THREE.MeshStandardMaterial({map:bTex,roughness:.96,metalness:0});
 for(const sign of [-1,1]){
   const banner=new THREE.Mesh(matchBannerGeo,bannerMaterial);
   if(sign>0){banner.position.set(0,2.14,22.40);banner.scale.set(22.4/10.8,4.10/2.60,1)}else{banner.position.set(0,6.30,-26.64);banner.scale.set(.85,.65,1)}banner.rotation.y=sign>0?Math.PI:0;scene.add(banner);
 }
flushBoxes();flushLines();
function matchBallTexture(){
 const c=document.createElement('canvas');c.width=512;c.height=256;const g=c.getContext('2d');const image=g.createImageData(512,256);
 // Spherical Voronoi stitching: evenly distributed panels and slightly recessed seams.
 const pts=[],n=32;for(let i=0;i<n;i++){const y=1-2*(i+.5)/n,a=i*2.39996323,r=Math.sqrt(1-y*y);pts.push([Math.cos(a)*r,y,Math.sin(a)*r]);}
 const palette=[[239,249,50],[242,248,211],[30,97,181],[239,249,50],[245,245,219],[25,71,143]];
 for(let y=0;y<256;y++){const theta=(y+.5)*Math.PI/256,sy=Math.cos(theta),r=Math.sin(theta);
  for(let x=0;x<512;x++){const phi=(x+.5)*Math.PI*2/512,sx=-Math.cos(phi)*r,sz=Math.sin(phi)*r;let first=-2,second=-2,id=0;
   for(let j=0;j<n;j++){const v=pts[j],d=sx*v[0]+sy*v[1]+sz*v[2];if(d>first){second=first;first=d;id=j}else if(d>second)second=d}
   const edge=THREE.MathUtils.smoothstep(first-second,.001,.012),grain=1+.025*Math.sin(x*3.71)*Math.sin(y*4.81),col=palette[id%palette.length],k=(y*512+x)*4;
   for(let k2=0;k2<3;k2++)image.data[k+k2]=(col[k2]*(.45+.55*edge))*grain;image.data[k+3]=255;
  }
 }
 g.putImageData(image,0,0);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return t;
}
let lastScore=null,hit=null;
return {makeBall(){return new THREE.Mesh(new THREE.SphereGeometry(.115,32,20),new THREE.MeshStandardMaterial({map:matchBallTexture(),color:0xffffff,emissive:0xa2a52c,emissiveIntensity:.14,roughness:.69,envMapIntensity:.52}));},update(snapshot,dt){
M.clock=snapshot.t;M.score=snapshot.score;M.phase=snapshot.mode==='pen'?'aim':'play';
if(lastScore&&snapshot.score.some((n,i)=>n>lastScore[i])){
 const team=snapshot.score[0]>lastScore[0]?0:1;const f=snapshot.flight;
 hit={duration:1.6,time:1.6,impact:{sign:snapshot.mode==='pen'?1:((team===0)===(snapshot.half===1)?1:-1),x:snapshot.mode==='pen'?(0.5-(f?.x??.5))*3:10-snapshot.ball.y,y:snapshot.mode==='pen'?(1-(f?.y??.5))*2:(snapshot.ball.height??1.35),amp:.17}};
}
lastScore=snapshot.score.slice();if(hit){hit.time-=dt;if(hit.time<=0)hit=null;}
M.goalPause=hit;updateHallScore();updateGoalNets();
}};
}

