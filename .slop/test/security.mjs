import assert from 'node:assert/strict';
import {test} from 'node:test';
import worker from '../worker.mjs';
import {clientScript} from '../client-bundle.mjs';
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
 const e=env();const r=await request(e,'/slop');assert.equal(r.status,200);assert.match(await r.text(),/Private access/);assert.match(r.headers.get('x-robots-tag'),/noindex/);assert.match(r.headers.get('cache-control'),/no-store/);assert.equal(r.headers.get('referrer-policy'),'same-origin');
 for(const p of ['/slop/app.js','/slop/styles.css','/slop/api/me','/slop/api/assets','/slop/api/records/channel','/','/slopxyz'])assert.equal((await request(e,p)).status,404);
 assert.equal((await request({...e,SLOP_OWNER_KEY:''},'/slop')).status,404);
 assert.equal((await signIn(e,key,'wrong'))[0].status,401);
 const [login,c]=await signIn(e);assert.equal(login.status,303);assert.match(login.headers.get('set-cookie'),/HttpOnly; Secure; SameSite=Lax/);
 assert.equal((await call(e,'me',{cookie:c})).status,200);
 const served=await request(e,'/slop/app.js',{cookie:c});assert.equal(served.status,200);assert.equal(await served.text(),clientScript);
 assert.equal((await call(e,'logout',{method:'POST',cookie:c})).status,200);assert.equal((await call(e,'me',{cookie:c})).status,404)
});
test('Login accepts the same-origin browser form and rejects foreign or opaque origins',async()=>{
 const e=env();const body=new URLSearchParams({code:e.SLOP_GATE,key});
 for(const origin of ['null','https://evil.example','https://www.kniff.world']){
  assert.equal((await request(e,'/slop/access',{method:'POST',raw:true,body,origin})).status,403);
 }
 const missing=await worker.fetch(new Request(e.ORIGIN+'/slop/access',{method:'POST',body}),e);
 assert.equal(missing.status,403);
 const good=await request(e,'/slop/access',{method:'POST',raw:true,body,origin:e.ORIGIN});
 assert.equal(good.status,303);assert.match(good.headers.get('set-cookie'),/HttpOnly; Secure/);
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
 const output={job_id:j.job.id,claim:j.claim,status:'Local ready',outputs:[],local_count:2,export_folder:j.job.id+'/'+ 'd'.repeat(20),media:[{title:'Clip',duration:30,score:85,reason:'setup and payoff',framing:'stable face-aware crop'}]};
 assert.equal((await call(e,'agent/finish',{method:'POST',headers:auth,body:{...output,export_folder:'../../wrong'}})).status,400);
 assert.equal((await call(e,'agent/finish',{method:'POST',headers:auth,body:output})).status,200);
 const ready=(await (await call(e,'records/job',{cookie:a})).json())[0];assert.equal(ready.status,'Local ready');assert.equal(ready.local_count,2);assert.equal(ready.media[0].score,85);assert.equal(ready.media[0].reason,'setup and payoff');assert.equal(ready.media[0].framing,'stable face-aware crop');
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
 const id=await asset('one.mp4'),second=await asset('two.mp4'),commercial=await asset('commercial.mp4');
 e.sql.prepare('INSERT INTO records VALUES(?,?,?,?,?,?)').run('fixture-job-disclosure','owner','job',JSON.stringify({title:'Affiliate fixture',format:'clip',status:'Ready',outputs:[commercial],media:[{asset_id:commercial,title:'Original',file:'commercial.mp4',disclosure:'#Ad'}]}),Date.now(),Date.now());

 const prev=globalThis.fetch;let uploads=0;
 globalThis.fetch=async url=>{
  if(String(url).includes('/token'))return Response.json({access_token:'fixture'});
  if(String(url).includes('/upload/')){uploads++;return uploads===1?Response.json({id:'abcdefghijk'}):new Response('quota',{status:429})}
  throw new Error('Unexpected mock request');
 };
 const upload=(id,confirmed=true)=>call(e,'links/'+link+'/private-upload',{method:'POST',cookie,body:{asset_id:id,title:'Original video',description:'Original context',made_for_kids:false,confirm:confirmed}});
 try{
  assert.equal((await upload(id,false)).status,400);
  assert.equal((await upload(commercial)).status,400);assert.equal(uploads,0);
  assert.equal((await upload(id)).status,200);assert.equal(uploads,1);
  const again=await upload(id);assert.equal(again.status,200);assert.equal((await again.json()).existing,true);assert.equal(uploads,1);
  assert.equal((await upload(second)).status,502);assert.equal(uploads,2);
  assert.equal((await upload(second)).status,409);assert.equal(uploads,2);
  const status=await (await call(e,'private-uploads',{cookie})).json();assert.deepEqual(new Set(status.map(x=>x.state)),new Set(['private','uncertain']));
 }finally{globalThis.fetch=prev}
});
test('Lease expiry, replayed claims, cancel, and bounded recovery',async()=>{
 const e=env(),[,a]=await signIn(e);const auth={authorization:'Bearer '+(await (await call(e,'renderer',{method:'POST',cookie:a})).json()).key};
 const c='a'.repeat(64),d='b'.repeat(64);
 const row=await (await call(e,'records/job',{method:'POST',cookie:a,body:{title:'Recoverable',format:'carousel',brief:'Own content',slides:'One | A\nTwo | B',rights:'Original'}})).json();
 const next=claim=>call(e,'agent/next',{method:'POST',body:{claim},headers:auth});
 const j=await (await next(c)).json();assert.equal(j.job.id,row.id);assert.equal(j.job.attempts,1);
 assert.equal((await (await next(c)).json()).job.id,row.id);assert.equal((await (await next(d)).json()).job,null);
 const pulse=await call(e,'agent/heartbeat',{method:'POST',body:{job_id:row.id,claim:c,stage:'Encoding clip 1/2',progress:40,allow_auto:true},headers:auth});assert.equal(pulse.status,200);
 const ws=await (await call(e,'workspace',{cookie:a})).json();assert.equal(ws.device.online,true);assert.equal(ws.job[0].progress,40);assert.equal(ws.job[0].agent_claim,undefined);assert.equal(ws.job[0].brief,undefined);
 e.sql.prepare('UPDATE agent_claims SET created=0 WHERE job=?').run(row.id);
 const renewed=await (await next(d)).json();assert.equal(renewed.job.id,row.id);assert.equal(renewed.job.attempts,2);
 assert.equal((await call(e,'agent/heartbeat',{method:'POST',body:{job_id:row.id,claim:c},headers:auth})).status,409);
 assert.equal((await call(e,'jobs/'+row.id+'/cancel',{method:'POST',cookie:a})).status,200);
 assert.equal((await call(e,'agent/heartbeat',{method:'POST',body:{job_id:row.id,claim:d},headers:auth})).status,409);
 assert.equal((await call(e,'jobs/'+row.id+'/retry',{method:'POST',cookie:a})).status,200);
 for(let i=0;i<3;i++){const x=await (await next(c)).json();assert.equal(x.job.attempts,i+1);e.sql.prepare('UPDATE agent_claims SET created=0 WHERE job=?').run(row.id)}
 assert.equal((await (await next(d)).json()).job,null);
 const done=await (await call(e,'records/job/'+row.id,{cookie:a})).json();assert.equal(done.status,'Failed');
});
test('Resumable renderer and browser uploads, idempotent finish and scoped presets',async()=>{
 const e=env(),[,a]=await signIn(e);const {c:b}=await partner(e,a);
 const key=(await (await call(e,'renderer',{method:'POST',cookie:a})).json()).key,auth={authorization:'Bearer '+key};
 const preset={enabled:true,authorized:true,rights:'Owned',brief:'Original context',caption_mode:'Off',clip_seconds:30,max_clips:3,crop:'Fit',caption_style:'Clean',selection:'Sequential',retain_audio:'Mute',export_mode:'Local only'};
 assert.equal((await call(e,'automation',{method:'PUT',cookie:a,body:{...preset,authorized:false}})).status,400);
 assert.equal((await call(e,'automation',{method:'PUT',cookie:a,body:preset})).status,200);
 assert.equal((await (await call(e,'automation',{cookie:b})).json()).enabled,false);
 assert.equal((await (await call(e,'agent/heartbeat',{method:'POST',headers:auth,body:{allow_auto:false}})).json()).automation.enabled,false);
 assert.equal((await (await call(e,'agent/heartbeat',{method:'POST',headers:auth,body:{allow_auto:true}})).json()).automation.enabled,true);
 const row=await (await call(e,'records/job',{method:'POST',cookie:a,body:{title:'Demo output',format:'carousel',brief:'Own content',slides:'One | A\nTwo | B',rights:'Own image'}})).json();
 const claim='c'.repeat(64),claim2='d'.repeat(64);
 await call(e,'agent/next',{method:'POST',body:{claim},headers:auth});
 const data=Uint8Array.from([0,0,0,20,102,116,121,112,105,115,111,109,0,0,0,0,0,0,0,0]);
 const fingerprint=Buffer.from(await crypto.subtle.digest('SHA-256',data)).toString('hex');
 const base={job_id:row.id,claim,name:'clip.mp4',size:data.length,mime:'video/mp4',rights:'Own footage',fingerprint,authorized:true};
 const re=await call(e,'agent/reserve',{method:'POST',headers:auth,body:base});assert.equal(re.status,201,await re.clone().text());const reserved=await re.json();
 const aid=reserved.id;
 assert.equal((await call(e,'agent/assets/'+aid+'/chunk/0',{method:'PUT',headers:auth,raw:true,body:data})).status,409);
 assert.equal((await call(e,'assets/'+aid+'/chunk/0',{method:'PUT',cookie:a,raw:true,body:data})).status,409);
 assert.equal((await call(e,'agent/assets/'+aid+'/chunk/0',{method:'PUT',headers:{...auth,'x-render-claim':claim},raw:true,body:data})).status,200);
 e.sql.prepare('UPDATE agent_claims SET created=0 WHERE job=?').run(row.id);
 assert.equal((await (await call(e,'agent/next',{method:'POST',body:{claim:claim2},headers:auth})).json()).job.id,row.id);
 const resume=await (await call(e,'agent/reserve',{method:'POST',headers:auth,body:{...base,claim:claim2}})).json();assert.equal(resume.id,aid);assert.deepEqual(resume.present,[0]);
 assert.equal((await call(e,'agent/reserve',{method:'POST',headers:auth,body:{...base,claim:claim2,fingerprint:'e'.repeat(64)}})).status,409);
 assert.equal((await call(e,'agent/assets/'+aid+'/finish',{method:'POST',headers:{...auth,'x-render-claim':claim},body:{}})).status,409);
 assert.equal((await call(e,'agent/assets/'+aid+'/finish',{method:'POST',headers:{...auth,'x-render-claim':claim2},body:{}})).status,200);
 const finish={job_id:row.id,claim:claim2,status:'Ready',outputs:[aid],media:[{asset_id:aid,title:'Original clip',duration:10}]};
 assert.equal((await call(e,'agent/finish',{method:'POST',headers:auth,body:finish})).status,200);
 const replay=await call(e,'agent/finish',{method:'POST',headers:auth,body:finish});assert.equal(replay.status,200);assert.equal((await replay.json()).replayed,true);
 assert.equal((await (await call(e,'media-metadata',{method:'POST',cookie:a,body:{ids:[aid]}})).json())[0].title,'Original clip');
 assert.deepEqual(await (await call(e,'media-metadata',{method:'POST',cookie:b,body:{ids:[aid]}})).json(),[]);
 const browser={name:'browser.mp4',mime:'video/mp4',size:data.length,rights:'Owned',authorized:true,upload_id:'12345678-1234-1234-1234-123456789abc'};
 const br=await (await call(e,'assets',{method:'POST',cookie:a,body:browser})).json();
 assert.equal((await call(e,'assets/'+br.id+'/chunk/0',{method:'PUT',cookie:a,raw:true,body:data})).status,200);
 const again=await (await call(e,'assets',{method:'POST',cookie:a,body:browser})).json();assert.equal(again.id,br.id);assert.deepEqual(again.present,[0]);
 assert.equal((await call(e,'assets/'+br.id+'/finish',{method:'POST',cookie:a,body:{}})).status,200);
 assert.equal((await call(e,'assets/'+br.id+'/finish',{method:'POST',cookie:a,body:{}})).status,200);
 const final=await (await call(e,'assets',{method:'POST',cookie:a,body:browser})).json();assert.equal(final.state,'ready');
 assert.equal(e.sql.prepare('SELECT COUNT(*) n FROM assets').get().n,2);
});
test('Large production queue returns compact summaries and an unchanged revision',async()=>{
 const e=env(),[,cookie]=await signIn(e);
 const insert=e.sql.prepare("INSERT INTO records VALUES(?,'owner','job',?,?,?)");
 for(let i=0;i<1000;i++)insert.run('fixture-'+i,JSON.stringify({title:'Job '+i,format:'clip',status:'Queued',brief:'a'.repeat(6000),rights:'b'.repeat(1800),slides:'c'.repeat(6000)}),i,i);
 const start=performance.now();const r=await call(e,'production',{cookie}),body=await r.text(),elapsed=performance.now()-start;
 assert.equal(r.status,200);assert.equal(JSON.parse(body).job.length,1000);assert.ok(body.length<600000);assert.ok(!body.includes('a'.repeat(100)));
 const rev=JSON.parse(body).revision;const unchanged=await call(e,'production?rev='+rev,{cookie});assert.equal(unchanged.status,200);assert.equal((await unchanged.json()).unchanged,true);
 console.log('1000-job summary:',body.length,'bytes;',elapsed.toFixed(1),'ms local adapter (not hosted latency).')
});

