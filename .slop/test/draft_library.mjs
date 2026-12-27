import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import worker from '../worker.mjs';
import {env} from './local.mjs';

const MB=1024*1024,hash=x=>createHash('sha256').update(x).digest('hex');
const now=Date.now()-180000;
const bytes=Uint8Array.from([0,0,0,20,102,116,121,112,105,115,111,109,0,0,0,0,0,0,0,0]);
const req=(e,path,{method='GET',cookie='',headers={},body,raw=false}={})=>worker.fetch(new Request(e.ORIGIN+path,{method,headers:{...(method==='GET'?{}:{origin:e.ORIGIN}),...(cookie?{cookie}:{}),...(body!==undefined&&!raw?{'content-type':'application/json'}:{}),...headers},...(body!==undefined?{body:raw?body:JSON.stringify(body)}:{})}),e);
const call=(e,path,opt)=>req(e,'/slop/api/'+path,opt);
async function signIn(e,k){const r=await req(e,'/slop/access',{method:'POST',raw:true,body:new URLSearchParams({code:e.SLOP_GATE,key:k})});assert.ok([200,303].includes(r.status));return r.headers.get('set-cookie').split(';')[0]}
async function json(r,status=200){assert.equal(r.status,status,await r.clone().text());return r.json()}
async function setup(){
 const e=env(),cookie=await signIn(e,e.SLOP_OWNER_KEY);
 const invite=await json(await call(e,'invites',{method:'POST',cookie,body:{name:'Partner'}}),201);
 const partner=await signIn(e,invite.invite);
 const key=await json(await call(e,'renderer',{method:'POST',cookie}),201),headers={authorization:'Bearer '+key.key};
 return {e,cookie,partner,headers}
}
function job(e,title,media,{owner='owner',proof=true,created=now,state='Local ready',mode='Cloud and local'}={}){
 const id=hash(owner+':'+title),asset=file=>hash(owner+':'+id+':'+file);
 const rows=media.map((m,i)=>({...m,title:m.title||title+' '+i,file:m.file||'clip-'+i+'.mp4',asset_id:m.availability==='cloud'?asset(m.file||'clip-'+i+'.mp4'):'',...(m.availability==='archived'?{archived_asset_id:asset(m.file||'clip-'+i+'.mp4')}:{}),duration:12,description:m.description||'Actual text',post_caption:m.description||'Actual text',hashtags:'#topic'}));
 const payload={title,format:'clip',status:state,export_mode:mode,rights:'Own fixture',monetization:'none',local_count:rows.length,export_folder:id+'/'+ 'a'.repeat(20),export_fingerprint:proof?'f'.repeat(64):'',media:rows,outputs:rows.filter(x=>x.asset_id).map(x=>x.asset_id)};
 e.sql.prepare('INSERT INTO records VALUES(?,?,?,?,?,?)').run(id,owner,'job',JSON.stringify(payload),created,created);
 for(const m of rows)if(m.asset_id){e.sql.prepare("INSERT INTO assets VALUES(?,?,?,'video/mp4',?,'Own fixture','ready',?)").run(m.asset_id,owner,m.file,bytes.length,now);e.sql.prepare('INSERT INTO chunks VALUES(?,?,?)').run(m.asset_id,0,bytes);e.sql.prepare('INSERT INTO render_uploads VALUES(?,?,?,?)').run(m.asset_id,id,owner,'e'.repeat(64))}
 return {id,asset,media:rows,payload}
}
test('Persistent draft catalogue: paging, search, receipts, local/archived/cloud/missing, isolation, authenticated JPEG',async()=>{
 const {e,cookie,partner}=await setup(),j=job(e,'Alpha',[{title:'First draft',availability:'cloud'},{title:'Second draft',availability:'archived'},{title:'Third draft',availability:'local'}]);
 const k=job(e,'Missing master',[{title:'No master',availability:'local'}],{proof:false,created:now-2000});
 const partnerID=e.sql.prepare("SELECT id FROM users WHERE role='member'").get().id;
 job(e,'Partner draft',[{availability:'local'}],{owner:partnerID,created:now+100});
 const receipt={asset_id:j.asset('clip-1.mp4'),status:'Uploaded',video_id:'abcDEF123_4',channel:'mine',privacy:'public',upload_status:'processed'};
 e.sql.prepare('INSERT INTO records VALUES(?,?,?,?,?,?)').run(hash('receipt'), 'owner','publication',JSON.stringify(receipt),now,now);
 // Header/footer-bounded JPEG fixture exercises authenticated retrieval.
 const jpeg=Buffer.from([255,216,255,224,...Array(18).fill(0),255,217]).toString('base64');
 const patched={...j.payload,draft_thumbnails:{0:jpeg}};
 e.sql.prepare('UPDATE records SET payload=? WHERE id=?').run(JSON.stringify(patched),j.id);
 const page=await json(await call(e,'drafts?limit=2',{cookie}));
 assert.equal(page.total,4);assert.equal(page.next_offset,2);assert.deepEqual(page.counts,{all:4,cloud:1,local:1,archived:1,missing:1});
 assert.equal(page.storage.limit,96*MB);assert.equal(page.storage.totalLimit,288*MB);
 assert.equal(page.items[0].asset.id,j.asset('clip-0.mp4'));
 assert.equal(page.items[1].availability,'archived');assert.equal(page.items[1].receipts[0].video_id,receipt.video_id);
 const rest=await json(await call(e,'drafts?limit=2&offset=2',{cookie}));assert.equal(rest.next_offset,null);assert.deepEqual(rest.items.map(i=>i.availability),['local','missing']);assert.equal(rest.items[1].can_restore,false);
 assert.equal((await json(await call(e,'drafts?q=third',{cookie}))).total,1);
 assert.equal((await json(await call(e,'drafts?state=archived',{cookie}))).total,1);
 assert.equal((await json(await call(e,'drafts',{cookie:partner}))).total,1);
 assert.equal((await call(e,'drafts',{cookie:''})).status,404);
 const thumb=page.items[0].thumbnail_url;assert.ok(thumb);
 const response=await req(e,thumb,{cookie});assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),'image/jpeg');assert.equal(Buffer.from(await response.arrayBuffer()).toString('base64'),jpeg);
 assert.equal((await req(e,thumb,{cookie:partner})).status,404);
 assert.equal((await req(e,thumb)).status,404);
 const file=await call(e,'assets/'+j.asset('clip-0.mp4')+'/file',{cookie,headers:{range:'bytes=4-7'}});assert.equal(file.status,206);assert.equal(await file.text(),'ftyp');
 assert.equal((await call(e,'assets/'+j.asset('clip-0.mp4')+'/file',{cookie:partner})).status,404);
 assert.equal((await call(e,'drafts?limit=999',{cookie})).status,400);
 assert.equal((await call(e,'jobs/'+k.id+'/restore-clip',{method:'POST',cookie,body:{index:0,id:k.asset('clip-0.mp4')}})).status,409);
});
test('Durable reviewed copy override and exact per-clip restoration do not mutate siblings or approve posts',async()=>{
 const {e,cookie,partner,headers}=await setup();
 const j=job(e,'Local master',[{title:'Published sibling',availability:'archived'},{title:'Paid draft',availability:'local',description:'Own test placement #ad',disclosure:'#ad'},{title:'Other draft',availability:'local'}],{mode:'Local only'});
 const id=j.asset('clip-1.mp4'),path='drafts/'+id;
 const edit={job_id:j.id,index:1,title:'Refined title',description:'Honest disclosure #ad #Topic',paid:true};
 assert.equal((await call(e,path,{method:'PUT',cookie:partner,body:edit})).status,404);
 assert.equal((await call(e,path,{method:'PUT',cookie,body:{...edit,paid:false}})).status,400);
 assert.equal((await call(e,path,{method:'PUT',cookie,body:{...edit,description:'Missing disclosure'}})).status,400);
 assert.equal((await call(e,path,{method:'PUT',cookie,body:{...edit,title:'Broken < title'}})).status,400);
 assert.equal((await json(await call(e,path,{method:'PUT',cookie,body:edit}))).draft.title,edit.title);
 const before=(await json(await call(e,'drafts?q=Refined title',{cookie}))).items[0];
 assert.equal(before.id,id);assert.equal(before.metadata.title,'Paid draft');assert.equal(before.draft.description,edit.description);
 const restore='jobs/'+j.id+'/restore-clip';
 assert.equal((await call(e,restore,{method:'POST',cookie:partner,body:{index:1,id}})).status,404);
 assert.equal((await call(e,restore,{method:'POST',cookie,body:{index:2,id}})).status,404);
 assert.equal((await json(await call(e,restore,{method:'POST',cookie,body:{index:1,id}}))).review_only,true);
 assert.equal((await json(await call(e,'agent/next',{method:'POST',headers,body:{renderer_version:16}}))).job,null);
 const queued=(await json(await call(e,'drafts?q=Refined title',{cookie}))).items[0];assert.equal(queued.restoring,true);
 const {job:claimed,claim}=await json(await call(e,'agent/next',{method:'POST',headers,body:{renderer_version:17}}));
 assert.equal(claimed.review_file,'clip-1.mp4');assert.equal(claimed.review_retry,true);assert.equal(claimed.draft_edits,undefined);
 const reservation=name=>call(e,'agent/reserve',{method:'POST',headers,body:{job_id:j.id,claim,name,mime:'video/mp4',size:bytes.length,rights:'Own',fingerprint:'e'.repeat(64),authorized:true}});
 assert.equal((await reservation('clip-2.mp4')).status,409);
 const a=await json(await reservation('clip-1.mp4'),201);assert.equal(a.id,id);
 const opts={headers:{...headers,'x-render-claim':claim}};
 await json(await call(e,'agent/assets/'+id+'/chunk/0',{...opts,method:'PUT',raw:true,body:bytes}));
 await json(await call(e,'agent/assets/'+id+'/finish',{...opts,method:'POST'}));
 await json(await call(e,'agent/finish',{method:'POST',headers,body:{job_id:j.id,claim,status:'Local ready',outputs:[id],local_count:3,export_folder:claimed.export_folder,export_fingerprint:claimed.export_fingerprint,media:claimed.media.map((m,i)=>({...m,asset_id:i===1?id:'',title:'Must not change original'}))}}));
 const after=(await json(await call(e,'drafts',{cookie}))).items;
 assert.equal(after[0].availability,'archived');assert.equal(after[1].id,id);assert.equal(after[1].availability,'cloud');assert.equal(after[1].metadata.title,'Paid draft');assert.equal(after[1].draft.title,edit.title);assert.equal(after[2].availability,'local');assert.equal(after[1].restoring,false);
 const review=(await json(await call(e,'review-catalog',{cookie}))).items.find(x=>x.asset.id===id);
 assert.equal(review.draft_id,id);assert.equal(review.draft_index,1);assert.equal(review.draft.description,edit.description);assert.equal(review.metadata.title,'Paid draft');
 assert.equal((await call(e,'jobs/'+j.id+'/restore-clip',{method:'POST',cookie,body:{index:1,id}})).status,200);
 assert.equal(e.sql.prepare("SELECT COUNT(*) AS count FROM records WHERE kind='publication'").get().count,0);
});
