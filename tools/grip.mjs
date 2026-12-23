// Finds a natural grip around the phone: bends every joint until the fingers touch without going through. Prints GRIP for src/phone.js.
import * as THREE from 'three'
import fs from 'node:fs'
const b=fs.readFileSync(new URL('../public/assets/hand/left.glb', import.meta.url)),j=JSON.parse(b.slice(20,20+b.readUInt32LE(12)))
const B={};for(const n of j.nodes)if(n.translation)B[n.name]=new THREE.Vector3(...n.translation)
const W=.0725,H=.156,D=.0084,V=(x,y,z)=>new THREE.Vector3(x,y,z)
const sd=p=>{const r=.004,x=Math.abs(p.x)-W/2+r,y=Math.abs(p.y)-H/2+r,z=Math.abs(p.z)-D/2+r;return Math.hypot(Math.max(x,0),Math.max(y,0),Math.max(z,0))+Math.min(Math.max(x,y,z),0)-r}
const F=['index','middle','ring','pinky'],R={index:.0088,middle:.009,ring:.0086,pinky:.0076}
const nm=(f,s)=>f==='thumb'?`thumb-${s}`:`${f}-finger-${s}`
// params: tx,ty,tz, a, tiltX, tiltY | per finger mcp,pip,dip,spread | thumb: cmc flex, cmc abd, mcp, ip
const N=6+16+4
const Z=V(0,0,1),X=V(1,0,0)
export function pose(p){ // joints in phone space
  const a=p[3],f=V(Math.sin(a),Math.cos(a),0),n=V(0,0,1),t=V().crossVectors(n,f)   // hand: x->n, -y->f, -z->t
  const M=new THREE.Matrix4().makeBasis(n,f.clone().negate(),t.clone().negate()),q=new THREE.Quaternion().setFromRotationMatrix(M)
  q.premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(p[4],p[5],0)))
  const o={},T=V(p[0],p[1],p[2]),c=V(-.033,-.02,.006),w=v=>v.clone().sub(c).applyQuaternion(q).add(T);o.w=w;o.q=q;o.J={};o.L={}
  F.forEach((g,i)=>{const [m,pi,d,s]=p.slice(6+i*4,10+i*4),js=['phalanx-proximal','phalanx-intermediate','phalanx-distal','tip'].map(k=>B[nm(g,k)]),out=[js[0].clone()],Q=new THREE.Quaternion().setFromAxisAngle(X,s);let qs=[]
    ;[m,pi,d].forEach((ang,k)=>{Q.multiply(new THREE.Quaternion().setFromAxisAngle(Z,ang));qs.push(Q.clone());out.push(js[k+1].clone().sub(js[k]).applyQuaternion(Q).add(out[k]))});o.J[g]=out.map(w);o.L[g]=qs})
  { const [fl,ab,m,ip]=p.slice(22),js=['metacarpal','phalanx-proximal','phalanx-distal','tip'].map(k=>B['thumb-'+k]);const dir=js[1].clone().sub(js[0]).normalize(),ax=V().crossVectors(dir,X).normalize() /* swings toward palm */,ab2=X,bend=TB
    const Q=new THREE.Quaternion().setFromAxisAngle(ax,fl).premultiply(new THREE.Quaternion().setFromAxisAngle(ab2,ab)),out=[js[0].clone()],qs=[Q.clone()];out.push(js[1].clone().sub(js[0]).applyQuaternion(Q).add(out[0]));[m,ip].forEach((ang,k)=>{Q.multiply(new THREE.Quaternion().setFromAxisAngle(bend,ang));qs.push(Q.clone());out.push(js[k+2].clone().sub(js[k+1]).applyQuaternion(Q).add(out[k+1]))});o.J.thumb=out.map(w);o.L.thumb=qs }
  o.meta=F.map(g=>w(B[nm(g,'metacarpal')]));o.wrist=w(B.wrist);return o }