test('Owner URL intake canonicalizes video links, deduplicates settings, and protects old renderers',async()=>{
 const e=env(),[,a]=await signIn(e);const {c:b}=await partner(e,a);
 const url='https://youtu.be/aBcDEf123_4?si=abc',body={url,settings:{clip_seconds:20,max_clips:3}};
 assert.equal((await call(e,'url-clips',{method:'POST',cookie:b,body})).status,404);
 for(const invalid of ['https://evil.test/watch?v=aBcDEf123_4','https://youtube.com.evil.test/watch?v=aBcDEf123_4','https://www.youtube.com/playlist?list=foo','https://evil@youtube.com/watch?v=aBcDEf123_4','https://youtube.com/watch?v=aBcDEf123_4&v=abcdefghijk','file:///etc/passwd']){
  assert.equal((await call(e,'url-clips',{method:'POST',cookie:a,body:{...body,url:invalid}})).status,400,invalid);
 }
 const r=await call(e,'url-clips',{method:'POST',cookie:a,body});assert.equal(r.status,201,await r.clone().text());const j=await r.json();
 assert.equal(j.created,true);assert.equal(j.item.youtube_url,'https://www.youtube.com/watch?v=aBcDEf123_4');
 for(const other of ['https://www.youtube.com/watch?v=aBcDEf123_4&t=60','https://m.youtube.com/shorts/aBcDEf123_4','https://youtube.com/live/aBcDEf123_4','https://www.youtube-nocookie.com/embed/aBcDEf123_4']){
  const r2=await call(e,'url-clips',{method:'POST',cookie:a,body:{...body,url:other}});assert.equal(r2.status,201);const same=await r2.json();assert.equal(same.created,false);assert.equal(same.item.id,j.item.id);
 }
 const key=(await (await call(e,'renderer',{method:'POST',cookie:a})).json()).key,headers={authorization:'Bearer '+key};
 assert.equal((await (await call(e,'agent/next',{method:'POST',headers,body:{}})).json()).job,null);
 assert.equal((await call(e,'agent/heartbeat',{method:'POST',headers,body:{allow_auto:true,allow_url:true}})).status,200);
 const dev=await (await call(e,'renderer',{cookie:a})).json();assert.equal(dev.allow_url,true);assert.equal(dev.allow_auto,true);
 assert.equal((await call(e,'automation',{method:'PUT',cookie:a,body:{enabled:false}})).status,200);
 assert.equal((await (await call(e,'renderer',{cookie:a})).json()).allow_url,true);
 assert.equal((await call(e,'agent/heartbeat',{method:'POST',headers,body:{allow_auto:true}})).status,200);
 assert.equal((await (await call(e,'renderer',{cookie:a})).json()).allow_url,false);
 assert.equal((await (await call(e,'agent/next',{method:'POST',headers,body:{accept_url:true}})).json()).job,null);
 const claimed=await (await call(e,'agent/next',{method:'POST',headers,body:{accept_url:true,renderer_version:8}})).json();
 assert.equal(claimed.job.id,j.item.id);assert.equal(claimed.job.retain_audio,'Retain authorized audio');
 const out={job_id:j.item.id,claim:claimed.claim,status:'Local ready',outputs:[],local_count:1,export_folder:j.item.id+'/'+'d'.repeat(20),source_title:'Original educational recording',media:[{title:'Useful moment',description:'An original example.',hashtags:'#Shorts #example',post_caption:'An original example.\n\n#Shorts #example',file:'clip-01.mp4',duration:20}]};
 assert.equal((await call(e,'agent/finish',{method:'POST',headers,body:out})).status,200);
 const result=await (await call(e,'records/job/'+j.item.id,{cookie:a})).json();
 assert.equal(result.title,out.source_title);assert.equal(result.media[0].post_caption,out.media[0].post_caption);assert.equal(result.media[0].hashtags,'#Shorts #example');
 assert.equal((await call(e,'records/job/'+j.item.id,{cookie:b})).status,404);
});

