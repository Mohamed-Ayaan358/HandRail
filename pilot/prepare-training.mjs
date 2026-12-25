import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {createRequire} from 'node:module';
import {hash} from './extract.mjs';
// PSL implementation already pinned through jsdom -> tough-cookie.
const req=createRequire(import.meta.url),jr=createRequire(req.resolve('jsdom')),cr=createRequire(jr.resolve('tough-cookie'));
const {getDomain}=cr('tldts');
const dir=process.argv[2];if(!dir)throw Error('Usage: prepare-training.mjs DATASET_DIRECTORY');
if(existsSync(`${dir}/raw.jsonl`))throw Error('Dataset already prepared; refusing to overwrite reviews or splits.');
const rows=readFileSync(`${dir}/corpus.jsonl`,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
const host=r=>new URL(r.source.url).hostname.replace(/^www\./,'');
const family=h=>(getDomain(h,{allowPrivateDomains:true})||h).split('.')[0];
const parents=new Map();
function find(s){if(!parents.has(s))parents.set(s,s);if(parents.get(s)!==s)parents.set(s,find(parents.get(s)));return parents.get(s);}
function union(a,b){a=find(a);b=find(b);if(a!==b)parents.set([a,b].sort()[1],[a,b].sort()[0]);}
const signatures=new Map();
for(const r of rows){
 const f=family(host(r));find(f);
 // Exact structural duplicates across domains must not cross partitions.
 const signature=hash(r.input.html.replace(/https?:\/\/[^/"\s]+/g,'ORIGIN'));
 if(signatures.has(signature))union(f,signatures.get(signature));else signatures.set(signature,f);
}
let reserved=[];
try{reserved=JSON.parse(readFileSync(`${dir}/../real_batch_manifest.json`,'utf8')).reserved_test_sites;}catch{}
const forcedTest=new Set(reserved.map(h=>find(family(h))));
const splits=new Map();for(const r of rows){const group=find(family(host(r)));if(!splits.has(group)){
 const value=parseInt(hash('42\n'+group).slice(0,8),16)/0x100000000;
 splits.set(group,forcedTest.has(group)||value<.2?'test':value<.3?'valid':'train');
}}
const inputs=rows.map(r=>({id:`v2-${r.id}`,site:host(r),group:find(family(host(r))),split:splits.get(find(family(host(r)))),html:r.input.html,context:JSON.stringify({kind:r.input.kind,...r.input.context}),kind:r.input.kind,source:r.source}));
const selected=[];const pool=inputs.filter(r=>r.split==='train').sort((a,b)=>hash('42'+a.id).localeCompare(hash('42'+b.id)));
const buckets=new Map();for(const r of pool){if(!buckets.has(r.group))buckets.set(r.group,[]);buckets.get(r.group).push(r);}
for(let depth=0;selected.length<100;depth++){let any=false;for(const a of buckets.values())if(a[depth]){selected.push(a[depth]);any=true;if(selected.length===100)break;}if(!any)break;}
const write=(n,rs)=>writeFileSync(`${dir}/${n}`,rs.map(r=>JSON.stringify(r)).join('\n')+'\n');
write('raw.jsonl',inputs);write('teacher_inputs.jsonl',selected);
write('author_references.jsonl',rows.map((r,i)=>({id:inputs[i].id,author_reference:r.reference,note:'Noisy original author label, excluded from generation prompts.'})));
// Blank independent review records for all partitions; never auto-approved.
write('review.jsonl',inputs.map(r=>({...r,label:'',approved:false})));
write('baseline_test_inputs.jsonl',inputs.filter(r=>r.split==='test').sort((a,b)=>hash(a.id).localeCompare(hash(b.id))).slice(0,100));
const counts=Object.fromEntries(['train','valid','test'].map(s=>[s,inputs.filter(r=>r.split===s).length]));
const manifest={created_at:new Date().toISOString(),seed:42,counts,groups:Object.fromEntries(splits),teacher_selected:selected.length,teacher_split:'train only',grouping:'PSL registrable-domain family plus matching origin-normalized markup; family matching is conservative and not proof all shared templates are detected.',review_status:'Unapproved; test labels must be authored independently.'};
if(Object.values(counts).some(n=>n===0))throw Error('Empty split: inspect grouping before proceeding');
for(const group of new Set(inputs.map(r=>r.group)))if(new Set(inputs.filter(r=>r.group===group).map(r=>r.split)).size!==1)throw Error('Group leakage');
writeFileSync(`${dir}/split_manifest.json`,JSON.stringify(manifest,null,2));console.log(JSON.stringify({records:inputs.length,counts,groups:splits.size,teacher_selected:selected.length}));
