import * as T from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

// Rendering only: no game rules, timers or network messages here.
// The same host-authoritative snapshot feeds both 2D and 3D displays.
export function makeArena(board, aim, failed) {
  const renderer = new T.WebGLRenderer({antialias:true, alpha:false, powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.setClearColor(0x182e40);
  renderer.domElement.className = 'arena3d';
  renderer.domElement.setAttribute('aria-label','3D hrací plocha');
  renderer.domElement.addEventListener('webglcontextlost', e=>{e.preventDefault();failed();});
  board.append(renderer.domElement);
  const scene = new T.Scene();
  scene.background = new T.Color(0x192c3a);
  scene.add(new T.HemisphereLight(0xfff3dd,0x617c94,2.2));
  const sun = new T.DirectionalLight(0xfff1de,2.3); sun.position.set(1,16,6); scene.add(sun);
  const fill = new T.DirectionalLight(0xb9dcff,.6); fill.position.set(-6,5,-12); scene.add(fill);
  const camera = new T.PerspectiveCamera(42,2,.1,120);
  const mat = (color,roughness=.76)=>new T.MeshStandardMaterial({color,roughness});
  const blue=mat(0x245dbe), red=mat(0xbd3949), white=mat(0xffffff), dark=mat(0x162033),
    skin=mat(0xe4b18b), hair=mat(0x43332a), shoe=mat(0xeff4f4), orange=mat(0xffa520), green=mat(0x2f955e);
  const geom = {
    sphere:new T.SphereGeometry(1,12,8), box:new T.BoxGeometry(1,1,1),
    cylinder:new T.CylinderGeometry(1,1,1,10), ring:new T.RingGeometry(.8,1,40)
  };
  function mesh(parent,g,m,x,y,z,sx=1,sy=sx,sz=sx){
    const o=new T.Mesh(g,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);parent.add(o);return o;
  }
  const box=(p,m,x,y,z,sx,sy,sz)=>mesh(p,geom.box,m,x,y,z,sx,sy,sz);
  const ball=(p,m,x,y,z,r)=>mesh(p,geom.sphere,m,x,y,z,r);
  const limb=(p,m,x,y,z,r,len)=>mesh(p,geom.cylinder,m,x,y,z,r,len,r);
  const shadowMat = new T.MeshBasicMaterial({color:0x151b20,transparent:true,opacity:.22,depthWrite:false});
  const ringMat = new T.MeshBasicMaterial({color:0xffe45e,side:T.DoubleSide});
  const ringGeo = geom.ring;
  const lineMat=new T.LineBasicMaterial({color:0xf6f5eb});
  const dashMat=new T.LineDashedMaterial({color:0xf6f5eb,dashSize:.38,gapSize:.3});
  const netMat=new T.LineBasicMaterial({color:0xd9e6ef,transparent:true,opacity:.36});
  function line(parent, points, material=lineMat){
    const o=new T.Line(new T.BufferGeometry().setFromPoints(points.map(p=>new T.Vector3(...p))),material);o.computeLineDistances();parent.add(o);return o;
  }
  function goal(parent,x,z,rotation=0){
    const g=new T.Group();g.position.set(x,0,z);g.rotation.y=rotation;parent.add(g);
    // One handball goal: 3 x 2 m. Alternating blue/white 8 cm frames.
    const n=10;for(let j=0;j<n;j++){
      const m=j%2?white:blue, y=(j+.5)*2/n;
      for(const side of [-1,1])box(g,m,side*1.54,y,0,.08,2/n,.08);
    }
    for(let i=0;i<15;i++)box(g,i%2?white:blue,-1.54+(i+.5)*3.08/15,2.04,0,3.08/15,.08,.08);
    for(let i=0;i<=15;i++){let px=-1.5+i*.2;line(g,[[px,0,-.8],[px,2,-.8],[px,2,0]],netMat);}
    for(let j=0;j<=10;j++){let y=j*.2;line(g,[[-1.5,y,0],[-1.5,y,-.8],[1.5,y,-.8],[1.5,y,0]],netMat);}
    for(let side of [-1,1])for(let i=1;i<=4;i++)line(g,[[side*1.5,0,-i*.2],[side*1.5,2,-i*.2]],netMat);
    return g;
  }
  const floorM=[mat(0xb98758),mat(0xc49360),mat(0xbb8957),mat(0xc99a67)];
  const areaMat=mat(0x337c9c), wall=mat(0x365568), stand=mat(0x243b4c);
  function parquet(p,w,d,front=0){
    const strips=Math.ceil(w/.8), sw=w/strips;
    for(let i=0;i<strips;i++)box(p,floorM[i%4],-w/2+(i+.5)*sw,-.055,front,sw+.002,.1,d);
  }
  const match=new T.Group(), pen=new T.Group();scene.add(match,pen);
  parquet(match,44,24); box(match,wall,0,1.35,-12.4,46,2.7,.32);
  box(match,stand,0,1.1,-13.6,46,.55,2.1);
  box(match,stand,0,1.9,-14.5,46,.55,1.7);
  function courtArc(cx,r,sign){
    return Array.from({length:65},(_,i)=>{const a=-Math.PI/2+Math.PI*i/64;return [cx+sign*r*Math.cos(a),.018,r*Math.sin(a)];});
  }
  for(const [x,sign,rot] of [[-20,1,Math.PI/2],[20,-1,-Math.PI/2]]){
    const shape=new T.Shape();shape.moveTo(x,0);
    for(const [xx,,zz] of courtArc(x,6,sign))shape.lineTo(xx,-zz);
    shape.closePath();const area=new T.Mesh(new T.ShapeGeometry(shape),areaMat);area.rotation.x=-Math.PI/2;area.position.y=.008;match.add(area);
    line(match,courtArc(x,6,sign));line(match,courtArc(x,9,sign),dashMat);goal(match,x,0,rot);
    line(match,[[x+sign*7,.025,-.5],[x+sign*7,.025,.5]]);
  }
  line(match,[[-20,.025,-10],[20,.025,-10],[20,.025,10],[-20,.025,10],[-20,.025,-10]]);
  line(match,[[0,.025,-10],[0,.025,10]]);
  line(match,Array.from({length:65},(_,i)=>[2*Math.cos(i*Math.PI/32),.025,2*Math.sin(i*Math.PI/32)]));
  // 7m: a front view of the same dimensions, with visible depth and net.
  parquet(pen,10,12,2.2);box(pen,wall,0,2.1,-2.1,10,4.2,.25);
  box(pen,stand,0,.35,-1.85,10,.65,.25);
  goal(pen,0,0);
  line(pen,[[-3.4,.02,3.0],[3.4,.02,3.0]]);
  const aimRing=mesh(pen,ringGeo,new T.MeshBasicMaterial({color:0xffe66d,side:T.DoubleSide,depthTest:false}),0,1,.05,.11);aimRing.renderOrder=10;
  const aimPlane=new T.Plane(new T.Vector3(0,0,1),0);
  const raycaster=new T.Raycaster(), point=new T.Vector3();
  renderer.domElement.addEventListener('pointerdown', e=>{
    if(!last||last.mode!=='pen'||last.shooter!==viewer||last.phase!=='aim')return;
    const r=renderer.domElement.getBoundingClientRect();
    raycaster.setFromCamera(new T.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1),camera);
    if(raycaster.ray.intersectPlane(aimPlane,point)&&Math.abs(point.x)<=1.5&&point.y>=0&&point.y<=2)
      aim((point.x+1.5)/3,1-point.y/2);
  });
  function ballModel(parent,r){
    const g=new T.Group(); parent.add(g);
    ball(g,orange,0,0,0,r);
    for(let a=0;a<6;a++){const angle=a*Math.PI/3, p=ball(g,white,Math.cos(angle)*r*.87,0,Math.sin(angle)*r*.87,r*.31);p.scale.y=r*.23;}
    ball(g,dark,0,r*.91,0,r*.23); return g;
  }
  const matchBall=ballModel(match,.20), penBall=ballModel(pen,.11);
  function athlete(parent,team,keeper=false){
    const root=new T.Group();parent.add(root);
    const kit=keeper?(team?green:orange):(team?red:blue);
    // Consistent lightweight test models, shared geometries/materials.
    const body=new T.Group();root.add(body);
    const sh=ball(root,shadowMat,0,.018,0,.4);sh.scale.set(.4,.014,.29);
    const ring=mesh(root,ringGeo,ringMat,0,.032,0,.55);ring.rotation.x=-Math.PI/2;ring.visible=false;
    const torso=mesh(body,geom.sphere,kit,0,1.22,0,.25,.35,.15);
    box(body,white,0,1.30,.145,.32,.055,.022);
    mesh(body,geom.sphere,skin,0,1.72,.015,.118,.15,.116);
    mesh(body,geom.sphere,hair,0,1.80,-.025,.12,.08,.105);
    limb(body,skin,0,1.54,0,.067,.12);
    mesh(body,geom.sphere,dark,0,.87,0,.23,.17,.13);
    const arms=[],legs=[];
    for(const sign of [-1,1]){
      const arm=new T.Group();arm.position.set(sign*.23,1.44,.015);body.add(arm);arms.push(arm);
      limb(arm,kit,0,-.10,0,.073,.22);
      limb(arm,keeper?kit:skin,0,-.285,.028,.052,.23);ball(arm,skin,0,-.415,.028,.065);
      const leg=new T.Group();leg.position.set(sign*.115,.83,0);body.add(leg);legs.push(leg);
      limb(leg,dark,0,-.195,0,.09,.38);limb(leg,keeper?dark:skin,0,-.50,0,.063,.27);limb(leg,keeper?dark:white,0,-.67,0,.061,.16);
      box(leg,shoe,0,-.775,.047,.145,.10,.24);
    }
    return {root,body,arms,legs,ring,px:NaN,pz:NaN};
  }
  const players=Array.from({length:14},(_,i)=>athlete(match,i>=7,i%7===0));
  const keeper=athlete(pen,1,true);keeper.root.scale.setScalar(.91);
  let last=null, viewer=0, mode='', lastSize='';
  function size(){
    const r=board.getBoundingClientRect();const w=Math.round(r.width),h=Math.round(r.height);
    if(w<2||h<2)return false;const key=w+'x'+h;if(key!==lastSize){lastSize=key;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}return true;
  }
  function render(s,me,dt,now){
    last=s;viewer=me;if(!size())return;
    if(mode!==s.mode){mode=s.mode;match.visible=mode==='match';pen.visible=!match.visible;for(const p of players)p.px=NaN;keeper.px=NaN;}
    const wide=camera.aspect;
    if(s.mode==='match'){
      // Same world orientation both phones, so screen directions match the joystick.
      const distance=Math.max(1,1.85/wide);
      camera.position.set(0,30*distance,30*distance);camera.lookAt(0,0,0);
      for(let i=0;i<14;i++){
        const a=players[i],p=s.players[i],tx=p.x-20,tz=p.y-10;
        a.root.visible=!(p.penaltyRemaining>0);if(!Number.isFinite(a.px)||Math.hypot(tx-a.px,tz-a.pz)>6){a.px=tx;a.pz=tz;}
        const dx=tx-a.px,dz=tz-a.pz,w=1-Math.exp(-dt*20), moving=Math.hypot(dx,dz)>.025;
        a.px+=dx*w;a.pz+=dz*w;a.root.position.set(a.px,0,a.pz);
        const angle=moving?Math.atan2(dx,dz):(p.t? -Math.PI/2:Math.PI/2);
        if(moving||!Number.isFinite(a.root.rotation.y))a.root.rotation.y=angle;
        else if(p.n===0)a.root.rotation.y=p.t?-Math.PI/2:Math.PI/2;
        const gait=moving?Math.sin(now*.012+i*.51)*.65:0;
        a.legs[0].rotation.x=gait;a.legs[1].rotation.x=-gait;
        a.arms[0].rotation.x=-gait*.8;a.arms[1].rotation.x=gait*.8;
        a.arms[0].rotation.z=.15;a.arms[1].rotation.z=-.15;
        if(p.n===0){a.arms[0].rotation.z=.8;a.arms[1].rotation.z=-.8;}
        if(s.ball.owner===i){a.arms[0].rotation.x=-.8;a.arms[1].rotation.x=-.8;}
        a.ring.visible=s.active[me]===i;
      }
      const b=s.ball;let by=.24;
      if(b.owner>=0){const a=players[b.owner];by=.55+Math.abs(Math.sin(now*.014))*.4;matchBall.position.set(a.px+Math.sin(a.root.rotation.y)*.33,by,a.pz+Math.cos(a.root.rotation.y)*.33);}
      else{matchBall.position.set(b.x-20,Number.isFinite(b.height)?b.height:b.kind==='shot'?1.5:.85,b.y-10);}
      matchBall.rotation.x+=dt*6;matchBall.rotation.z+=dt*3;
    }else{
      const k=s.keeper, f=s.flight;
      camera.position.set(0,1.18,Math.max(4.05,5.3/wide));camera.lookAt(0,1.06,0);
      const tx=(k.x-.5)*3,ty=(1-k.y)*2;
      if(!Number.isFinite(keeper.px))keeper.px=tx;
      keeper.px+=(tx-keeper.px)*(1-Math.exp(-dt*23));
      keeper.root.position.set(keeper.px,Math.max(0,ty-.99),.24);
      keeper.body.scale.y=Math.max(.48,Math.min(1,ty/.99));
      keeper.arms[0].rotation.z=-1.84;keeper.arms[1].rotation.z=1.84;
      keeper.arms[0].rotation.x=-.12;keeper.arms[1].rotation.x=-.12;
      keeper.legs[0].rotation.z=-.13;keeper.legs[1].rotation.z=.13;
      aimRing.visible=s.shooter===me&&s.phase==='aim';
      aimRing.position.set((s.aim.x-.5)*3,(1-s.aim.y)*2,.36);
      let t=f?Math.max(0,Math.min(1,f.elapsed/f.duration)):0;
      if(f?.pos)penBall.position.set(-f.pos.x,f.pos.y,20-f.pos.z);else penBall.position.set(f?(f.x-.5)*3*t:0,f?(.65*(1-t)+(1-f.y)*2*t+Math.sin(t*Math.PI)*.2):.65,f?2.65*(1-t)+.13*t:2.65);
      penBall.rotation.x+=f?dt*18:0;
    }
    renderer.render(scene,camera);
  }
  return {render,show(on){renderer.domElement.hidden=!on;},dispose(){renderer.dispose();renderer.domElement.remove();}};
}