test('Reviewed publishing: actual visibility, duplicate prevention, uncertain receipt',async()=>{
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
 e.sql.prepare('INSERT INTO records VALUES(?,?,?,?,?,?)').run('fixture-job-disclosure','owner','job',JSON.stringify({title:'Affiliate fixture',format:'clip',status:'Ready',outputs:[id],media:[{asset_id:id,title:'Original',file:'one.mp4',disclosure:'#Ad'}]}),Date.now(),Date.now());

 const prev=globalThis.fetch;let uploads=0;
 globalThis.fetch=async (url,opts)=>{
  if(String(url).includes('/token'))return Response.json({access_token:'fixture'});
  if(String(url).includes('/upload/')){
   uploads++;const body=await opts.body.text();assert.match(body,/"privacyStatus":"public"/);assert.match(body,/"hasPaidProductPlacement":true/);assert.match(body,/"tags":\["Original Topic"\]/);
   return uploads===1?Response.json({id:'abcdefghijk',snippet:{channelId:'fixture-channel'},status:{privacyStatus:'private',uploadStatus:'uploaded'}}):new Response('quota',{status:429});
  }
  throw new Error('Unexpected mock request');
 };
 const upload=(id,confirmed=true)=>call(e,'links/'+link+'/reviewed-publish',{method:'POST',cookie,body:{asset_id:id,title:'Original video',description:'Original context\n#Ad #Shorts #OriginalTopic #originaltopic',made_for_kids:false,paid_promotion:true,privacy:'public',confirm:confirmed}});
 try{
  assert.equal((await upload(id,false)).status,400);assert.equal(uploads,0);
  assert.equal((await call(e,'links/'+link+'/reviewed-publish',{method:'POST',cookie,body:{asset_id:id,title:'Original',description:'Missing disclosure',made_for_kids:false,paid_promotion:true,privacy:'private',confirm:true}})).status,400);
  assert.equal((await call(e,'links/'+link+'/reviewed-publish',{method:'POST',cookie,body:{asset_id:id,title:'Original',description:'#Ad',made_for_kids:false,paid_promotion:false,privacy:'private',confirm:true}})).status,400);
  assert.equal(uploads,0);
  assert.equal((await call(e,'links/'+link+'/reviewed-publish',{method:'POST',cookie,body:{asset_id:id,title:'Invalid < title',description:'#Ad',made_for_kids:false,paid_promotion:true,privacy:'private',confirm:true}})).status,400);
  assert.equal(uploads,0);

  // A campaign-linked asset must obey live recorded brief rules in both publish paths.
  const campaign='fixture-campaign-approval';
  const changeCampaign=(payload)=>e.sql.prepare("UPDATE records SET payload=? WHERE id=?").run(JSON.stringify(payload),campaign);
  e.sql.prepare('INSERT INTO records VALUES(?,?,?,?,?,?)').run(campaign,'owner','campaign',JSON.stringify({name:'Sponsor fixture',status:'Active',rights:'Original authorized fixture',preapproval:'Unknown'}),Date.now(),Date.now());
  e.sql.prepare("UPDATE records SET payload=json_set(payload,'$.campaign_id',?) WHERE id='fixture-job-disclosure'").run(campaign);
  assert.equal((await upload(id)).status,400);
  assert.equal((await call(e,'links/'+link+'/private-upload',{method:'POST',cookie,body:{asset_id:id,title:'Original',description:'#Ad',made_for_kids:false,confirm:true}})).status,400);
  const active={name:'Sponsor fixture',status:'Active',rights:'Original authorized fixture',preapproval:'Required',preapproval_evidence:'Fixture brief requires preapproval'};
  changeCampaign({...active,status:'Paused'});assert.equal((await upload(id)).status,400);
  changeCampaign({...active,preapproval_evidence:''});assert.equal((await upload(id)).status,400);
  changeCampaign(active);assert.equal((await upload(id)).status,400);
  assert.equal(uploads,0);
  const approveBody={asset_id:id,title:'Original video',description:'Original context\n#Ad #Shorts #OriginalTopic #originaltopic',made_for_kids:false,paid_promotion:true,privacy:'public',confirm:true,campaign_preapproval_ref:'Mock sponsor approval receipt 123.'};
  const ok=await call(e,'links/'+link+'/reviewed-publish',{method:'POST',cookie,body:approveBody});assert.equal(ok.status,201,await ok.clone().text());const receipt=(await ok.json()).publication;
  assert.deepEqual(receipt.campaign_ids,[campaign]);assert.equal(receipt.campaign_preapproval_ref,approveBody.campaign_preapproval_ref);
  assert.equal(receipt.requested_privacy,'public');assert.equal(receipt.privacy,'private');assert.equal(receipt.status,'Uploaded');
  assert.equal(uploads,1);const again=await upload(id);assert.equal(again.status,200);assert.equal((await again.json()).existing,true);assert.equal(uploads,1);
  assert.equal((await upload(second)).status,502);assert.equal((await upload(second)).status,409);assert.equal(uploads,2);
  const history=await (await call(e,'publications',{cookie})).json();assert.deepEqual(new Set(history.map(x=>x.status)),new Set(['Uploaded','Needs check']));
  const workspace=await (await call(e,'workspace',{cookie})).json();assert.equal(workspace.publications.length,2);
  const catalog=await (await call(e,'review-catalog',{cookie})).json();
  assert.equal(catalog.remaining,8);assert.deepEqual(new Set(catalog.submissions.map(x=>x.status)),new Set(['Uploaded','Needs check']));assert.ok(catalog.submissions.every(x=>x.channel==='fixture-channel'));

 }finally{globalThis.fetch=prev}
});
test('Windows update is authenticated and old URL renderers cannot claim upgraded jobs',async()=>{
 const e=env(),[,a]=await signIn(e);
 assert.equal((await call(e,'renderer-update')).status,404);
 const d=await call(e,'renderer-update',{cookie:a});
 assert.equal(d.status,200);assert.match(d.headers.get('content-disposition'),/attachment; filename="SLOP_Update_22.cmd"/);
 const payload=await d.text();assert.match(payload,/::SLOP_DATA_BEGIN/);assert.ok(payload.length>10000);
 const key=(await (await call(e,'renderer',{method:'POST',cookie:a})).json()).key,headers={authorization:'Bearer '+key};
 await call(e,'agent/heartbeat',{method:'POST',headers,body:{allow_url:true,renderer_version:8}});
 assert.equal((await (await call(e,'renderer',{cookie:a})).json()).renderer_version,8);
 await call(e,'automation',{method:'PUT',cookie:a,body:{enabled:false}});
 assert.equal((await (await call(e,'renderer',{cookie:a})).json()).renderer_version,8);
 const job=await (await call(e,'url-clips',{method:'POST',cookie:a,body:{url:'https://youtu.be/aBcDEf123_4'}})).json();
 assert.equal((await (await call(e,'agent/next',{method:'POST',headers,body:{accept_url:true}})).json()).job,null);
 assert.equal((await (await call(e,'agent/next',{method:'POST',headers,body:{accept_url:true,renderer_version:8}})).json()).job.id,job.item.id);
});
test('Owner OAuth configuration is encrypted, private and uses official redirect',async()=>{
 const e=env(),[,a]=await signIn(e);const {c:b}=await partner(e,a);
 e.OAUTH_ENCRYPTION_KEY='d'.repeat(64);
 const testClient='example-fixture.apps.googleusercontent.com',testSecret='fixture-secret-not-real';
 const body={client_id:testClient,client_secret:testSecret};
 assert.equal((await call(e,'integrations/google',{cookie:b})).status,404);
 assert.equal((await call(e,'integrations/google',{method:'POST',cookie:b,body})).status,404);
 assert.equal((await call(e,'integrations/google',{method:'POST',cookie:a,origin:'https://wrong.example',body})).status,403);
 assert.equal((await call(e,'integrations/google',{method:'POST',cookie:a,body:{client_id:'wrong',client_secret:testSecret}})).status,400);
 const r=await call(e,'integrations/google',{method:'POST',cookie:a,body});assert.equal(r.status,200,await r.clone().text());
 const raw=e.sql.prepare("SELECT payload FROM records WHERE kind='oauth_app'").get().payload;
 assert.doesNotMatch(raw,/fixture-secret|example-fixture/);assert.ok(JSON.parse(raw).ciphertext);
 const status=await (await call(e,'integrations/google',{cookie:a})).json();
 assert.equal(status.configured,true);assert.equal(status.encryption_ready,true);
 assert.equal(status.redirect_uri,e.ORIGIN+'/slop/oauth/google/callback');assert.doesNotMatch(JSON.stringify(status),/fixture-secret|example-fixture/);
 const ws=await (await call(e,'workspace',{cookie:a})).json();assert.equal(ws.me.youtube,true);assert.doesNotMatch(JSON.stringify(ws),/fixture-secret|example-fixture|ciphertext/);
 assert.equal((await call(e,'records/oauth_app/slop-google-oauth-app',{cookie:a})).status,404);
 const start=await call(e,'oauth/google/start',{method:'POST',cookie:a});assert.equal(start.status,200);
 const auth=new URL((await start.json()).url);assert.equal(auth.origin,'https://accounts.google.com');assert.equal(auth.searchParams.get('client_id'),testClient);assert.equal(auth.searchParams.get('redirect_uri'),status.redirect_uri);assert.equal(auth.searchParams.get('code_challenge_method'),'S256');assert.doesNotMatch(auth.href,/fixture-secret/);
 assert.equal((await call(e,'integrations/google',{method:'POST',cookie:a,body})).status,409);
});

