/* Shared peer-to-peer room for the original 3D game pages. Loaded only online. */
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',VERSION=1;
const clean=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const valid=v=>v.length===8&&[...v].every(c=>alphabet.includes(c));
const pretty=v=>v.slice(0,4)+'-'+v.slice(4);
const newCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>alphabet[n&31]).join('');
const peerId=(mode,code)=>'cement-native-'+VERSION+'-'+mode+'-'+code.toLowerCase();
let peerScript;
function loadPeer(){
 if(window.Peer)return Promise.resolve();
 return peerScript??=new Promise((resolve,reject)=>{
  const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js';
  const timer=setTimeout(()=>{s.remove();peerScript=null;reject(Error('timeout'));},18000);
  s.onload=()=>{clearTimeout(timer);window.Peer?resolve():reject(Error('PeerJS'));};
  s.onerror=()=>{clearTimeout(timer);peerScript=null;reject(Error('PeerJS'));};document.head.append(s);
 });
}
export function createNativeRoom({mode,title,length=180,onStart,onMessage,onDisconnect,onWaiting=()=>{}}){
 const params=new URLSearchParams(location.search);
 const style=document.createElement('style');style.textContent=`
 #nativeRoom{width:min(440px,calc(100vw - 24px));max-height:90dvh;overflow:auto;padding:20px;border:1px solid #7998ad;border-radius:20px;background:#102337;color:#fff;box-shadow:0 12px 50px #0008;font:inherit;z-index:10000}
 #nativeRoom::backdrop{background:#07121dd6}#nativeRoom h2{margin:0 0 8px;font-size:23px}#nativeRoom p{color:#c3d6e5;font-size:14px;line-height:1.45;margin:8px 0}
 #nativeRoom label{display:block;color:#c3d6e5;font-size:13px;font-weight:700;margin:14px 0 5px}
 #nativeRoom button,#nativeRoom a,#nativeRoom select,#nativeRoom input{font:inherit;border:1px solid #5b7a94;border-radius:10px;padding:11px;color:#fff;background:#27455d;text-decoration:none;box-sizing:border-box;touch-action:manipulation}
 #nativeRoom button{font-weight:750;cursor:pointer}#nativeRoom button:disabled{opacity:.45}#nativeRoom .nativePrimary{background:#146dc3;width:100%;margin-top:12px}
 #nativeRoom .nativeRow{display:flex;gap:8px;align-items:center;margin-top:8px}#nativeRoom .nativeRow>*{flex:1;min-width:0}#nativeRoom .nativeRow input{letter-spacing:1px;text-transform:uppercase;width:100%}
 #nativeRoom #nativeCode{text-align:center;font-size:30px;font-weight:850;letter-spacing:2px;color:#a6e2ff;margin:8px 0}#nativeRoom #nativeStatus{min-height:34px}
 #nativeRoom [hidden]{display:none!important}.nativeOnlineBar{position:fixed;left:50%;transform:translateX(-50%);bottom:max(7px,env(safe-area-inset-bottom));z-index:12;padding:5px 9px;border:1px solid #65849b;border-radius:9px;background:#0b1c2ce8;color:#fff;display:flex;gap:9px;align-items:center;white-space:nowrap;font:bold 11px system-ui;max-width:95vw}
 .nativeOnlineBar [hidden]{display:none!important}.nativeOnlineBar button{background:#29445b;color:#fff;border:0;border-radius:6px;padding:5px;font:inherit}
 `;document.head.append(style);
 const dialog=document.createElement('dialog');dialog.id='nativeRoom';
 dialog.innerHTML='<h2></h2><p id="nativeIntro">Hraj proti kamarádovi přes kód místnosti.</p><div id="nativeSetup"><div id="nativeLengthWrap" hidden><label for="nativeLength">Délka poločasu</label><select id="nativeLength"><option value="60">1 minuta</option><option value="180">3 minuty</option><option value="300">5 minut</option><option value="600">10 minut</option><option value="1800">30 minut</option></select></div><button class="nativePrimary" id="nativeCreate">VYTVOŘIT MÍSTNOST</button><label for="nativeInput">Kód od soupeře</label><div class="nativeRow"><input id="nativeInput" placeholder="ABCD-1234" maxlength="9" autocomplete="off" spellcheck="false"><button id="nativeJoin">PŘIPOJIT</button></div></div><p id="nativeStatus" role="status">Vytvoř místnost nebo zadej kód soupeře.</p><div id="nativeCodePanel" hidden><div id="nativeCode"></div><div class="nativeRow"><button id="nativeCopy">KÓD</button><button id="nativeLink">POZVÁNKA</button></div><button id="nativeCancel" class="nativePrimary">ZRUŠIT MÍSTNOST</button></div><div class="nativeRow"><a id="nativeBack">← Hlavní nabídka</a></div>';
 document.body.append(dialog);dialog.querySelector('h2').textContent=title;
 const $=id=>dialog.querySelector('#'+id),status=t=>$('nativeStatus').textContent=t;
 $('nativeBack').href='./?v=6';const lengthValue=Number(params.get('length'));
 const hasLength=mode==='match'&&[60,180,300,600,1800].includes(lengthValue);
 let chosenLength=hasLength?lengthValue:([60,180,300,600,1800].includes(length)?length:180);
 if(mode==='match'){if(hasLength)$('nativeIntro').textContent='Hraj proti kamarádovi. Délka poločasu: '+chosenLength/60+' min.';else $('nativeLengthWrap').hidden=false;$('nativeLength').value=String(chosenLength);}
 const invited=clean(params.get('room'));if(valid(invited)){$('nativeInput').value=pretty(invited);status('Kód z pozvánky je připravený. Stiskni PŘIPOJIT.');}
 let peer=null,conn=null,gen=0,timer=null,heartbeat=null,lastSeen=0,room='',host=false,connected=false;
 const bar=document.createElement('div');bar.className='nativeOnlineBar';bar.hidden=true;bar.innerHTML='<span></span><button type="button" data-restart hidden>ODVETA</button><button type="button" data-leave>ODEJÍT</button>';document.body.append(bar);
 const restartButton=bar.querySelector('[data-restart]');const showRestart=handler=>{restartButton.hidden=typeof handler!=='function';restartButton.onclick=typeof handler==='function'?handler:null;};
 const showBar=t=>{const el=bar.querySelector('span');if(el.textContent!==t)el.textContent=t;bar.hidden=false;};
 const busy=b=>{for(const id of ['nativeCreate','nativeJoin','nativeInput','nativeLength'])$(id).disabled=b;};
 const send=(data,drop=false)=>{if(!conn?.open)return false;try{if(drop&&conn.dataChannel?.bufferedAmount>131072)return false;conn.send({v:VERSION,...data});return true;}catch{return false;}};
 function stop(message='Vytvoř místnost nebo zadej kód soupeře.'){
  ++gen;clearTimeout(timer);clearInterval(heartbeat);const old=peer,c=conn,was=connected;peer=conn=null;connected=false;room='';bar.hidden=true;showRestart(null);try{c?.close();old?.destroy();}catch{}busy(false);$('nativeCodePanel').hidden=true;$('nativeSetup').hidden=false;
  if(was)onDisconnect(message);onWaiting();if(!dialog.open)dialog.showModal();status(message);
 }
 function arm(g,msg){clearTimeout(timer);timer=setTimeout(()=>{if(g===gen&&!connected)stop(msg)},25000);}
 function establish(g){if(g!==gen)return;connected=true;clearTimeout(timer);lastSeen=performance.now();dialog.close();showBar('ONLINE · '+pretty(room));heartbeat=setInterval(()=>{if(!connected)return;if(performance.now()-lastSeen>18000){stop('Spojení se soupeřem bylo přerušeno.');return;}send({type:'ping'});},3000);onStart({me:host?0:1,host,length:chosenLength});}
 function bind(c,g){conn=c;const active=()=>g===gen&&conn===c;
  const open=()=>{if(active()&&!host)send({type:'hello',room,mode});};
  c.on('open',open);c.on('data',m=>{
   if(!active()||!m||m.v!==VERSION||typeof m.type!=='string')return;lastSeen=performance.now();
   if(!connected){if(host&&m.type==='hello'&&m.room===room&&m.mode===mode){send({type:'welcome',mode,length:chosenLength});establish(g);}
   else if(!host&&m.type==='welcome'&&m.mode===mode){chosenLength=[60,180,300,600,1800].includes(m.length)?m.length:180;establish(g);}return;}
   if(m.type==='ping'){send({type:'pong'});return;}if(m.type==='pong')return;
   onMessage(m);
  });c.on('close',()=>{if(active())stop('Soupeř se odpojil. Vytvořte novou místnost.');});c.on('error',()=>{if(active())stop('Přímé spojení neprošlo. Zkontroluj síť.');});if(c.open)open();
 }
 async function start(isHost,code){
  if(!window.RTCPeerConnection){status('Tento prohlížeč nepodporuje WebRTC. Otevři hru v Chrome.');return;}
  host=isHost;room=host?newCode():code;if(host&&!hasLength&&mode==='match')chosenLength=Number($('nativeLength').value);busy(true);$('nativeSetup').hidden=true;$('nativeCodePanel').hidden=false;$('nativeCode').textContent=host?pretty(room):'…';$('nativeCopy').hidden=$('nativeLink').hidden=!host;status('Navazuji spojení…');const g=++gen;
  try{await loadPeer();if(g!==gen)return;peer=new window.Peer(host?peerId(mode,room):undefined,{debug:0,config:{iceServers:[{urls:'stun:stun.l.google.com:19302'}],sdpSemantics:'unified-plan'}});
  arm(g,'Síťová služba neodpověděla. Zkus znovu.');
  peer.on('open',()=>{if(g!==gen)return;if(host){clearTimeout(timer);status('Místnost je připravená. Pošli soupeři kód nebo pozvánku.');}else{bind(peer.connect(peerId(mode,room),{serialization:'json',reliable:true,metadata:{v:VERSION,room,mode}}),g);arm(g,'Nepodařilo se připojit. Ověř kód a připojení.');}});
  peer.on('connection',c=>{if(g!==gen||!host||conn||c.metadata?.v!==VERSION||c.metadata?.room!==room||c.metadata?.mode!==mode){c.close();return;}status('Připojuji soupeře…');bind(c,g);arm(g,'Přímé spojení se nepodařilo. Zkuste stejnou Wi-Fi.');});
  peer.on('error',e=>{if(g!==gen)return;if(connected&&e?.type==='network')return;stop(e?.type==='peer-unavailable'?'Místnost nebyla nalezena. Ověř kód a režim hry.':'Spojení se nepodařilo. Zkuste znovu, případně na stejné Wi-Fi.');});
  }catch{if(g===gen)stop('Síťovou knihovnu se nepodařilo načíst. Zkus znovu.');}
 }
 $('nativeCreate').onclick=()=>start(true);$('nativeJoin').onclick=()=>{const v=clean($('nativeInput').value);if(!valid(v)){status('Zadej platný osmiznakový kód.');return;}start(false,v);};
 $('nativeInput').onkeydown=e=>{if(e.key==='Enter')$('nativeJoin').click();};
 async function copy(value){try{await navigator.clipboard.writeText(value);status('Zkopírováno. Pošli soupeři.');}catch{status('Kód místnosti: '+pretty(room));}}
 $('nativeCopy').onclick=()=>copy(pretty(room));$('nativeLink').onclick=()=>{const u=new URL(location.href);u.search='';u.searchParams.set('v','6');u.searchParams.set('online',mode);if(mode==='match')u.searchParams.set('length',chosenLength);u.searchParams.set('room',room);copy(u.href);};
 $('nativeCancel').onclick=()=>stop();bar.querySelector('[data-leave]').onclick=()=>stop('Opustil jsi místnost.');
 dialog.addEventListener('cancel',e=>{e.preventDefault();});
 dialog.showModal();
 return {send,showBar,showRestart,stop,get connected(){return connected;},get host(){return host;},get me(){return host?0:1;}};
}
