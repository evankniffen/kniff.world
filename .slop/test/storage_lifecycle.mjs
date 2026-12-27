import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import worker from '../worker.mjs';
import {env} from './local.mjs';
const MB=1024*1024,old=()=>Date.now()-180000,hash=x=>createHash('sha256').update(x).digest('hex');
const call=(e,path,{method='GET',cookie='',headers={},body,raw=false}={})=>worker.fetch(new Request(e.ORIGIN+'/slop/api/'+path,{method,headers:{...(method!=='GET'?{origin:e.ORIGIN}:{}),...(cookie?{cookie}:{}),...(body!==undefined&&!raw?{'content-type':'application/json'}:{}),...headers},...(body!==undefined?{body:raw?body:JSON.stringify(body)}:{})}),e);
async function auth(e){
 const r=await worker.fetch(new Request(e.ORIGIN+'/slop/access',{method:'POST',headers:{origin:e.ORIGIN},body:new URLSearchParams({code:e.SLOP_GATE,key:e.SLOP_OWNER_KEY})}),e);
 assert.equal(r.status,303);const cookie=r.headers.get('set-cookie').split(';')[0];
 const k=await call(e,'renderer',{cookie,method:'POST'});assert.equal(k.status,201);
 return {cookie,headers:{authorization:'Bearer '+(await k.json()).key}}
}
function fixtureAsset(e,id,owner,size,name='clip.mp4'){
 e.sql.prepare("INSERT INTO assets VALUES(?,?,?,'video/mp4',?,'Original fixture','ready',?)").run(id,owner,name,size,old());
 e.sql.prepare('INSERT INTO chunks VALUES(?,?,?)').run(id,0,new Uint8Array(12));
}
function extraProtected(e){for(const [i,n] of [16,16,16,8].entries())fixtureAsset(e,'v17-protected-'+i,'owner',n*MB);}
function fixtureJob(e,{owner='owner',key,file='clip.mp4',size=5*MB,proof=true,receipt='',recent=false,pending=false,missing=false,pin=false}){
 const id=hash('job-'+key),asset=hash(owner+':'+id+':'+file),timestamp=old();
 const media=[{asset_id:asset,title:'Original title '+key,file,caption:'Original caption',duration:25,rendition:'Original render'}];
 if(missing)media.push({asset_id:'',title:'Waiting clip',file:'waiting.mp4',caption:'Waiting caption',duration:20});
 const payload={title:key,format:'clip',status:missing?'Local ready':'Ready',stage:missing?'Local ready':'Ready',export_mode:'Cloud and local',local_count:media.length,export_folder:id+'/'+ 'a'.repeat(20),export_fingerprint:proof?'f'.repeat(64):'',rights:'Original fixture',monetization:'none',outputs:[asset],media,storage_wait_bytes:missing?MB:0};
 e.sql.prepare('INSERT INTO records VALUES(?,?,?,?,?,?)').run(id,owner,'job',JSON.stringify(payload),timestamp,timestamp);
 fixtureAsset(e,asset,owner,size,file);
 e.sql.prepare('INSERT INTO render_uploads VALUES(?,?,?,?)').run(asset,id,owner,'b'.repeat(64));
 if(receipt){
  e.sql.prepare('INSERT INTO records VALUES(?,?,?,?,?,?)').run(hash('receipt:'+key),owner,'publication',JSON.stringify({asset_id:asset,provider:'youtube',channel:'first',status:'Uploaded',upload_status:'processed',video_id:'abcDEF123_4',title:'Original title '+key,privacy:'public'}),timestamp,recent?Date.now():timestamp);
 }
 if(pending)e.sql.prepare('INSERT INTO private_uploads VALUES(?,?,?,?,?,?)').run(owner,'second',asset,'uncertain',null,timestamp);
 if(pin)e.sql.prepare('INSERT INTO records VALUES(?,?,?,?,?,?)').run(hash('pin-'+key),owner,'post',JSON.stringify({title:'Draft',status:'Draft',asset_id:asset}),timestamp,timestamp);
 return {id,asset,payload}
}
const exists=(e,id)=>!!e.sql.prepare('SELECT id FROM assets WHERE id=?').get(id);
const job=(e,id)=>JSON.parse(e.sql.prepare('SELECT payload FROM records WHERE id=?').get(id).payload);
async function json(r,status=200){assert.equal(r.status,status,await r.clone().text());return r.json()}