test('Review catalog is private, quota-aware, and restores verified local outputs only',async()=>{
 const e=env(),[,a]=await signIn(e);const {c:b}=await partner(e,a);
 const file=Uint8Array.from([0,0,0,20,102,116,121,112,105,115,111,109,0,0,0,0,0,0,0,0]);
 async function asset(name){
  const r=await call(e,'assets',{method:'POST',cookie:a,body:{name,mime:'video/mp4',size:file.length,rights:'Original fixture',authorized:true}});
  assert.equal(r.status,201);const {id}=await r.json();
  assert.equal((await call(e,'assets/'+id+'/chunk/0',{method:'PUT',cookie:a,raw:true,body:file})).status,200);
  assert.equal((await call(e,'assets/'+id+'/finish',{method:'POST',cookie:a})).status,200);return id;
 }
 const source=await asset('Source recording.mp4'),existing=await asset('First clip.mp4'),second=await asset('Second clip.mp4');
 const headers={authorization:'Bearer '+(await (await call(e,'renderer',{method:'POST',cookie:a})).json()).key};
 const r=await call(e,'records/job',{method:'POST',cookie:a,body:{title:'Fixture',format:'clip',source_id:source,rights:'Original fixture',brief:'Test',status:'Queued',retain_audio:'Mute'}});
 assert.equal(r.status,201,await r.clone().text());const j=await r.json();
 const first=await (await call(e,'agent/next',{method:'POST',headers,body:{renderer_version:10}})).json();assert.equal(first.job.id,j.id);
 const folder=j.id+'/'+'d'.repeat(20),fingerprint='e'.repeat(64),media=[{asset_id:existing,title:'First cut',file:'clip-01.mp4',duration:20,description:'Real description',hashtags:'#Shorts'},{asset_id:'',title:'Second cut',file:'clip-02.mp4',duration:20}];
 const reservation=await call(e,'agent/reserve',{method:'POST',headers,body:{job_id:j.id,claim:first.claim,name:'unfinished.mp4',mime:'video/mp4',size:1024,rights:'Fixture',fingerprint:'f'.repeat(64),authorized:true}});
 assert.equal(reservation.status,201);const incomplete=(await reservation.json()).id;
 const finish={job_id:j.id,claim:first.claim,status:'Local ready',outputs:[existing],media,local_count:2,export_folder:folder,export_fingerprint:fingerprint};
 assert.equal((await call(e,'agent/finish',{method:'POST',headers,body:finish})).status,200);
 let cat=await (await call(e,'review-catalog',{cookie:a})).json();
 assert.equal(cat.remaining,10);assert.equal(cat.items.find(x=>x.asset.id===existing).generated,true);assert.equal(cat.items.find(x=>x.asset.id===existing).metadata.description,'Real description');
 assert.equal(cat.items.find(x=>x.asset.id===source).generated,false);
 assert.deepEqual((await (await call(e,'review-catalog',{cookie:b})).json()).items,[]);
 assert.equal((await call(e,'review-catalog')).status,404);
 assert.equal((await call(e,'jobs/'+j.id+'/retry-review',{method:'POST',cookie:b})).status,404);
 const retry=await call(e,'jobs/'+j.id+'/retry-review',{method:'POST',cookie:a});assert.equal(retry.status,200,await retry.clone().text());assert.equal((await retry.json()).review_only,true);
 assert.equal(e.sql.prepare('SELECT COUNT(*) AS n FROM assets WHERE id=?').get(incomplete).n,0);
 assert.equal((await (await call(e,'agent/next',{method:'POST',headers,body:{renderer_version:9}})).json()).job,null);
 assert.equal((await call(e,'assets/'+existing,{method:'DELETE',cookie:a})).status,409);
 const claim=await (await call(e,'agent/next',{method:'POST',headers,body:{renderer_version:10}})).json();
 assert.equal(claim.job.review_retry,true);assert.equal(claim.job.export_fingerprint,fingerprint);assert.deepEqual(claim.review_ready,[existing]);assert.equal(claim.job.media[0].asset_id,existing);
 const done={...finish,claim:claim.claim,status:'Ready',outputs:[existing,second],media:[media[0],{...media[1],asset_id:second}]};
 assert.equal((await call(e,'agent/finish',{method:'POST',headers,body:{...done,export_fingerprint:'f'.repeat(64)}})).status,409);
 assert.equal((await call(e,'agent/finish',{method:'POST',headers,body:done})).status,200);
 const final=await (await call(e,'records/job/'+j.id,{cookie:a})).json();assert.equal(final.status,'Ready');assert.equal(final.review_retry,undefined);assert.deepEqual(final.outputs,[existing,second]);
 assert.equal((await call(e,'assets/'+second,{method:'DELETE',cookie:a})).status,200);
 const trimmed=await (await call(e,'records/job/'+j.id,{cookie:a})).json();assert.equal(trimmed.status,'Local ready');assert.deepEqual(trimmed.outputs,[existing]);assert.equal(trimmed.media[1].asset_id,'');assert.equal(trimmed.media[1].file,'clip-02.mp4');assert.equal(trimmed.export_fingerprint,fingerprint);
 assert.equal((await call(e,'jobs/'+j.id+'/retry-review',{method:'POST',cookie:a})).status,200);
 const bad=await (await call(e,'agent/next',{method:'POST',headers,body:{renderer_version:10}})).json();
 assert.equal((await call(e,'agent/finish',{method:'POST',headers,body:{job_id:j.id,claim:bad.claim,status:'Failed',outputs:[],failure:'Local file moved'}})).status,200);
 const saved=await (await call(e,'records/job/'+j.id,{cookie:a})).json();assert.equal(saved.status,'Local ready');assert.deepEqual(saved.outputs,[existing]);assert.equal(saved.export_folder,folder);assert.equal(saved.media.length,2);assert.equal(saved.failure,'Local file moved');
 assert.equal((await call(e,'jobs/'+j.id+'/retry-review',{method:'POST',cookie:a})).status,200);
 assert.equal((await call(e,'jobs/'+j.id+'/cancel',{method:'POST',cookie:a})).status,200);
 assert.equal((await (await call(e,'records/job/'+j.id,{cookie:a})).json()).status,'Local ready');
});


