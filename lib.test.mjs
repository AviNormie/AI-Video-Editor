import assert from 'assert';import{layout,total,kept,beats,captions,without,withRange}from'./lib.mjs';
const W='so um step one is the setup and step two is the cut'.split(' ').map((w,i)=>({i,src:'a',w,t0:i*.5,t1:i*.5+.4}));
const segs=[{src:'a',in:0,out:.5},{src:'a',in:1,out:6.5}];
const K=kept(segs,W);assert.equal(K.length,12);assert(!K.some(w=>w.w==='um'));assert(Math.abs(K[1].s-.5)<.04);
const story={beats:[{say:'so',scene:'hook'},{say:'step one',scene:'cards',items:[{label:'x',on:'setup'}]},{say:'step two',scene:'cards'},{say:'never said',scene:'cards'}]};
let b=beats(story,segs,W);assert.equal(b[1].f0,Math.round(.45*30));assert(Math.abs(b[1].on[0]-(2.5-b[1].f0/30-.03))<.05);assert.equal(b[3].f0,-1);assert(b[3].warn);assert.equal(b[2].f1,total(layout(segs)));
// trimming the opening second moves every later beat with its words
const t2=[{src:'a',in:1,out:6.5}];const c=beats(story,t2,W);assert.equal(c[2].f0,b[2].f0-15);
assert.deepEqual(captions(K).map(c=>c.text).slice(0,3),['so step one','is the setup','and step two']);
const c1=without(segs,'a',2,3);assert.deepEqual(c1.map(s=>[s.in,s.out]),[[0,.5],[1,2],[3,6.5]]);assert.deepEqual(withRange(c1,'a',1.99,3).map(s=>[s.in,s.out]),[[0,.5],[1,6.5]]);
assert.deepEqual(withRange(segs,'a',.6,.9).map(s=>[s.in,s.out]),[[0,.5],[.6,.9],[1,6.5]]);assert.deepEqual(captions([{w:'pause',s:0,e:.2},{w:'here',s:.2,e:.4},{w:'and',s:.4,e:.5},{w:'copy',s:.5,e:.8},{w:'it.',s:.8,e:.9}]).map(c=>c.text),['pause here and','copy it']);
console.log('lib ok');