test('Pressure archives only eligible published generated cloud copies; history and protected media survive',async()=>{
 const e=env(),{cookie,headers}=await auth(e);
 const good=fixtureJob(e,{key:'published',size:10*MB,receipt:'yes'});
 const noMaster=fixtureJob(e,{key:'no-master',receipt:'yes',proof:false});
 const draft=fixtureJob(e,{key:'unreviewed'});
 const pending=fixtureJob(e,{key:'uncertain',receipt:'yes',pending:true});
 const pin=fixtureJob(e,{key:'draft-ref',receipt:'yes',pin:true});
 const recent=fixtureJob(e,{key:'just-published',receipt:'yes',recent:true});
 const manual='manual-upload';fixtureAsset(e,manual,'owner',5*MB);extraProtected(e);
 e.sql.prepare('INSERT INTO users VALUES(?,?,?,?,?,?)').run('partner','Partner','member','partner-hash',old(),0);
 const partner=fixtureJob(e,{owner:'partner',key:'other-owner',size:10*MB,receipt:'yes'});
 // Owner 96 MiB, partner 10 MiB. The only safe eviction is the 10 MiB
 // generated review copy already accepted by the provider.
 const status=await json(await call(e,'me',{cookie}));assert.equal(status.storage.used,96*MB);assert.equal(status.storage.reclaimable,10*MB);
 const active=hash('incoming');
 e.sql.prepare('INSERT INTO records VALUES(?,?,?,?,?,?)').run(active,'owner','job',JSON.stringify({title:'New render',format:'promo',status:'Queued',export_mode:'Cloud and local'}),Date.now(),Date.now());
 const claim=await json(await call(e,'agent/next',{method:'POST',headers,body:{renderer_version:16}}));
 assert.equal(claim.job.id,active);assert.equal(claim.storage.available,0);assert.equal(claim.storage.policy,'published-review-copies');
 const after=await json(await call(e,'agent/storage',{method:'POST',headers,body:{job_id:active,claim:claim.claim,bytes:16*MB,slots:1}}));
 assert.equal(after.available,10*MB);assert.equal(exists(e,good.asset),false);
 assert.equal(e.sql.prepare('SELECT COUNT(*) count FROM chunks WHERE asset=?').get(good.asset).count,0);
 for(const id of [noMaster.asset,draft.asset,pending.asset,pin.asset,recent.asset,manual,partner.asset])assert.equal(exists(e,id),true,id);
 const saved=job(e,good.id);assert.equal(saved.status,'Ready');assert.equal(saved.stage,'Published copies archived');assert.deepEqual(saved.outputs,[]);
 assert.equal(saved.media[0].asset_id,'');assert.equal(saved.media[0].archived_asset_id,good.asset);assert.equal(saved.media[0].file,'clip.mp4');assert.equal(saved.media[0].caption,'Original caption');assert.equal(saved.export_fingerprint,'f'.repeat(64));
 const catalog=await json(await call(e,'review-catalog',{cookie}));
 const receipt=catalog.submissions.find(x=>x.asset_id===good.asset);assert.equal(receipt.video_id,'abcDEF123_4');assert.equal(receipt.archived,1);assert.ok(!catalog.items.some(x=>x.asset.id===good.asset));assert.ok(!catalog.submissions.some(x=>x.asset_id===partner.asset));
 const summaries=await json(await call(e,'production',{cookie}));const j=summaries.job.find(x=>x.id===good.id);assert.equal(j.archived_count,1);assert.equal(j.waiting_count,0);
 assert.equal((await call(e,'agent/storage',{method:'POST',headers,body:{job_id:active,claim:'f'.repeat(64),bytes:40*MB,slots:200}})).status,409);
});