test('Known PyAV audio incompatibility retries wait for the fixed renderer',async()=>{
 const e=env(),[,a]=await signIn(e);
 const headers={authorization:'Bearer '+(await (await call(e,'renderer',{method:'POST',cookie:a})).json()).key};
 const j=(await (await call(e,'url-clips',{method:'POST',cookie:a,body:{url:'https://youtu.be/aBcDEf123_4'}})).json()).item;
 const claim=await (await call(e,'agent/next',{method:'POST',headers,body:{accept_url:true,renderer_version:9}})).json();
 assert.equal(claim.job.id,j.id);
 assert.equal((await call(e,'agent/finish',{method:'POST',headers,body:{job_id:j.id,claim:claim.claim,status:'Failed',outputs:[],failure:"open() got an unexpected keyword argument 'metadata_errors'"}})).status,200);
 assert.equal((await call(e,'jobs/'+j.id+'/retry-review',{method:'POST',cookie:a})).status,200);
 const waiting=await (await call(e,'records/job/'+j.id,{cookie:a})).json();assert.equal(waiting.required_renderer_version,11);assert.match(waiting.stage,/v11/);
 for(const version of [8,9,10])assert.equal((await (await call(e,'agent/next',{method:'POST',headers,body:{accept_url:true,renderer_version:version}})).json()).job,null);
 assert.equal((await (await call(e,'agent/next',{method:'POST',headers,body:{accept_url:true,renderer_version:11}})).json()).job.id,j.id);
});