// thumb bends about the axis perpendicular to its own plane
const tj=['metacarpal','phalanx-proximal','phalanx-distal','tip'].map(k=>B['thumb-'+k]);const TB=V().crossVectors(tj[2].clone().sub(tj[1]),tj[3].clone().sub(tj[2])).normalize();if(!isFinite(TB.x)||TB.length()<.5)TB.set(0,1,0)
const TIP={index:V(W/2+.0070,.034,-.001),middle:V(W/2+.0075,.011,.002),ring:V(W/2+.0072,-.012,.002),pinky:V(W/2+.0062,-.034,.001)},TH=V(-W/2-.0045,.034,D/2+.0035)
export function cost(p){const o=pose(p);let c=0;const pen=(q,r,w=1)=>{const d=sd(q)-r;if(d<0)c+=w*d*d*4e6},touch=(q,r,w)=>{const d=sd(q)-r;c+=w*d*d*1e5}
  for(const g of F){const J=o.J[g],r=R[g];for(let k=0;k<3;k++)for(let u=.0;u<=1;u+=.25){const q=J[k].clone().lerp(J[k+1],u);pen(q,k===2?r*.86:r)}c+=J[3].distanceToSquared(TIP[g])*3e5*(g==='index'?.6:1);touch(J[0].clone().lerp(J[1],.7),r,1.2);touch(J[1].clone().lerp(J[2],.5),r,1)}
  o.meta.forEach((m,i)=>{for(let u=.3;u<=1;u+=.35){const q=m.clone().lerp(o.J[F[i]][0],u);pen(q,.0125);}});touch(o.meta[0].clone().lerp(o.J.index[0],.8),.0125,.6)
  {const J=o.J.thumb;for(let k=0;k<3;k++)for(let u=0;u<=1;u+=.25){pen(J[k].clone().lerp(J[k+1],u),k===0?.0125:k===1?.0105:.0085)}c+=J[3].distanceToSquared(TH)*4e5;for(let u=0;u<=1;u+=.25){const q=J[0].clone().lerp(J[1],u),e=Math.max(0,q.x+W/2+.021);c+=e*e*6e5}const q=o.wrist.clone().lerp(J[0],.5),e=Math.max(0,q.z+.012);c+=e*e*3e5}
  const lim=(v,a,b,w=60)=>{if(v<a)c+=w*(a-v)**2;if(v>b)c+=w*(v-b)**2}
  for(let i=0;i<4;i++){const [m,pi,d,s]=p.slice(6+i*4,10+i*4);lim(m,-.25,1.35);lim(pi,0,1.7);lim(d,0,1.1);c+=1.2*(d-pi*.6)**2;lim(s,-.22,.22,400);c+=4*s*s;if(i)c+=1.2*(m-p[6+i*4-4])**2+.8*(pi-p[7+i*4-4])**2}
  const [fl,ab,m,ip]=p.slice(22);lim(fl,-.7,.8);lim(ab,-.6,.6);lim(m,-.35,.9);lim(ip,-.3,1.1);c+=.6*(fl*fl+ab*ab+m*m+ip*ip)
  lim(p[3],.45,.95,300);c+=4*(p[4]**2+p[5]**2);return c }
const rnd=()=>{let s=0;for(let i=0;i<6;i++)s+=Math.random();return(s-3)/1.2}
let best=null,bc=1e9
for(let run=0;run<24;run++){let p=[-.02+rnd()*.01,-.01+rnd()*.01,-.02,.7,0,0];for(let i=0;i<4;i++)p.push(.4,.7,.4,0);p.push(0,0,.2,.2);let c=cost(p);const sc=p.map((_,i)=>i<3?.006:.12);let k=1
  for(let it=0;it<9000;it++){const q=p.slice(),m=Math.random();if(m<.3){const g=6+4*Math.floor(Math.random()*5);for(let i=g;i<g+4;i++)q[i]+=rnd()*sc[i]*k}else if(m<.6){for(let i=0;i<6;i++)q[i]+=rnd()*sc[i]*k}else{const i=Math.floor(Math.random()*N);q[i]+=rnd()*sc[i]*k*1.5}const d=cost(q);if(d<c){p=q;c=d}if(it%300===299)k*=.86}
  if(c<bc){bc=c;best=p}}
console.log('cost',bc.toFixed(2));const o=pose(best);console.log(JSON.stringify(best.map(v=>+v.toFixed(4))));for(const g in o.J)console.log(g,o.J[g].map(v=>v.toArray().map(x=>(x*1000).toFixed(0))+' d'+(sd(v)*1000).toFixed(0)).join(' | '));console.log('wrist',o.wrist.toArray().map(x=>(x*1000).toFixed(0))+'')
