const Q = require('./sim.js');
const near=(a,b)=>Math.abs(a-b)<1e-9; let ok=true;
function chk(n,c){ if(!c){ok=false;} console.log(c?'PASS':'FAIL',n); }
for (const [name,p] of Object.entries(Q.PRESETS)) {
  const st=Q.run(p.n,p.cols), pr=Q.probabilities(st);
  chk(name+' normalised', near([...pr].reduce((a,b)=>a+b),1));
  console.log('  ',[...pr].map((v,i)=>Q.label(i,p.n)+':'+v.toFixed(3)).filter(s=>!s.endsWith(':0.000')).join(' '));
}
let st=Q.run(2,Q.PRESETS['Grover search'].cols); chk('Grover finds 11', near(Q.probabilities(st)[3],1));
st=Q.run(2,Q.PRESETS['Bell pair'].cols); let b=Q.bloch(st,0); chk('Bell qubit maximally mixed', near(Math.hypot(b.x,b.y,b.z),0));
st=Q.run(1,[[{g:'H',q:0}],[{g:'S',q:0}]]); b=Q.bloch(st,0); chk('H,S gives +y', near(b.y,1)&&near(b.x,0));
st=Q.run(1,[[{g:'H',q:0}]]); b=Q.bloch(st,0); chk('H gives +x', near(b.x,1));
st=Q.run(1,[[{g:'X',q:0}]]); b=Q.bloch(st,0); chk('X gives -z', near(b.z,-1));
st=Q.run(2,[[{g:'X',q:0}],[{g:'SWAP',q:0,t:1}]]); chk('SWAP moves bit', near(Q.probabilities(st)[2],1));
st=Q.run(1,[[{g:'T',q:0}],[{g:'T',q:0}],[{g:'T',q:0}],[{g:'T',q:0}],[{g:'T',q:0}],[{g:'T',q:0}],[{g:'T',q:0}],[{g:'T',q:0}]]); chk('T^8 = identity', near(st.re[0],1)&&near(st.im[0],0));
st=Q.run(1,[[{g:'H',q:0}],[{g:'Z',q:0}],[{g:'H',q:0}]]); chk('HZH = X', near(Q.probabilities(st)[1],1));
st=Q.run(1,[[{g:'Y',q:0}]]); chk('Y|0> = i|1>', near(st.im[1],1));
let seed=1; const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
const c=Q.sample(Q.run(2,Q.PRESETS['Bell pair'].cols),4000,rnd); chk('Bell samples only 00/11', !c[1]&&!c[2]&&c[0]>1800&&c[3]>1800);
process.exit(ok?0:1);