test('Platform presets are deterministic, private, V12-gated and re-cut preserves original',async()=>{
 const e=env(),[,a]=await signIn(e);const {c:b}=await partner(e,a);
 const headers={authorization:'Bearer '+(await (await call(e,'renderer',{method:'POST',cookie:a})).json()).key};
 const url='https://youtu.be/aBcDEf123_4';
 const create=async profile=>call(e,'url-clips',{method:'POST',cookie:a,body:{url,settings:{clip_profile:profile}}});
 assert.equal((await create('Unknown')).status,400);
 const r=await create('TikTok');assert.equal(r.status,201,await r.clone().text());
 const {item:j,created}=await r.json();assert.equal(created,true);assert.equal(j.clip_profile,'TikTok');assert.equal(j.clip_seconds,25);assert.equal(j.caption_style,'Native');assert.equal(j.required_renderer_version,12);
 assert.equal((await (await create('TikTok')).json()).created,false);
 const q=await (await call(e,'agent/next',{method:'POST',headers,body:{accept_url:true,renderer_version:11}})).json();assert.equal(q.job,null);
 const claim=await (await call(e,'agent/next',{method:'POST',headers,body:{accept_url:true,renderer_version:12}})).json();assert.equal(claim.job.id,j.id);
 const finish={job_id:j.id,claim:claim.claim,status:'Local ready',outputs:[],local_count:1,export_folder:j.id+'/'+'e'.repeat(20),media:[{title:'Actual quote',duration:25,clip_profile:'TikTok',hook:'Actual quote',edit_notes:'Safe-zone caption and grade'}]};
 assert.equal((await call(e,'agent/finish',{method:'POST',headers,body:finish})).status,200);
 const recut=async(cookie,profile)=>call(e,'jobs/'+j.id+'/recut',{method:'POST',cookie,body:{clip_profile:profile}});
 assert.equal((await recut(b,'Instagram Reels')).status,404);
 const again=await recut(a,'Instagram Reels');assert.equal(again.status,201,await again.clone().text());
 const {item:fresh,created:newCut}=await again.json();assert.equal(newCut,true);assert.notEqual(fresh.id,j.id);assert.equal(fresh.recut_of,j.id);assert.equal(fresh.youtube_url,j.youtube_url);assert.equal(fresh.rights,j.rights);assert.equal(fresh.clip_seconds,28);assert.equal(fresh.clip_profile,'Instagram Reels');assert.equal(fresh.required_renderer_version,12);
 assert.equal((await (await recut(a,'Instagram Reels')).json()).created,false);
 const original=await (await call(e,'records/job/'+j.id,{cookie:a})).json();assert.equal(original.status,'Local ready');assert.equal(original.media[0].hook,'Actual quote');assert.equal(original.media[0].edit_notes,'Safe-zone caption and grade');
 const snap=await (await create('Snapchat Spotlight')).json();assert.equal(snap.item.clip_seconds,35);assert.notEqual(snap.item.id,j.id);
});

test('V22 scene and editorial jobs, rich review data, safe focused recuts',async()=>{
 const e=env(),[,a]=await signIn(e);const {c:b}=await partner(e,a);
 const headers={authorization:'Bearer '+(await (await call(e,'renderer',{method:'POST',cookie:a})).json()).key};
 const url='https://youtu.be/aBcDEf123_4',settings={clip_profile:'YouTube Shorts',clip_strategy:'Best moments',crop:'Adaptive scene',max_clips:5};
 assert.equal((await call(e,'url-clips',{method:'POST',cookie:a,body:{url,settings:{...settings,clip_strategy:'Invalid'}}})).status,400);
 const {item:j}=await (await call(e,'url-clips',{method:'POST',cookie:a,body:{url,settings}})).json();
 assert.equal(j.required_renderer_version,22);assert.equal(j.clip_seconds,90);
 assert.equal(j.crop,'Adaptive scene');
 assert.equal((await (await call(e,'agent/next',{method:'POST',headers,body:{accept_url:true,renderer_version:12}})).json()).job,null);
 assert.equal((await (await call(e,'agent/next',{method:'POST',headers,body:{accept_url:true,renderer_version:13}})).json()).job,null);
 assert.equal((await (await call(e,'agent/next',{method:'POST',headers,body:{accept_url:true,renderer_version:14}})).json()).job,null);
 assert.equal((await (await call(e,'agent/next',{method:'POST',headers,body:{accept_url:true,renderer_version:15}})).json()).job,null);
 assert.equal((await (await call(e,'agent/next',{method:'POST',headers,body:{accept_url:true,renderer_version:16}})).json()).job,null);
 assert.equal((await (await call(e,'agent/next',{method:'POST',headers,body:{accept_url:true,renderer_version:17}})).json()).job,null);
 assert.equal((await (await call(e,'agent/next',{method:'POST',headers,body:{accept_url:true,renderer_version:18}})).json()).job,null);
 assert.equal((await (await call(e,'agent/next',{method:'POST',headers,body:{accept_url:true,renderer_version:20}})).json()).job,null);
 assert.equal((await (await call(e,'agent/next',{method:'POST',headers,body:{accept_url:true,renderer_version:21}})).json()).job,null);
 const c=await (await call(e,'agent/next',{method:'POST',headers,body:{accept_url:true,renderer_version:22}})).json();assert.equal(c.job.id,j.id);
 const clip={title:'A complete moment',duration:20,source_start:42,source_end:62,clip_strategy:'Best moments',editorial_version:22,beat_timeline:[{at:4.2,kind:'comic'},{at:12,kind:'content'},{at:9,kind:'comic'},{at:25,kind:'comic'},{at:16,kind:'invalid'}],boundary_confidence:88,quality_flags:['coarse_caption_boundaries','parody_or_sketch','visual_return_detected',42],signals:{hook:80,payoff:90,coherence:75,pacing:83,boundary:88,comedy:93,context:94,timing:86,bogus:100},shot_plan:[{start:0,end:8,mode:'speaker',reason:'face'},{start:8,end:20,mode:'context',reason:'scene'},{start:20,end:40,mode:'invalid'}]};
 assert.equal((await call(e,'agent/finish',{method:'POST',headers,body:{job_id:j.id,claim:c.claim,status:'Local ready',outputs:[],local_count:1,export_folder:j.id+'/'+'e'.repeat(20),media:[clip],processing_ms:{acquire:321,transcribe:12345,select:147,render:456,review_upload:789,total:15000,transcript_cache_hit:true,evil:1}}})).status,200);
 const getJob=async()=>await (await call(e,'records/job/'+j.id,{cookie:a})).json();
 assert.deepEqual((await getJob()).processing_ms,{acquire:321,transcribe:12345,select:147,render:456,review_upload:789,total:15000,transcript_cache_hit:true});
 assert.equal((await (await call(e,'production',{cookie:a})).json()).job.find(x=>x.id===j.id).processing_ms.total,15000);
 const m=(await getJob()).media[0];assert.equal(m.source_start,42);assert.equal(m.boundary_confidence,88);assert.equal(m.editorial_version,22);assert.deepEqual(m.beat_timeline,[{at:4.2,kind:'comic'},{at:12,kind:'content'}]);assert.equal(m.signals.comedy,93);assert.equal(m.signals.context,94);assert.equal(m.signals.timing,86);assert.equal(m.shot_plan.length,2);assert.deepEqual(m.quality_flags,['coarse_caption_boundaries','parody_or_sketch','visual_return_detected']);assert.equal(m.signals.bogus,undefined);assert.equal(m.signals.payoff,90);
 const args={clip_profile:'YouTube Shorts',clip_strategy:'More clips',crop:'Adaptive scene',max_clips:1,trim_start:38,trim_end:66,focus_at:51};
 const recut=async(cookie,body=args)=>call(e,'jobs/'+j.id+'/recut',{method:'POST',cookie,body});
 assert.equal((await recut(b)).status,404);assert.equal((await recut(a,{...args,trim_end:37})).status,400);
 const q=await (await recut(a)).json();assert.equal(q.created,true);assert.equal(q.item.trim_start,38);assert.equal(q.item.trim_end,66);assert.equal(q.item.focus_at,51);assert.equal(q.item.required_renderer_version,22);assert.equal(q.item.recut_of,j.id);assert.equal((await (await recut(a)).json()).created,false);assert.equal((await getJob()).media[0].source_start,42);
});

