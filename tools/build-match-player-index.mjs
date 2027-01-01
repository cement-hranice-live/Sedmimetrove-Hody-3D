// Run at repository root after installing meshoptimizer@1.3.0 (npm install --no-save meshoptimizer@1.3.0).
// Rebuild the field index after any change to test-postav/cement-player.glb.
// Generated index retains original vertices, UVs, normals and skin weights.
import fs from 'node:fs';
import {MeshoptSimplifier} from 'meshoptimizer/simplifier';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
const b=fs.readFileSync('test-postav/cement-player.glb'), len=b.readUInt32LE(12),doc=JSON.parse(b.subarray(20,20+len));
const bin=b.subarray(20+len+8); const prim=doc.meshes[0].primitives[0];
function attr(id,Type){const a=doc.accessors[id],v=doc.bufferViews[a.bufferView];const start=(v.byteOffset||0)+(a.byteOffset||0); const buf=bin.subarray(start,start+v.byteLength);return new Type(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength));}
const pos=attr(prim.attributes.POSITION,Float32Array),normal=attr(prim.attributes.NORMAL,Float32Array),uv=attr(prim.attributes.TEXCOORD_0,Float32Array),joints=attr(prim.attributes.JOINTS_0,Uint8Array),weights=attr(prim.attributes.WEIGHTS_0,Float32Array),idx=attr(prim.indices,Uint32Array);
const n=pos.length/3, bones=doc.skins[0].joints.length, stride=5+bones;
console.log({n,bones,stride,sourceTris:idx.length/3});
const a=new Float32Array(n*stride);
for(let i=0;i<n;i++){a.set(normal.subarray(i*3,i*3+3),i*stride);a.set(uv.subarray(i*2,i*2+2),i*stride+3);for(let j=0;j<4;j++)a[i*stride+5+joints[i*4+j]]=weights[i*4+j];}
await MeshoptSimplifier.ready;
const aw=[.6,.6,.6,1.3,1.3,...Array(bones).fill(.65)];
const [out,error]=MeshoptSimplifier.simplifyWithAttributes(idx,pos,3,a,stride,aw,null,72000,.02,['RegularizeLight']);
const used=new Set(out);
console.log({target:24000,triangles:out.length/3,used:used.size,error});
const sha=createHash('sha256').update(b).digest('hex').slice(0,20);
const packed=gzipSync(Buffer.from(out.buffer,out.byteOffset,out.byteLength),{level:9}).toString('base64');
fs.writeFileSync('test-modelu/match-player-index.js',`// Same original Cement athlete; offline meshoptimizer 1.3.0 (MIT), attribute-aware reduction.\nexport const fieldModelHash='${sha}';\nexport const sourceVertexCount=${n};\nexport const sourceIndexCount=${idx.length};\nexport const fieldIndexCount=${out.length};\nconst packed='${packed}';\nexport async function fieldIndices(){const compressed=Uint8Array.from(atob(packed),c=>c.charCodeAt(0));const body=await new Response(new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();const out=new Uint32Array(body);if(out.length!==fieldIndexCount)throw Error('Chybná geometrie hráče');return out;}\n`);