test('A completed job reclaims its posted copy and automatically syncs remaining local drafts, then explicitly restores archive by original ID',async()=>{
 const e=env(),{cookie,headers}=await auth(e);
 const original=fixtureJob(e,{key:'partly-synced',size:10*MB,receipt:'yes',missing:true});
 fixtureAsset(e,'protected-one','owner',15*MB);fixtureAsset(e,'protected-two','owner',15*MB);extraProtected(e);
 assert.equal((await json(await call(e,'agent/next',{method:'POST',headers,body:{renderer_version:15}}))).job,null);
 const claim=await json(await call(e,'agent/next',{method:'POST',headers,body:{renderer_version:16}}));
 assert.equal(claim.job.id,original.id);assert.equal(claim.job.review_retry,true);assert.equal(claim.job.restore_archived,false);assert.equal(claim.job.media[0].archived_asset_id,original.asset);
 assert.equal(exists(e,original.asset),false);
 const bytes=Uint8Array.from([0,0,0,20,102,116,121,112,105,115,111,109,0,0,0,0,0,0,0,0]);
 async function reserve(claim,name){
  const r=await json(await call(e,'agent/reserve',{method:'POST',headers,body:{job_id:original.id,claim:claim.claim,name,mime:'video/mp4',size:bytes.length,rights:'Original fixture',fingerprint:'f'.repeat(64),authorized:true}}),201);
  const opts={headers:{...headers,'x-render-claim':claim.claim}};
  await json(await call(e,'agent/assets/'+r.id+'/chunk/0',{...opts,method:'PUT',raw:true,body:bytes}));
  await json(await call(e,'agent/assets/'+r.id+'/finish',{...opts,method:'POST'}));return r.id
 }
 const waiting=await reserve(claim,'waiting.mp4');
 const media=[claim.job.media[0],{...claim.job.media[1],asset_id:waiting,rendition:'Original render'}];
 await json(await call(e,'agent/finish',{method:'POST',headers,body:{job_id:original.id,claim:claim.claim,status:'Ready',outputs:[waiting],local_count:2,export_folder:claim.job.export_folder,export_fingerprint:claim.job.export_fingerprint,media}}));
 let current=job(e,original.id);assert.equal(current.status,'Ready');assert.equal(current.media[0].archived_asset_id,original.asset);assert.equal(current.media[0].asset_id,'');
 // Explicit archive restore uses the original deterministic identity, so all
 // existing publication receipts stay attached to this video.
 const retry=await json(await call(e,'jobs/'+original.id+'/retry-review',{method:'POST',cookie,body:{restore_archived:true}}));assert.equal(retry.review_only,true);
 const restore=await json(await call(e,'agent/next',{method:'POST',headers,body:{renderer_version:16}}));assert.equal(restore.job.restore_archived,true);
 const restored=await reserve(restore,'clip.mp4');assert.equal(restored,original.asset);
 await json(await call(e,'agent/finish',{method:'POST',headers,body:{job_id:original.id,claim:restore.claim,status:'Ready',outputs:[restored,waiting],local_count:2,export_folder:restore.job.export_folder,export_fingerprint:restore.job.export_fingerprint,media:[{...restore.job.media[0],asset_id:restored,rendition:'Original render'},restore.job.media[1]]}}));
 current=job(e,original.id);assert.deepEqual(current.outputs,[restored,waiting]);assert.equal(current.media[0].asset_id,original.asset);
 const cat=await json(await call(e,'review-catalog',{cookie}));assert.equal(cat.submissions.find(x=>x.asset_id===restored).archived,0);assert.equal(cat.submissions.find(x=>x.asset_id===restored).video_id,'abcDEF123_4');
});

test('Automatic restoration skips oversized oldest draft in favor of a smaller viable one, including pre-release storage waits',async()=>{
 const e=env(),{headers}=await auth(e);
 const older=fixtureJob(e,{key:'large-wait',size:15*MB,missing:true});
 const newer=fixtureJob(e,{key:'small-wait',size:15*MB,missing:true});
 const large={...older.payload,storage_wait_bytes:12*MB};
 const small={...newer.payload,failure:'Private storage could not fit 1 output(s). Local master retained.'};delete small.storage_wait_bytes;
 e.sql.prepare('UPDATE records SET payload=?,created=? WHERE id=?').run(JSON.stringify(large),old()-10000,older.id);
 e.sql.prepare('UPDATE records SET payload=? WHERE id=?').run(JSON.stringify(small),newer.id);
 fixtureAsset(e,'protected','owner',8*MB);extraProtected(e);
 const response=await json(await call(e,'agent/next',{method:'POST',headers,body:{renderer_version:16}}));
 assert.equal(response.job.id,newer.id);assert.equal(response.job.review_retry,true);assert.equal(job(e,older.id).status,'Local ready');
});