test('Optional audience analytics are sourced and measured, not inferred',async()=>{
 const e=env(),[,a]=await signIn(e);
 const create=body=>call(e,'records/post',{method:'POST',cookie:a,body:{title:'Original short',status:'Draft',...body}});
 assert.equal((await create({engaged_views:'123'})).status,400);
 const locked={metric_source:'YouTube Studio report',metrics_as_of:'2026-12-26'};
 assert.equal((await create({...locked,stayed_to_watch:'101'})).status,400);
 assert.equal((await create({...locked,avg_view_pct:'138.35',engaged_views:'-1'})).status,400);
 const r=await create({...locked,avg_view_pct:'138.35',engaged_views:'123',stayed_to_watch:'72.5'});assert.equal(r.status,201);
 const posts=await (await call(e,'records/post',{cookie:a})).json();
 assert.equal(posts[0].avg_view_pct,'138.35');assert.equal(posts[0].metric_source,locked.metric_source);
});

test('Upload tracking: authenticated provider observations are owner-scoped, truthful and separate from upload reservations',async()=>{
 const e=env(),[,cookie]=await signIn(e);e.GOOGLE_CLIENT_ID='fixture';e.GOOGLE_CLIENT_SECRET='fixture';e.OAUTH_ENCRYPTION_KEY='d'.repeat(64);
 const iv=crypto.getRandomValues(new Uint8Array(12)),link='tracking-link',enc=new TextEncoder();
 const k=await crypto.subtle.importKey('raw',Uint8Array.from(e.OAUTH_ENCRYPTION_KEY.match(/../g),s=>parseInt(s,16)),{name:'AES-GCM'},false,['encrypt']);
 const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(link)},k,enc.encode(JSON.stringify({refresh_token:'fixture'})));
 e.sql.prepare('INSERT INTO oauth_links VALUES(?,?,?,?,?,?,?,?)').run(link,'owner','youtube','fixture-channel','Test channel',Buffer.from(iv).toString('base64'),Buffer.from(ct).toString('base64'),Date.now());
 const old=Date.now()-2000,receipt={title:'Tracked upload',asset_id:'fixture-asset',channel:'fixture-channel',account:'Test channel',provider:'youtube',status:'Uploaded',requested_privacy:'public',privacy:'private',upload_status:'uploaded',video_id:'abcdefghijk'};
 const insert=e.sql.prepare('INSERT INTO records VALUES(?,?,?,?,?,?)');
 insert.run('track1','owner','publication',JSON.stringify(receipt),old,old);
 insert.run('track2','owner','publication',JSON.stringify({...receipt,video_id:'ABCDEFGHIJK'}),old,old);
 insert.run('track3','owner','publication',JSON.stringify({...receipt,video_id:'00000000000'}),old,old);
 insert.run('track4','owner','publication',JSON.stringify({...receipt,status:'Needs check',video_id:''}),old,old);
 e.sql.prepare('INSERT INTO private_uploads VALUES(?,?,?,?,?,?)').run('owner','fixture-channel','legacy-asset','private','11111111111',old);
 const {c:other}=await partner(e,cookie);
 const prev=globalThis.fetch;let tokenCalls=0,statusCalls=0,error=false;
 globalThis.fetch=async (url,opts)=>{
  if(String(url).includes('/token')){tokenCalls++;return Response.json({access_token:'fixture'});}
  const u=new URL(url);assert.equal(u.pathname,'/youtube/v3/videos');assert.equal(opts.headers.authorization,'Bearer fixture');
  assert.match(u.searchParams.get('part'),/processingDetails/);statusCalls++;
  if(error)return new Response('provider-secret-body',{status:403});
  return Response.json({items:[
   {id:'abcdefghijk',snippet:{channelId:'fixture-channel',title:'Actual title',publishedAt:'2026-12-20T01:00:00Z'},status:{privacyStatus:'public',uploadStatus:'processed'},processingDetails:{processingStatus:'succeeded'},statistics:{viewCount:'1234',likeCount:'0'}},
   {id:'ABCDEFGHIJK',snippet:{channelId:'wrong-channel'},status:{privacyStatus:'public'},statistics:{viewCount:'9999'}},
   {id:'11111111111',snippet:{channelId:'fixture-channel',title:'Legacy'},status:{privacyStatus:'private',uploadStatus:'uploaded'},processingDetails:{processingStatus:'processing'}}
  ]})
 };
 try{
  const read=async c=>(await call(e,'upload-tracker',{cookie:c})).json();
  const sync=ids=>call(e,'upload-tracker/refresh',{method:'POST',cookie,body:{ids}});
  assert.equal((await call(e,'upload-tracker')).status,404);assert.equal((await read(other)).receipts.length,0);
  assert.equal((await call(e,'upload-tracker/refresh',{method:'POST',cookie:other,body:{ids:['reviewed:track1']}})).status,404);
  assert.equal((await sync(['reviewed:track4'])).status,409);
  const initial=await read(cookie);assert.equal(initial.receipts.length,5);assert.ok(initial.receipts.every(p=>p.observation===null));assert.equal(tokenCalls,0);
  const keys=initial.receipts.filter(p=>p.video_id).map(p=>p.key);
  const response=await sync(keys);assert.equal(response.status,200,await response.clone().text());
  const confirmed=await response.json();const find=id=>confirmed.receipts.find(p=>p.video_id===id);
  assert.equal(tokenCalls,1);assert.equal(statusCalls,1);
  assert.equal(find('abcdefghijk').observation.privacy,'public');assert.equal(find('abcdefghijk').receipt_privacy,'private');
  assert.equal(find('abcdefghijk').observation.view_count,'1234');assert.equal(find('abcdefghijk').observation.like_count,'0');assert.equal(find('abcdefghijk').observation.comment_count,null);
  assert.equal(find('ABCDEFGHIJK').observation.sync_status,'unavailable');assert.equal(find('00000000000').observation.sync_status,'unavailable');
  assert.equal(find('11111111111').observation.processing_status,'processing');assert.equal(find('11111111111').observation.view_count,null);
  assert.equal((await sync(keys)).status,429);assert.equal(tokenCalls,1);
  assert.equal((await read(cookie)).receipts.length,5);assert.equal(statusCalls,1);assert.equal((await read(other)).receipts.length,0);
  const catalog=await (await call(e,'review-catalog',{cookie})).json();assert.equal(catalog.remaining,5);
  assert.equal(e.sql.prepare("SELECT updated FROM records WHERE id='track1'").get().updated,old);
  assert.equal(e.sql.prepare("SELECT updated FROM private_uploads WHERE asset='legacy-asset'").get().updated,old);
  e.sql.prepare("UPDATE throttles SET window=0 WHERE id='tracking:owner'").run();error=true;
  const failure=await (await sync(keys)).json(),last=failure.receipts.find(p=>p.video_id==='abcdefghijk').observation;
  assert.equal(last.sync_status,'error');assert.equal(last.view_count,'1234');assert.equal(last.observed_at,find('abcdefghijk').observation.observed_at);assert.doesNotMatch(JSON.stringify(failure),/provider-secret-body/);
  e.sql.prepare("DELETE FROM oauth_links WHERE id=?").run(link);
  assert.ok((await read(cookie)).receipts.every(p=>!p.connected&&p.observation===null));
 }finally{globalThis.fetch=prev}
})

