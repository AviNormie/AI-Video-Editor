import assert from 'assert';import * as m from './montage-lib.mjs';
const L={a:{dur:10},b:{dur:2}},M={bpm:150,clips:[{id:'1',src:'a',in:1,n:30},{id:'2',src:'b',in:0,n:24,speed:2},{id:'3',src:'@black',n:12}],texts:[{id:'t',at:10,n:20,text:'x'}]};
assert.equal(m.beat(M),12);assert.equal(m.total(M),66);assert.equal(m.clipAt(M,30).id,'2');assert.equal(m.clipAt(M,29).id,'1');assert.equal(m.snap(M,20),18);
assert.equal(m.trimOut(M,'2',99,L).clips[1].n,30);let x=m.trimIn(M,'1',15);assert.deepEqual([x.clips[0].in,x.clips[0].n],[1.5,15]);x=m.trimIn(M,'1',-99);assert.deepEqual([x.clips[0].in,x.clips[0].n],[0,60]);
x=m.split(M,40);assert.equal(m.total(x),66);assert.equal(x.clips[2].in,20/30);assert.equal(m.split(M,31),M);
assert.deepEqual(m.move(M,'3',0).clips.map(c=>c.id),['3','1','2']);assert.equal(m.slip(M,'1',99,L).clips[0].in,9);assert.equal(m.swap(M,'1','b',1.5,L).clips[0].n,15);
assert.equal(m.remove(M,'t').texts.length,0);assert.equal(m.textsAt(M,29).length,1);assert.equal(m.textsAt(M,30).length,0);assert.equal(M.clips.length,3);console.log('montage ok');
