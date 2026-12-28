// Talks to mcp.mjs the way an assistant's app does. Needs no footage.
import assert from 'assert';import {spawn} from 'child_process';import {createInterface} from 'readline';import {fileURLToPath} from 'url';
const p=spawn(process.execPath,[fileURLToPath(new URL('./mcp.mjs',import.meta.url))],{cwd:'/',stdio:['pipe','pipe','inherit']}),wait=new Map();let n=0;
createInterface({input:p.stdout}).on('line',l=>{const m=JSON.parse(l);wait.get(m.id)?.(m)});
const ask=(method,params)=>new Promise(ok=>{const id=++n;wait.set(id,ok);p.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n')}),call=async(name,a={})=>(await ask('tools/call',{name,arguments:a})).result;
const i=(await ask('initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'t',version:'1'}})).result;assert.equal(i.protocolVersion,'2025-06-18');assert.equal((await ask('initialize',{protocolVersion:'1999-01-01'})).result.protocolVersion,'2025-11-25');
p.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
const t=(await ask('tools/list')).result.tools;assert(t.length>8&&t.every(x=>x.description&&x.inputSchema.type==='object'));
assert.match((await call('guide')).content[0].text,/timeline/i);
// nothing outside videos/, nothing that throws the user's work away, no made-up tools
for(const bad of['../x','a/b','-rf',''])assert((await call('read',{name:bad,file:'cut'})).isError,bad);assert((await call('new_project',{name:'../x'})).isError);assert((await call('run',{name:'nope',step:'draft'})).isError);
assert.equal((await ask('tools/call',{name:'constructor',arguments:{}})).error.code,-32602);assert.equal((await ask('nope')).error.code,-32601);
p.stdin.end();p.kill();console.log('mcp ok');