test('V19 intentional cloud reset is owner scoped, preserves history and stops active publication',async()=>{
 const e=env(),[,a]=await signIn(e);const {c:b,u:member}=await partner(e,a);
 const owner='owner';const at=Date.now();
 const id='a'.repeat(36), other='b'.repeat(36), draft='d'.repeat(36), pub='p'.repeat(36), job='j'.repeat(36);
 const partnerId=e.sql.prepare("SELECT id FROM users WHERE role='member'").get().id;
 const asset=e.sql.prepare("INSERT INTO assets VALUES(?,?,?,?,?,?,'ready',?)");
 asset.run(id,owner,'sole.mp4','video/mp4',16,'owned',at);asset.run(other,partnerId,'partner.mp4','video/mp4',16,'owned',at);
 e.sql.prepare("INSERT INTO chunks VALUES(?,?,?)").run(id,0,new Uint8Array([1,2,3]));
 const rec=e.sql.prepare("INSERT INTO records VALUES(?,?,?,?,?,?)");
 rec.run(job,owner,'job',JSON.stringify({status:'Ready',outputs:[id],media:[{asset_id:id}],draft_thumbnails:{'0':'image'}}),at,at);
 rec.run(draft,owner,'post',JSON.stringify({status:'Draft',asset_id:id}),at,at);
 rec.run(pub,owner,'publication',JSON.stringify({status:'Sending',asset_id:id,video_id:'abcdefghijk'}),at,at);
 rec.run('c'.repeat(36),owner,'campaign',JSON.stringify({status:'Active',name:'Campaign'}),at,at);
 e.sql.prepare("INSERT INTO automation_settings VALUES(?,?,?)").run(owner,JSON.stringify({enabled:true,renderer_version:19,url_capable:true}),at);
 const reset=(cookie,confirmation='DELETE ALL CLOUD DRAFTS')=>call(e,'drafts/reset',{method:'POST',cookie,body:{confirmation}});
 assert.equal((await reset(b)).status,404);assert.equal((await reset(a,'wrong')).status,400);
 assert.equal((await reset(a)).status,409);assert.equal(e.sql.prepare("SELECT COUNT(*) n FROM assets").get().n,2);
 e.sql.prepare("UPDATE records SET payload=json_set(payload,'$.status','Uploaded') WHERE id=?").run(pub);
 const r=await reset(a);assert.equal(r.status,200);const info=await r.json();
 assert.equal(info.removed_drafts,2);assert.equal(info.removed_media,1);assert.equal(info.remaining_drafts,0);assert.equal(info.remaining_media,0);
 assert.equal(e.sql.prepare("SELECT COUNT(*) n FROM chunks WHERE asset=?").get(id).n,0);
 assert.equal(e.sql.prepare("SELECT COUNT(*) n FROM assets WHERE owner=?").get(partnerId).n,1);
 assert.equal(e.sql.prepare("SELECT COUNT(*) n FROM records WHERE kind IN ('publication','campaign')").get().n,2);
 const preset=JSON.parse(e.sql.prepare("SELECT payload FROM automation_settings WHERE owner=?").get(owner).payload);assert.equal(preset.enabled,false);assert.equal(preset.renderer_version,19);
});

test('V20 retries only empty owner URL jobs with the V19 false-negative error, newer renderer required',async()=>{
 const e=env(),[,a]=await signIn(e);
 const headers={authorization:'Bearer '+(await(await call(e,'renderer',{method:'POST',cookie:a})).json()).key};
 const {item:j}=await(await call(e,'url-clips',{method:'POST',cookie:a,body:{url:'https://youtu.be/aBcDEf123_4',settings:{clip_profile:'YouTube Shorts',clip_strategy:'Comedy first',clip_seconds:120,max_clips:5}}})).json();
 const failure='No sustained comedy sequence with enough preceding context and multiple supported beats was found. Try a longer maximum or Balanced stories for genuine non-comedy content.';
 e.sql.prepare("UPDATE records SET payload=json_set(payload,'$.status','Failed','$.failure',?,'$.required_renderer_version',19) WHERE id=?").run(failure,j.id);
 async function next(version){return await(await call(e,'agent/next',{method:'POST',headers,body:{accept_url:true,renderer_version:version}})).json()}
 assert.equal((await next(19)).job,null);
 assert.equal(JSON.parse(e.sql.prepare('SELECT payload FROM records WHERE id=?').get(j.id).payload).status,'Failed');
 const result=await next(20);assert.equal(result.job.id,j.id);assert.equal(result.job.required_renderer_version,20);
 assert.equal(result.job.failure,'');assert.equal(result.job.status,'Rendering');
});
