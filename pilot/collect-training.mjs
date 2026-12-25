// Fresh, bounded public static HTML collection for the training-review workflow.
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {Worker} from 'node:worker_threads';
import robotsParser from 'robots-parser';
import {hash,EXTRACTOR_VERSION} from './extract.mjs';
const args=process.argv.slice(2),arg=(name,fallback)=>args.includes(name)?args[args.indexOf(name)+1]:fallback;
const out=arg('--out','pilot/data/training-v2'),target=Number(arg('--target','1000'));
if(existsSync(`${out}/corpus.jsonl`))throw Error('Output already contains a corpus; choose a new --out directory to preserve prior data.');
mkdirSync(out,{recursive:true});mkdirSync(`${out}/pages`,{recursive:true});
const previous=readFileSync('pilot/data/corpus.jsonl','utf8').trim().split('\n').map(JSON.parse);
// --from-rank N collects only sites not used before, starting at that ranking position.
const fromRank=Number(arg('--from-rank','0')),perHost=Number(arg('--per-host','20'));
const siteOf=r=>new URL(r.source.url).hostname.replace(/^www\./,'');
const used=new Set(previous.map(siteOf));
if(fromRank&&existsSync('.local/training-v2/corpus.jsonl'))for(const l of readFileSync('.local/training-v2/corpus.jsonl','utf8').trim().split('\n'))used.add(siteOf(JSON.parse(l)));
const domains=fromRank?readFileSync('pilot/data/tranco.csv','utf8').trim().split('\n').slice(fromRank-1,fromRank+599).map(s=>s.split(',')[1].trim()).filter(d=>!used.has(d)):[...new Set([...previous.map(r=>new URL(r.source.url).hostname.replace(/^www\./,'')),...readFileSync('pilot/data/tranco.csv','utf8').trim().split('\n').slice(0,250).map(s=>s.split(',')[1].trim())])].slice(0,300);
const UA='HandRailTrainingCollector/0.2';
const state={extractor_version:EXTRACTOR_VERSION,target,started_at:new Date().toISOString(),attempts:[],method:'fresh-static-public-html-explicit-name-masking-controls-only',max_items_per_host:perHost,max_hosts:domains.length};
let records=[],accepted=0;
function checkpoint(){writeFileSync(`${out}/corpus.jsonl`,records.map(r=>JSON.stringify(r)).join('\n')+(records.length?'\n':''));writeFileSync(`${out}/collection.json`,JSON.stringify({...state,records:records.length,accepted_hosts:accepted},null,2));}
async function get(url,max=3000000){
 const r=await fetch(url,{headers:{'User-Agent':UA},signal:AbortSignal.timeout(10000)});
 if(!r.ok){await r.body?.cancel();throw Error(`HTTP ${r.status}`);}
 const reader=r.body.getReader(),chunks=[];let n=0;
 while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>max){await reader.cancel();throw Error('body size limit');}chunks.push(value);}
 return {text:Buffer.concat(chunks).toString('utf8'),url:r.url,contentType:r.headers.get('content-type')||''};
}
function extract(html,url,source){return new Promise((resolve,reject)=>{
 const w=new Worker(new URL('./extract-worker.mjs',import.meta.url),{workerData:{html,url,source},resourceLimits:{maxOldGenerationSizeMb:256}});
 const timer=setTimeout(()=>{w.terminate();reject(Error('extraction timeout'));},15000);
 w.once('message',v=>{clearTimeout(timer);w.terminate();v.error?reject(Error(v.error)):resolve(v.rows);});
 w.once('error',e=>{clearTimeout(timer);reject(e);});
 w.once('exit',code=>{clearTimeout(timer);if(code!==0)reject(Error('worker exited'));});
});}
function sample(items){
 // Diversify roles rather than fill a page with image-only links.
 const buckets=new Map();for(const r of items){if(r.input.kind==='img')continue;const k=r.input.kind;if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(r);}
 for(const a of buckets.values())a.sort((a,b)=>hash('42'+a.id).localeCompare(hash('42'+b.id)));
 const picked=[];for(let depth=0;picked.length<perHost;depth++){let any=false;for(const a of buckets.values())if(a[depth]){picked.push(a[depth]);any=true;if(picked.length===perHost)break;}if(!any)break;}
 return picked;
}
for(let start=0;start<domains.length&&records.length<target;start+=6){
 const results=await Promise.all(domains.slice(start,start+6).map(async domain=>{
  const url=`https://${domain}/`,entry={domain,url};
  try{
   const robotsURL=new URL('/robots.txt',url).href;let robots='';
   try{robots=(await get(robotsURL,300000)).text;}catch(e){if(!String(e).includes('HTTP 404'))throw Error('robots unavailable: '+e);}
   if(robotsParser(robotsURL,robots).isAllowed(url,UA)===false)throw Error('robots disallow');
   const page=await get(url);
   if(new URL(page.url).hostname.replace(/^www\./,'')!==domain)throw Error('cross-domain redirect');
   if(!page.contentType.includes('html'))throw Error('not HTML');
   const source={captured_at:new Date().toISOString(),html_sha256:hash(page.text),synthetic:false};
   const rows=sample(await extract(page.text,page.url,source));
   if(!rows.length)throw Error('no eligible masked text controls');
   const capture=`pages/${hash(page.url).slice(0,20)}.html.gz`;
   writeFileSync(`${out}/${capture}`,gzipSync(page.text));
   return {entry:{...entry,accepted:true,url:page.url,capture,eligible_selected:rows.length},rows};
  }catch(e){return {entry:{...entry,accepted:false,error:String(e)}};}
 }));
 for(const {entry,rows} of results){
  if(rows&&records.length<target){const selected=rows.slice(0,target-records.length);records.push(...selected);accepted++;state.attempts.push({...entry,selected:selected.length});}
  else state.attempts.push({...entry,accepted:false,...(rows?{error:'target filled'}:{})});
 }
 checkpoint();console.log(`${records.length}/${target} controls; ${accepted} hosts accepted; ${state.attempts.length} attempted`);
}
state.finished_at=new Date().toISOString();checkpoint();
console.log(`Complete: ${records.length} genuine controls; target ${target}; no synthetic fill.`);
