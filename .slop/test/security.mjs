import assert from 'node:assert/strict';
import {test} from 'node:test';
import worker from '../worker.mjs';
import {env} from './local.mjs';
const key='a'.repeat(64);
function request(e,path,{method='GET',cookie='',body,origin=e.ORIGIN,raw=false,headers={}}={}){
 return worker.fetch(new Request(e.ORIGIN+path,{method,headers:{...(method!=='GET'?{origin}:{}),...(cookie?{cookie}:{}),...(body&&!raw?{'content-type':'application/json'}:{}),...headers},...(body!==undefined?{body:raw?body:JSON.stringify(body)}:{})}),e)
}
const call=(e,path,opt)=>request(e,'/slop/api/'+path,opt);
async function signIn(e,k=key,code=e.SLOP_GATE){
 const r=await request(e,'/slop/access',{method:'POST',raw:true,body:new URLSearchParams({code,key:k})});return[r,r.headers.get('set-cookie')?.split(';')[0]]
}
async function partner(e,ownerCookie){
 const r=await call(e,'invites',{method:'POST',cookie:ownerCookie,body:{name:'Partner'}});assert.equal(r.status,201);const invite=(await r.json()).invite;
 const [join,c]=await signIn(e,invite);assert.equal(join.status,200);assert.ok(c);const html=await join.text();const personal=html.match(/<code>([a-f0-9]{64})<\/code>/)[1];assert.notEqual(personal,invite);return{c,personal,invite}
}
test('Anonymous responses, secret fail-closed, and session controls',async()=>{
 const e=env();const r=await request(e,'/slop');assert.equal(r.status,200);assert.match(await r.text(),/Private access/);assert.match(r.headers.get('x-robots-tag'),/noindex/);assert.match(r.headers.get('cache-control'),/no-store/);
 for(const p of ['/slop/app.js','/slop/styles.css','/slop/api/me','/slop/api/assets','/slop/api/records/channel','/','/slopxyz'])assert.equal((await request(e,p)).status,404);
 assert.equal((await request({...e,SLOP_OWNER_KEY:''},'/slop')).status,404);
 assert.equal((await signIn(e,key,'wrong'))[0].status,401);
 const [login,c]=await signIn(e);assert.equal(login.status,303);assert.match(login.headers.get('set-cookie'),/HttpOnly; Secure; SameSite=Lax/);
 assert.equal((await call(e,'me',{cookie:c})).status,200);
 assert.equal((await request(e,'/slop/app.js',{cookie:c})).status,200);
 assert.equal((await call(e,'logout',{method:'POST',cookie:c})).status,200);assert.equal((await call(e,'me',{cookie:c})).status,404)
});
test('Invites are single use; partner workspaces and IDOR isolation',async()=>{
 const e=env(),[,a]=await signIn(e);const {c:b,invite}=await partner(e,a);
 assert.equal((await signIn(e,invite))[0].status,401);
 assert.equal((await call(e,'invites',{method:'POST',cookie:b,body:{name:'Oops'}})).status,404);
 const x=await call(e,'records/partner',{method:'POST',cookie:a,body:{name:'Owner private',status:'Active'}});assert.equal(x.status,201);const item=await x.json();
 assert.deepEqual(await (await call(e,'records/partner',{cookie:b})).json(),[]);
 assert.equal((await call(e,'records/partner/'+item.id,{method:'PUT',cookie:b,body:{name:'Intrusion',status:'Active'}})).status,404);
 assert.equal((await call(e,'records/partner/'+item.id,{method:'DELETE',cookie:b})).status,404);
 assert.equal((await call(e,'records/channel',{method:'POST',cookie:b,body:{name:'Partner channel',platform:'TikTok',handle:'@partner'}})).status,201);
 assert.deepEqual(await (await call(e,'records/channel',{cookie:a})).json(),[]);
 assert.equal((await call(e,'records/partner',{method:'POST',cookie:a,origin:'https://evil.example',body:{name:'CSRF'}})).status,403);
});
test('Media uploads, signatures, ranges, quotas and cross-account restrictions',async()=>{
 const e=env(),[,a]=await signIn(e);const {c:b}=await partner(e,a);
 const file=Uint8Array.from([0,0,0,20,102,116,121,112,105,115,111,109,0,0,0,0,0,0,0,0]);
 const base={name:'example.mp4',mime:'video/mp4',size:file.length,rights:'Original test footage',authorized:true};
 assert.equal((await call(e,'assets',{method:'POST',cookie:a,body:{...base,authorized:false}})).status,400);
 assert.equal((await call(e,'assets',{method:'POST',cookie:a,body:{...base,size:20000000}})).status,400);
 const created=await call(e,'assets',{method:'POST',cookie:a,body:base});assert.equal(created.status,201);const {id}=await created.json();
 assert.equal((await call(e,'assets/'+id+'/file',{cookie:a})).status,404);
 assert.equal((await call(e,'assets/'+id+'/chunk/0',{method:'PUT',cookie:b,raw:true,body:file})).status,404);
 assert.equal((await call(e,'assets/'+id+'/chunk/0',{method:'PUT',cookie:a,raw:true,body:new Uint8Array(file.length)})).status,400);
 assert.equal((await call(e,'assets/'+id+'/finish',{method:'POST',cookie:a})).status,409);
 assert.equal((await call(e,'assets/'+id+'/chunk/0',{method:'PUT',cookie:a,raw:true,body:file})).status,200);
 assert.equal((await call(e,'assets/'+id+'/finish',{method:'POST',cookie:a})).status,200);
 const full=await call(e,'assets/'+id+'/file',{cookie:a});assert.equal(full.status,200);assert.deepEqual(new Uint8Array(await full.arrayBuffer()),file);
 const part=await call(e,'assets/'+id+'/file',{cookie:a,headers:{range:'bytes=4-7'}});assert.equal(part.status,206);assert.equal(new TextDecoder().decode(await part.arrayBuffer()),'ftyp');
 assert.equal((await call(e,'assets/'+id+'/file',{cookie:b})).status,404);
 assert.equal((await call(e,'assets/'+id,{method:'DELETE',cookie:b})).status,404);
 assert.equal((await call(e,'assets/'+id,{method:'DELETE',cookie:a})).status,200);
 assert.equal(e.sql.prepare('SELECT COUNT(*) AS n FROM chunks').get().n,0);
});
test('Input validation, references and disabled OAuth are honest',async()=>{
 const e=env(),[,a]=await signIn(e);assert.equal((await call(e,'oauth/google/start',{method:'POST',cookie:a})).status,503);
 assert.equal((await call(e,'records/channel',{method:'POST',cookie:a,body:{name:'test',platform:'YouTube',handle:'test',url:'javascript:alert(1)'}})).status,400);
 assert.equal((await call(e,'records/post',{method:'POST',cookie:a,body:{title:'test',status:'Published'}})).status,400);
 assert.equal((await call(e,'records/job',{method:'POST',cookie:a,body:{title:'job',format:'clip',rights:'test',brief:'test'}})).status,400);
 assert.equal((await call(e,'records/ledger',{method:'POST',cookie:a,body:{name:'payout',amount_cents:-1,status:'Settled',date:'2026-12-25'}})).status,400);
});
test('Renderer key is scoped, claims are single-consumer and output status is validated',async()=>{
 const e=env(),[,a]=await signIn(e);const {c:b}=await partner(e,a);
 const r=await call(e,'renderer',{method:'POST',cookie:a});assert.equal(r.status,201);const k=(await r.json()).key;
 const auth={authorization:'Bearer '+k};
 assert.equal((await call(e,'agent/next',{method:'POST',headers:{authorization:'Bearer '+'b'.repeat(64)},body:{}})).status,404);
 assert.equal((await call(e,'me',{headers:auth})).status,404);
 const item=await call(e,'records/job',{method:'POST',cookie:a,body:{title:'Demo',format:'carousel',brief:'Original demonstration',slides:'Heading | Body\nSecond | Body',rights:'Original content',status:'Queued'}});assert.equal(item.status,201);
 const j=(await (await call(e,'agent/next',{method:'POST',headers:auth,body:{}})).json());assert.equal(j.job.title,'Demo');assert.equal(j.claim.length,64);
 assert.equal((await (await call(e,'agent/next',{method:'POST',headers:auth,body:{}})).json()).job,null);
 assert.equal((await call(e,'agent/finish',{method:'POST',headers:auth,body:{job_id:j.job.id,claim:j.claim,status:'Ready',outputs:[]}})).status,400);
 assert.equal((await call(e,'agent/finish',{method:'POST',headers:auth,body:{job_id:j.job.id,claim:j.claim,status:'Failed',failure:'Test',outputs:[]}})).status,200);
 assert.equal((await (await call(e,'records/job',{cookie:a})).json())[0].status,'Failed');
 assert.deepEqual(await (await call(e,'records/job',{cookie:b})).json(),[]);
 assert.equal((await call(e,'renderer',{method:'DELETE',cookie:a})).status,200);
 assert.equal((await call(e,'agent/next',{method:'POST',headers:auth,body:{}})).status,404);
});
test('Local catalog and idempotent batch jobs remain account scoped',async()=>{
 const e=env(),[,a]=await signIn(e);const {c:b}=await partner(e,a);
 const k=(await (await call(e,'renderer',{method:'POST',cookie:a})).json()).key,auth={authorization:'Bearer '+k};
 const id='c'.repeat(64),source={id,name:'Original recording.mp4',size:90000000,has_srt:true};
 assert.equal((await call(e,'agent/sources',{method:'POST',headers:auth,body:{sources:[source]}})).status,200);
 assert.equal((await (await call(e,'local-sources',{cookie:a})).json()).length,1);
 assert.deepEqual(await (await call(e,'local-sources',{cookie:b})).json(),[]);
 const req={request_id:'12345678-1234-1234-1234-123456789abc',sources:[{type:'local',id}],authorized:true,settings:{rights:'Original recording',brief:'Original context',caption_mode:'Auto speech',export_mode:'Local only',max_clips:5,clip_seconds:30}};
 assert.equal((await call(e,'batch',{method:'POST',cookie:b,body:req})).status,400);
 assert.equal((await call(e,'batch',{method:'POST',cookie:a,body:{...req,authorized:false}})).status,400);
 assert.equal((await call(e,'batch',{method:'POST',cookie:a,body:{...req,sources:[req.sources[0],req.sources[0]]}})).status,400);
 const first=await call(e,'batch',{method:'POST',cookie:a,body:req});assert.equal(first.status,201,await first.clone().text());const result=await first.json();assert.equal(result.created,1);
 const again=await call(e,'batch',{method:'POST',cookie:a,body:req});assert.equal(again.status,201);assert.equal((await again.json()).created,0);
 assert.equal((await (await call(e,'records/job',{cookie:a})).json()).length,1);
 const j=await (await call(e,'agent/next',{method:'POST',body:{},headers:auth})).json();
 assert.equal(j.job.local_source_id,id);assert.equal(j.job.caption_mode,'Auto speech');
 const output={job_id:j.job.id,claim:j.claim,status:'Local ready',outputs:[],local_count:2,export_folder:j.job.id+'/'+ 'd'.repeat(20),media:[{title:'Clip',duration:30}]};
 assert.equal((await call(e,'agent/finish',{method:'POST',headers:auth,body:{...output,export_folder:'../../wrong'}})).status,400);
 assert.equal((await call(e,'agent/finish',{method:'POST',headers:auth,body:output})).status,200);
 const ready=(await (await call(e,'records/job',{cookie:a})).json())[0];assert.equal(ready.status,'Local ready');assert.equal(ready.local_count,2);
 assert.equal((await call(e,'records/job',{method:'POST',cookie:a,body:{...req.settings,title:'Fake',format:'clip',local_source_id:id,status:'Ready'}})).status,400);
 assert.deepEqual(await (await call(e,'private-uploads',{cookie:b})).json(),[]);
});
test('Private publishing reservations prevent duplicate and uncertain retries',async()=>{
 const e=env(),[,cookie]=await signIn(e);e.GOOGLE_CLIENT_ID='fixture';e.GOOGLE_CLIENT_SECRET='fixture';e.OAUTH_ENCRYPTION_KEY='d'.repeat(64);
 const iv=crypto.getRandomValues(new Uint8Array(12)),link='fixture-link',enc=new TextEncoder();
 const k=await crypto.subtle.importKey('raw',Uint8Array.from(e.OAUTH_ENCRYPTION_KEY.match(/../g),s=>parseInt(s,16)),{name:'AES-GCM'},false,['encrypt']);
 const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(link)},k,enc.encode(JSON.stringify({refresh_token:'fixture'})));
 e.sql.prepare('INSERT INTO oauth_links VALUES(?,?,?,?,?,?,?,?)').run(link,'owner','youtube','fixture-channel','Test channel',Buffer.from(iv).toString('base64'),Buffer.from(ct).toString('base64'),Date.now());
 async function asset(name){
  const bytes=Uint8Array.from([0,0,0,20,102,116,121,112,105,115,111,109,0,0,0,0,0,0,0,0]);
  const r=await call(e,'assets',{method:'POST',cookie,body:{name,mime:'video/mp4',size:bytes.length,rights:'Original fixture',authorized:true}});const {id}=await r.json();
  await call(e,'assets/'+id+'/chunk/0',{method:'PUT',cookie,raw:true,body:bytes});
  await call(e,'assets/'+id+'/finish',{method:'POST',cookie});return id;
 }
 const id=await asset('one.mp4'),second=await asset('two.mp4');
 const prev=globalThis.fetch;let uploads=0;
 globalThis.fetch=async url=>{
  if(String(url).includes('/token'))return Response.json({access_token:'fixture'});
  if(String(url).includes('/upload/')){uploads++;return uploads===1?Response.json({id:'abcdefghijk'}):new Response('quota',{status:429})}
  throw new Error('Unexpected mock request');
 };
 const upload=(id,confirmed=true)=>call(e,'links/'+link+'/private-upload',{method:'POST',cookie,body:{asset_id:id,title:'Original video',description:'Original context',made_for_kids:false,confirm:confirmed}});
 try{
  assert.equal((await upload(id,false)).status,400);
  assert.equal((await upload(id)).status,200);assert.equal(uploads,1);
  const again=await upload(id);assert.equal(again.status,200);assert.equal((await again.json()).existing,true);assert.equal(uploads,1);
  assert.equal((await upload(second)).status,502);assert.equal(uploads,2);
  assert.equal((await upload(second)).status,409);assert.equal(uploads,2);
  const status=await (await call(e,'private-uploads',{cookie})).json();assert.deepEqual(new Set(status.map(x=>x.state)),new Set(['private','uncertain']));
 }finally{globalThis.fetch=prev}
});
