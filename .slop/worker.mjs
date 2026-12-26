import {loginPage, dashboardPage, css, client} from './ui.mjs';
const P='/slop', DAY=86400000, CHUNK=512*1024, FILE_LIMIT=16*1024*1024, USER_LIMIT=40*1024*1024, TOTAL_LIMIT=160*1024*1024;
const enc=new TextEncoder(), dec=new TextDecoder();
const uuid=()=>crypto.randomUUID(), clock=()=>Date.now();
const bytes=(n=32)=>crypto.getRandomValues(new Uint8Array(n));
const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
const token=()=>hex(bytes());
const b64=b=>btoa(String.fromCharCode(...b));
const unb64=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
const digest=async s=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s))));
const b64url=b=>b64(b).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
const safeEqual=async(a,b)=>{const x=await digest(String(a)),y=await digest(String(b));let n=0;for(let i=0;i<x.length;i++)n|=x.charCodeAt(i)^y.charCodeAt(i);return n===0};
const headers={'cache-control':'private, no-store, max-age=0','x-robots-tag':'noindex, nofollow, noarchive, nosnippet','x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-frame-options':'DENY','permissions-policy':'camera=(), microphone=(), geolocation=(), payment=()','cross-origin-resource-policy':'same-origin','content-security-policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob:; media-src 'self' blob:; connect-src 'self'; font-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'"};
function response(body,status=200,type='text/plain; charset=utf-8',extra={}){return new Response(body,{status,headers:{...headers,'content-type':type,...extra}})}
const json=(data,status=200)=>response(JSON.stringify(data),status,'application/json; charset=utf-8');
const html=(data,status=200,extra={})=>response(data,status,'text/html; charset=utf-8',extra);
const redirect=(url,extra={})=>response(null,303,'text/plain; charset=utf-8',{location:url,...extra});
const fail=(msg,status=400)=>{throw Object.assign(new Error(msg),{status})};
const statement=(e,sql,...args)=>e.DB.prepare(sql).bind(...args);
const get=(e,sql,...args)=>statement(e,sql,...args).first();
const all=async(e,sql,...args)=>(await statement(e,sql,...args).all()).results;
const write=(e,sql,...args)=>statement(e,sql,...args).run();
const changes=r=>Number(r.meta?.changes??0);
function str(x,max=300,required=false){if(typeof x!=='string'||x.length>max||(required&&!x.trim()))fail('Invalid or missing field.');return x.trim()}
function integer(x,min,max){const n=Number(x);if(!Number.isSafeInteger(n)||n<min||n>max)fail('Invalid number.');return n}
function url(x,required=false){const value=str(x,1800,required);if(value){let u;try{u=new URL(value)}catch{fail('Enter a valid HTTPS URL.')};if(u.protocol!=='https:'||u.username||u.password)fail('Enter a valid HTTPS URL.')}return value}
const kinds={
 channel:{label:'name',fields:{name:[120,1],platform:['enum','YouTube','TikTok','Instagram','Facebook','Snapchat','X','Other'],handle:[160,1],url:['url'],notes:[2000]}},
 campaign:{label:'name',fields:{name:[160,1],partner:[120],model:['enum','CPM','Per post','Affiliate','Retainer','Other'],rate_cents:['number',0,100000000],budget_cents:['number',0,100000000],status:['enum','Research','Active','Paused','Complete'],brief_url:['url'],rights:[2000],requirements:[4000]}},
 partner:{label:'name',fields:{name:[160,1],contact:[200],url:['url'],status:['enum','Prospect','Active','Paused','Closed'],terms:[3000]}},
 post:{label:'title',fields:{title:[160,1],channel_id:['ref','channel'],campaign_id:['ref','campaign'],asset_id:['asset'],status:['enum','Draft','Scheduled','Published','Submitted','Approved','Rejected'],scheduled_at:[50],published_url:['url'],caption:[4000],disclosure:[300],views:['number',0,1000000000],notes:[1500]}},
 job:{label:'title',fields:{title:[160,1],format:['enum','carousel','promo','clip'],source_id:['asset'],local_source_id:['local'],rights:[2000,1],brief:[6000,1],slides:[6000],clip_seconds:['number',3,180],trim_start:['number',0,86400],trim_end:['number',0,86400],max_clips:['number',1,20],caption_mode:['enum','Off','Auto speech','Provided SRT'],subtitle_text:[10000],crop:['enum','Fit with blur','Fill center','Fit'],caption_style:['enum','Bold','Clean','Yellow'],selection:['enum','Highlights','Sequential'],hook:[130],export_mode:['enum','Cloud and local','Local only'],retain_audio:['enum','Mute','Retain authorized audio'],status:['enum','Queued','Rendering','Ready','Local ready','Failed'],monetization:['enum','none','paid_campaign','affiliate'],offer_id:[300],disclosure:[300]}},
 ledger:{label:'name',fields:{name:[160,1],campaign_id:['ref','campaign'],amount_cents:['number',0,100000000],status:['enum','Pending','Settled','Reversed'],date:[50,1],reference:[500],notes:[1500]}}
};
async function normalize(e,user,kind,input){
 const spec=kinds[kind];if(!spec||!input||typeof input!=='object'||Array.isArray(input))fail('Invalid record.');
 const data={};for(const [name,rule] of Object.entries(spec.fields)){
  const x=input[name]??(rule[0]==='number'?Math.max(0,rule[1]):rule[0]==='enum'?rule[1]:'');
  if(rule[0]==='number')data[name]=integer(x,rule[1],rule[2]);
  else if(rule[0]==='enum'){if(!rule.slice(1).includes(x))fail('Invalid option: '+name);data[name]=x}
  else if(rule[0]==='url')data[name]=url(x);
  else if(rule[0]==='ref'){data[name]=str(x,64);if(x&&!await get(e,'SELECT id FROM records WHERE id=? AND owner=? AND kind=?',x,user.id,rule[1]))fail('Referenced item not found.')}
  else if(rule[0]==='local'){data[name]=str(x,64);if(x&&!await get(e,'SELECT id FROM local_sources WHERE id=? AND owner=? AND seen>?',x,user.id,clock()-300000))fail('Local source is not currently connected.')}
  else if(rule[0]==='asset'){data[name]=str(x,64);if(x&&!await get(e,"SELECT id FROM assets WHERE id=? AND owner=? AND state='ready'",x,user.id))fail('Media not found.')}
  else data[name]=str(x,rule[0],!!rule[1]);
 }
 if(kind==='post'&&['Published','Submitted','Approved'].includes(data.status)&&!data.published_url)fail('A public post URL is required for this status.');
 if(kind==='job'&&data.monetization!=='none'&&(!data.offer_id||!data.disclosure))fail('Commercial jobs need an offer and a disclosure.');
 if(kind==='job'&&data.format==='clip'){
  if(Boolean(data.source_id)===Boolean(data.local_source_id))fail('Select exactly one authorized source file.');
  if(data.source_id&&!await get(e,"SELECT id FROM assets WHERE id=? AND owner=? AND mime LIKE 'video/%'",data.source_id,user.id))fail('Source must be video.');
  if(data.trim_end&&data.trim_end<=data.trim_start)fail('Trim end must exceed trim start.');
  if(data.caption_mode==='Provided SRT'&&!data.subtitle_text&&!data.local_source_id)fail('Paste the SRT subtitle file.');
 }
 if(kind==='job'&&['carousel','promo'].includes(data.format)){
  const slides=data.slides.split('\n').filter(x=>x.trim());
  if(slides.length<2||slides.length>10||slides.some(x=>!x.split('|')[0].trim()))fail('Provide 2–10 lines of slide copy, one heading | body per line.');
 }
 return data;
}
async function smallJSON(req,max=15000){let raw='';const reader=req.body?.getReader();if(!reader)fail('Missing request body.');let n=0;const decoder=new TextDecoder();try{while(true){const x=await reader.read();if(x.done)break;n+=x.value.length;if(n>max){await reader.cancel();fail('Request too large.',413)}raw+=decoder.decode(x.value,{stream:true})}raw+=decoder.decode()}finally{reader.releaseLock()}try{return JSON.parse(raw)}catch{fail('Invalid JSON.')} }
async function smallBytes(req,max){const reader=req.body?.getReader();if(!reader)fail('Missing body.');const out=new Uint8Array(max);let n=0;try{while(true){const r=await reader.read();if(r.done)break;if(n+r.value.length>max){await reader.cancel();fail('Chunk too large.',413)}out.set(r.value,n);n+=r.value.length}}finally{reader.releaseLock()}return out.slice(0,n)}
const getCookie=req=>req.headers.get('cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith('slop_session='))?.slice(13)||'';
const cookie=(k,max=8*3600)=>'slop_session='+k+'; Path=/slop; HttpOnly; Secure; SameSite=Lax; Max-Age='+max;
async function session(req,e){const k=getCookie(req);if(!/^[a-f0-9]{64}$/.test(k))return null;return get(e,'SELECT u.id,u.name,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.hash=? AND s.expires>? AND u.disabled=0',await digest(k),clock())}
function origin(req,e){if(req.headers.get('origin')!==e.ORIGIN)fail('Invalid origin.',403)}
async function throttle(req,e){
 const ip=req.headers.get('cf-connecting-ip')||'local';
 const id=await digest('login:'+ip), win=Math.floor(clock()/600000);
 await write(e,'INSERT INTO throttles VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET hits=CASE WHEN window=excluded.window THEN hits+1 ELSE 1 END,window=excluded.window',id,win);
 const t=await get(e,'SELECT hits FROM throttles WHERE id=?',id);
 if(t.hits>10)fail('Try again later.',429);
 if(Math.random()<0.05)await write(e,'DELETE FROM throttles WHERE window < ?',win-2)
}
async function newSession(e,user){const k=token();await write(e,'DELETE FROM sessions WHERE expires<?',clock());await write(e,'INSERT INTO sessions VALUES(?,?,?)',await digest(k),user.id,clock()+8*3600000);return k}
function config(e){return typeof e.SLOP_GATE==='string'&&e.SLOP_GATE.length>0&&/^[a-f0-9]{64}$/.test(e.SLOP_OWNER_KEY||'')&&!!e.DB&&!!e.ORIGIN}
async function auth(req,e){
 origin(req,e);await throttle(req,e);
 let val;try{val=new URLSearchParams(dec.decode(await smallBytes(req,4096)))}catch{return html(loginPage('Unable to sign in.'),400)}
 const gate=val.get('code')||'',key=val.get('key')||'';
 if(!/^[a-f0-9]{64}$/.test(key)||!await safeEqual(gate,e.SLOP_GATE))return html(loginPage('Invalid access.'),401);
 const hash=await digest(key);let user;
 if(await safeEqual(key,e.SLOP_OWNER_KEY)){
  await write(e,'INSERT INTO users(id,name,role,key_hash,created) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET key_hash=excluded.key_hash','owner','Owner','owner',hash,clock());
  user={id:'owner'}
 }else{
  user=await get(e,"SELECT id FROM users WHERE key_hash=? AND role='member' AND disabled=0",hash);
  if(!user){
   const invite=await get(e,'SELECT name FROM invites WHERE hash=? AND used=0 AND expires>?',hash,clock());
   if(!invite)return html(loginPage('Invalid access.'),401);
   const id=uuid(),newKey=token();
   const result=await e.DB.batch([
    statement(e,'INSERT INTO users(id,name,role,key_hash,created) SELECT ?,name,\'member\',?,? FROM invites WHERE hash=? AND used=0 AND expires>?',id,await digest(newKey),clock(),hash,clock()),
    statement(e,'UPDATE invites SET used=1 WHERE hash=? AND used=0 AND expires>?',hash,clock())
   ]);
   if(changes(result[0])!==1)return html(loginPage('Invalid access.'),401);
   const s=await newSession(e,{id});
   return html(loginPage('',newKey),200,{'set-cookie':cookie(s)})
  }
 }
 return redirect(P,{'set-cookie':cookie(await newSession(e,user))})
}
function requireOwner(user){if(user.role!=='owner')fail('Not found.',404)}
function publicAsset(a){return {id:a.id,name:a.name,mime:a.mime,size:a.size,rights:a.rights,state:a.state,created:a.created}}
function record(r){const {agent_claim,...p}=JSON.parse(r.payload);return {id:r.id,kind:r.kind,...p,created:r.created,updated:r.updated}}
async function recordsRoute(req,e,user,kind,id){
 if(!Object.hasOwn(kinds,kind))fail('Not found.',404);
 if(req.method==='GET'&&!id)return json((await all(e,'SELECT * FROM records WHERE owner=? AND kind=? ORDER BY updated DESC LIMIT 500',user.id,kind)).map(record));
 if(req.method==='DELETE'&&id){const r=await write(e,'DELETE FROM records WHERE id=? AND owner=? AND kind=?',id,user.id,kind);if(!changes(r))fail('Not found.',404);return json({ok:true})}
 if(req.method!=='POST'&&req.method!=='PUT')fail('Not found.',404);
 const data=await normalize(e,user,kind,await smallJSON(req,30000));
 if(kind==='job'&&data.status!=='Queued')fail('Only the renderer can set job completion status.');
 if(!id&&req.method==='POST'){
  const nid=uuid(),now=clock();
  const r=await write(e,'INSERT INTO records SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM records WHERE owner=?)<1000',nid,user.id,kind,JSON.stringify(data),now,now,user.id);
  if(!changes(r))fail('Record limit reached.',409);return json({id:nid,kind,...data,created:now,updated:now},201)
 }
 if(id&&req.method==='PUT'){const r=await write(e,'UPDATE records SET payload=?,updated=? WHERE id=? AND owner=? AND kind=?'+(kind==='job'?" AND json_extract(payload,'$.status') IN ('Queued','Failed')":''),JSON.stringify(data),clock(),id,user.id,kind);if(!changes(r))fail('Not found.',404);return json({id,kind,...data})}
 fail('Not found.',404)
}
async function batchClips(req,e,u){
 const x=await smallJSON(req,30000),sources=x.sources,requestId=str(x.request_id,64,true);
 if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(requestId)||!Array.isArray(sources)||sources.length<1||sources.length>12||x.authorized!==true)fail('Select 1–12 authorized sources.');
 const entries=[],seen=new Set();
 for(const item of sources){
  if(!item||!['cloud','local'].includes(item.type))fail('Invalid source.');
  const id=str(item.id,64,true),key=item.type+':'+id;if(seen.has(key))fail('Duplicate source.');seen.add(key);
  const source=item.type==='cloud'?await get(e,"SELECT name FROM assets WHERE id=? AND owner=? AND state='ready' AND mime LIKE 'video/%'",id,u.id):await get(e,'SELECT name FROM local_sources WHERE id=? AND owner=? AND seen>?',id,u.id,clock()-300000);
  if(!source)fail('Source unavailable.');
  const data=await normalize(e,u,'job',{...(x.settings||{}),title:source.name.slice(0,160),format:'clip',source_id:item.type==='cloud'?id:'',local_source_id:item.type==='local'?id:'',status:'Queued'});
  entries.push({id:await digest(u.id+':'+requestId+':'+key),payload:JSON.stringify(data)});
 }
 const timestamp=clock();
 const r=await write(e,`INSERT INTO records(id,owner,kind,payload,created,updated)
 SELECT json_extract(value,'$.id'),?,'job',json_extract(value,'$.payload'),?,? FROM json_each(?)
 WHERE (SELECT COUNT(*) FROM records WHERE owner=?) + (SELECT COUNT(*) FROM json_each(?) WHERE json_extract(value,'$.id') NOT IN (SELECT id FROM records WHERE owner=?))<=1000
 ON CONFLICT(id) DO NOTHING`,u.id,timestamp,timestamp,JSON.stringify(entries),u.id,JSON.stringify(entries),u.id);
 const ids=entries.map(x=>x.id);
 const existing=await get(e,"SELECT COUNT(*) n FROM records WHERE owner=? AND id IN (SELECT value FROM json_each(?))",u.id,JSON.stringify(ids));
 if(existing.n!==entries.length)fail('Workspace record limit reached.',409);
 return json({ids,created:changes(r)},201)
}
const mimes=new Set(['video/mp4','video/webm','image/jpeg','image/png']);
function validHeader(mime,b){
 if(mime==='video/mp4')return b.length>=12&&dec.decode(b.slice(4,8))==='ftyp';
 if(mime==='video/webm')return b[0]===0x1a&&b[1]===0x45&&b[2]===0xdf&&b[3]===0xa3;
 if(mime==='image/jpeg')return b[0]===255&&b[1]===216&&b[2]===255;
 return b[0]===137&&b[1]===80&&b[2]===78&&b[3]===71&&b[4]===13&&b[5]===10&&b[6]===26&&b[7]===10
}
async function ownedAsset(e,u,id){const a=await get(e,'SELECT * FROM assets WHERE id=? AND owner=?',id,u.id);if(!a)fail('Not found.',404);return a}
async function uploadRoute(req,e,u,args){
 const [id,op,num]=args;
 if(!id&&req.method==='GET')return json((await all(e,'SELECT * FROM assets WHERE owner=? ORDER BY created DESC LIMIT 200',u.id)).map(publicAsset));
 if(!id&&req.method==='POST'){
  const x=await smallJSON(req,4000);const name=str(x.name,180,true),mime=str(x.mime,100),size=integer(x.size,12,FILE_LIMIT),rights=str(x.rights,1800,true);
  if(!mimes.has(mime))fail('Supported formats: MP4, WebM, JPEG and PNG.');
  if(x.authorized!==true)fail('Document permission for commercial use.');
  const nid=uuid(),now=clock();
  const r=await write(e,"INSERT INTO assets SELECT ?,?,?,?,?,?,'uploading',? WHERE (SELECT COALESCE(SUM(size),0) FROM assets WHERE owner=?) + ?<=? AND (SELECT COALESCE(SUM(size),0) FROM assets)+?<=? AND (SELECT COUNT(*) FROM assets WHERE owner=?)<200",nid,u.id,name,mime,size,rights,now,u.id,size,USER_LIMIT,size,TOTAL_LIMIT,u.id);
  if(!changes(r))fail('Free storage quota reached. Delete old media.',409);
  return json({id:nid,chunkSize:CHUNK},201)
 }
 if(!id)fail('Not found.',404);const a=await ownedAsset(e,u,id);
 if(req.method==='DELETE'&&!op){await write(e,'DELETE FROM assets WHERE id=? AND owner=?',id,u.id);return json({ok:true})}
 if(op==='chunk'&&req.method==='PUT'){
  if(a.state!=='uploading')fail('Upload already finalized.',409);const n=integer(num,0,Math.ceil(a.size/CHUNK)-1),expected=Math.min(CHUNK,a.size-n*CHUNK);
  const data=await smallBytes(req,expected);if(data.length!==expected)fail('Incorrect chunk length.');if(n===0&&!validHeader(a.mime,data))fail('File signature does not match declared media type.');
  const r=await write(e,"INSERT INTO chunks SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM assets WHERE id=? AND owner=? AND state='uploading') ON CONFLICT(asset,num) DO UPDATE SET data=excluded.data",id,n,data.buffer,id,u.id);
  if(!changes(r))fail('Upload no longer active.',409);return json({ok:true})
 }
 if(op==='finish'&&req.method==='POST'){
  const r=await write(e,"UPDATE assets SET state='ready' WHERE id=? AND owner=? AND state='uploading' AND (SELECT COUNT(*) FROM chunks WHERE asset=?)=? AND (SELECT COALESCE(SUM(length(data)),0) FROM chunks WHERE asset=?)=size",id,u.id,id,Math.ceil(a.size/CHUNK),id);
  if(!changes(r))fail('Incomplete or already finalized upload.',409);return json({ok:true})
 }
 if(op==='file'&&req.method==='GET'){
  if(a.state!=='ready')fail('Not found.',404);
  let start=0,end=a.size-1,partial=false;const range=req.headers.get('range');
  if(range){const m=/^bytes=(\d+)-(\d*)$/.exec(range);if(!m)return response(null,416,a.mime,{'content-range':'bytes */'+a.size});start=Number(m[1]);end=m[2]?Math.min(Number(m[2]),end):end;if(!Number.isSafeInteger(start)||start<0||start>end)return response(null,416,a.mime,{'content-range':'bytes */'+a.size});partial=true}
  let n=Math.floor(start/CHUNK);const last=Math.floor(end/CHUNK);
  const stream=new ReadableStream({async pull(controller){if(n>last){controller.close();return}try{const c=await get(e,'SELECT data FROM chunks WHERE asset=? AND num=?',id,n);if(!c)throw new Error('Media chunk missing');const b=new Uint8Array(c.data);controller.enqueue(b.slice(Math.max(0,start-n*CHUNK),Math.min(b.length,end-n*CHUNK+1)));n++}catch(err){controller.error(err)}}});
  return response(stream,partial?206:200,a.mime,{'content-disposition':'inline; filename="media.'+({ 'video/mp4':'mp4','video/webm':'webm','image/png':'png','image/jpeg':'jpg'}[a.mime])+'"','accept-ranges':'bytes','content-length':String(end-start+1),...(partial?{'content-range':'bytes '+start+'-'+end+'/'+a.size}:{}),'content-security-policy':"sandbox; default-src 'none'"})
 }
 fail('Not found.',404)
}
function googleReady(e){return Boolean(e.GOOGLE_CLIENT_ID&&e.GOOGLE_CLIENT_SECRET&&/^[a-f0-9]{64}$/.test(e.OAUTH_ENCRYPTION_KEY||''))}
async function keyFor(e){return crypto.subtle.importKey('raw',Uint8Array.from(e.OAUTH_ENCRYPTION_KEY.match(/../g),s=>parseInt(s,16)),{name:'AES-GCM'},false,['encrypt','decrypt'])}
async function seal(e,id,data){const iv=bytes(12),cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(id)},await keyFor(e),enc.encode(JSON.stringify(data)));return [b64(iv),b64(new Uint8Array(cipher))]}
async function unseal(e,row){return JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(row.nonce),additionalData:enc.encode(row.id)},await keyFor(e),unb64(row.ciphertext))))}
async function googleToken(e,values){const result=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({...values,client_id:e.GOOGLE_CLIENT_ID,client_secret:e.GOOGLE_CLIENT_SECRET})});
 if(!result.ok)fail('Google authorization failed.',502);return result.json()}
async function connectGoogle(req,e,user,op){
 if(!googleReady(e))fail('YouTube OAuth is not configured.',503);
 if(op==='start'&&req.method==='POST'){
  const state=token(),verifier=b64url(bytes(32)),challenge=b64url(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(verifier))));
  await write(e,'DELETE FROM oauth_pending WHERE expires<?',clock());await write(e,'INSERT INTO oauth_pending VALUES(?,?,?,?)',await digest(state),user.id,verifier,clock()+600000);
  return json({url:'https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams({client_id:e.GOOGLE_CLIENT_ID,redirect_uri:e.ORIGIN+P+'/oauth/google/callback',response_type:'code',scope:'https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/youtube.upload',access_type:'offline',prompt:'consent',state,code_challenge:challenge,code_challenge_method:'S256'})})
 }
 if(op==='callback'&&req.method==='GET'){
  const q=new URL(req.url).searchParams,state=q.get('state')||'',code=q.get('code')||'';
  if(!/^[a-f0-9]{64}$/.test(state)||!code)fail('Authorization not completed.',400);
  const hash=await digest(state),pending=await get(e,'SELECT * FROM oauth_pending WHERE hash=? AND owner=? AND expires>?',hash,user.id,clock());if(!pending)fail('Invalid or expired authorization.',400);
  const used=await write(e,'DELETE FROM oauth_pending WHERE hash=? AND owner=?',hash,user.id);if(!changes(used))fail('Invalid authorization.',400);
  const t=await googleToken(e,{code,code_verifier:pending.verifier,grant_type:'authorization_code',redirect_uri:e.ORIGIN+P+'/oauth/google/callback'});
  const r=await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true',{headers:{authorization:'Bearer '+t.access_token}});if(!r.ok)fail('Cannot read YouTube channel.',502);const ch=(await r.json()).items?.[0];if(!ch)fail('No YouTube channel found.',400);
  if(!t.refresh_token)fail('Google did not return an offline access token. Reconnect.',400);
  const id=uuid(),[nonce,cipher]=await seal(e,id,{refresh_token:t.refresh_token});
  await write(e,"INSERT INTO oauth_links VALUES(?,?,'youtube',?,?,?,?,?) ON CONFLICT(owner,provider,channel) DO UPDATE SET id=excluded.id,title=excluded.title,nonce=excluded.nonce,ciphertext=excluded.ciphertext,updated=excluded.updated",id,user.id,ch.id,ch.snippet.title,nonce,cipher,clock());
  return redirect(P+'?connected=youtube')
 }
 fail('Not found.',404)
}
async function publishPrivate(req,e,user,id){
 if(!googleReady(e))fail('YouTube OAuth is not configured.',503);
 const link=await get(e,'SELECT * FROM oauth_links WHERE owner=? AND id=?',user.id,id);if(!link)fail('Not found.',404);
 const x=await smallJSON(req),title=str(x.title,100,true),description=str(x.description||'',4000),a=await ownedAsset(e,user,str(x.asset_id,64,true));
 if(a.state!=='ready'||!a.mime.startsWith('video/'))fail('Select an uploaded video.');
 if(x.confirm!==true||typeof x.made_for_kids!=='boolean')fail('Explicit upload and audience confirmation required.');
 const prior=await get(e,'SELECT * FROM private_uploads WHERE owner=? AND channel=? AND asset=?',user.id,link.channel,a.id);
 if(prior?.state==='private')return json({id:prior.video_id,url:'https://www.youtube.com/watch?v='+encodeURIComponent(prior.video_id),privacy:'private',existing:true});
 if(prior)fail('An earlier upload may have reached YouTube. Check Studio; automatic retry is blocked.',409);
 const secret=await unseal(e,link),t=await googleToken(e,{refresh_token:secret.refresh_token,grant_type:'refresh_token'});
 // Upload using the documented multipart/related form. Private by design; failure never records a public post.
 const meta=JSON.stringify({snippet:{title,description,categoryId:'22'},status:{privacyStatus:'private',selfDeclaredMadeForKids:x.made_for_kids===true}});
 const boundary='slop_'+token(),parts=[enc.encode('--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+meta+'\r\n--'+boundary+'\r\nContent-Type: '+a.mime+'\r\n\r\n')];
 for(let n=0;n<Math.ceil(a.size/CHUNK);n++){const c=await get(e,'SELECT data FROM chunks WHERE asset=? AND num=?',a.id,n);if(!c)fail('Incomplete media.',409);parts.push(new Uint8Array(c.data))}
 parts.push(enc.encode('\r\n--'+boundary+'--\r\n'));
 // Reserve the exact asset/channel pair before contacting the provider. Local 10/day guard,
 // in addition to provider quota; no account cycling, blind retries or public posting.
 const reserved=await write(e,"INSERT INTO private_uploads SELECT ?,?,?,'sending',NULL,? WHERE (SELECT COUNT(*) FROM private_uploads WHERE owner=? AND updated>?)<10 ON CONFLICT(owner,channel,asset) DO NOTHING",user.id,link.channel,a.id,clock(),user.id,clock()-DAY);
 if(!changes(reserved))fail('Already attempted or workspace daily private-upload limit reached.',409);
 try{
  const res=await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=multipart&part=snippet,status&notifySubscribers=false',{method:'POST',headers:{authorization:'Bearer '+t.access_token,'content-type':'multipart/related; boundary='+boundary},body:new Blob(parts)});
  if(!res.ok)throw new Error('Provider rejected upload');
  const vid=(await res.json()).id;if(!vid||!/^[A-Za-z0-9_-]{11}$/.test(vid))throw new Error('Missing video id');
  await write(e,"UPDATE private_uploads SET state='private',video_id=?,updated=? WHERE owner=? AND channel=? AND asset=?",vid,clock(),user.id,link.channel,a.id);
  return json({id:vid,url:'https://www.youtube.com/watch?v='+encodeURIComponent(vid),privacy:'private'})
 }catch(err){
  await write(e,"UPDATE private_uploads SET state='uncertain',updated=? WHERE owner=? AND channel=? AND asset=?",clock(),user.id,link.channel,a.id);
  fail('Upload did not complete cleanly. Check YouTube Studio before any further attempt.',502);
 }
}
async function rendererAgent(req,e,path){
 const auth=req.headers.get('authorization')||'',m=/^Bearer ([a-f0-9]{64})$/.exec(auth);
 if(!m)fail('Not found.',404);const u=await get(e,'SELECT u.id,u.name,u.role FROM agent_keys k JOIN users u ON u.id=k.owner WHERE k.hash=? AND u.disabled=0',await digest(m[1]));
 if(!u)fail('Not found.',404);
 const parts=path.split('/').filter(Boolean);
 if(parts[0]==='auto-queue'&&req.method==='POST')return batchClips(req,e,u);
 if(parts[0]==='sources'&&req.method==='POST'){
  const x=await smallJSON(req,48000);if(!Array.isArray(x.sources)||x.sources.length>100)fail('Too many local files.');
  const seen=new Set(),rows=[];
  for(const a of x.sources){const id=str(a.id,64,true),name=str(a.name,180,true),size=integer(a.size,12,100*1024*1024*1024);if(!/^[a-f0-9]{64}$/.test(id)||seen.has(id)||typeof a.has_srt!=='boolean')fail('Invalid local source.');seen.add(id);rows.push({id,name,size,has_srt:a.has_srt?1:0});}
  await e.DB.batch([statement(e,'DELETE FROM local_sources WHERE owner=?',u.id),statement(e,`INSERT INTO local_sources SELECT ?,json_extract(value,'$.id'),json_extract(value,'$.name'),json_extract(value,'$.size'),json_extract(value,'$.has_srt'),? FROM json_each(?)`,u.id,clock(),JSON.stringify(rows))]);
  return json({ok:true});
 }
 if(parts[0]==='next'&&req.method==='POST'){
  const job=await get(e,"SELECT * FROM records WHERE owner=? AND kind='job' AND json_extract(payload,'$.status')='Queued' ORDER BY created LIMIT 1",u.id);
  if(!job)return json({job:null});
  const claim=token(),r=await e.DB.batch([
   statement(e,"UPDATE records SET payload=json_set(payload,'$.status','Rendering','$.agent_claim',?),updated=? WHERE id=? AND owner=? AND kind='job' AND json_extract(payload,'$.status')='Queued'",await digest(claim),clock(),job.id,u.id),
   statement(e,"INSERT INTO agent_claims SELECT id,owner,?,? FROM records WHERE id=? AND owner=? AND json_extract(payload,'$.agent_claim')=? ON CONFLICT(job) DO UPDATE SET hash=excluded.hash,created=excluded.created",await digest(claim),clock(),job.id,u.id,await digest(claim))
  ]);
  if(!changes(r[0]))return json({job:null});
  const j=record(job),a=j.source_id?await get(e,"SELECT * FROM assets WHERE id=? AND owner=? AND state='ready'",j.source_id,u.id):null;
  return json({job:j,claim,source:a?publicAsset(a):null})
 }
 if(parts[0]==='finish'&&req.method==='POST'){
  const x=await smallJSON(req,125000),id=str(x.job_id,64,true),claim=str(x.claim,64,true),status=x.status;
  if(!['Ready','Local ready','Failed'].includes(status))fail('Invalid status.');
  const existing=await get(e,'SELECT hash FROM agent_claims WHERE job=? AND owner=?',id,u.id);
  if(!existing||!await safeEqual(existing.hash,await digest(claim)))fail('Not found.',404);
  const outputs=Array.isArray(x.outputs)?x.outputs:[];if(outputs.length>25)fail('Too many outputs.');
  for(const a of outputs)if(typeof a!=='string'||!await get(e,"SELECT id FROM assets WHERE owner=? AND id=? AND state='ready'",u.id,a))fail('Output media not found.');
  if(status==='Ready'&&!outputs.length)fail('Ready requires uploaded outputs.');
  const local_count=integer(x.local_count??0,0,25),export_folder=str(x.export_folder||'',110);
  if(status==='Local ready'&&(!local_count||!new RegExp('^'+id+'/[a-f0-9]{20}$').test(export_folder)))fail('Local export metadata required.');
  if(export_folder&&!/^[a-f0-9-]{36,64}\/[a-f0-9]{20}$/.test(export_folder))fail('Invalid export folder.');
  const media=Array.isArray(x.media)?x.media:[];if(media.length>25)fail('Too many media metadata entries.');
  const metadata=media.map(m=>({asset_id:str(m.asset_id||'',64),title:str(m.title,160,true),caption:str(m.caption||'',4000),disclosure:str(m.disclosure||'',300),duration:Math.round(integer(Math.round(Number(m.duration||0)*1000),0,180000)/1000)}));
  if(metadata.some(m=>m.asset_id&&!outputs.includes(m.asset_id)))fail('Media metadata is not an output.');

  const r=await write(e,"UPDATE records SET payload=json_remove(json_set(payload,'$.status',?,'$.outputs',json(?),'$.failure',?,'$.local_count',?,'$.export_folder',?,'$.media',json(?)), '$.agent_claim'),updated=? WHERE id=? AND owner=? AND kind='job' AND json_extract(payload,'$.status')='Rendering' AND json_extract(payload,'$.agent_claim')=?",status,JSON.stringify(outputs),str(x.failure||'',1000),local_count,export_folder,JSON.stringify(metadata),clock(),id,u.id,await digest(claim));
  if(!changes(r))fail('Job was changed; output not assigned.',409);await write(e,'DELETE FROM agent_claims WHERE job=? AND owner=?',id,u.id);return json({ok:true})
 }
 if(parts[0]==='assets'&&parts[1]){
  if(req.method==='GET'&&parts[2]==='file')return uploadRoute(req,e,u,parts.slice(1));
  if(req.method==='PUT'&&parts[2]==='chunk'||req.method==='POST'&&parts[2]==='finish')return uploadRoute(req,e,u,parts.slice(1));
  if(req.method==='DELETE'&&!parts[2]){const a=await ownedAsset(e,u,parts[1]);if(a.state!=='uploading')fail('Not found.',404);return uploadRoute(req,e,u,parts.slice(1))}
 }
 if(parts[0]==='assets'&&!parts[1]&&req.method==='POST')return uploadRoute(req,e,u,[]);
 fail('Not found.',404)
}
async function api(req,e,u,path){
 const parts=path.split('/').filter(Boolean);
 if(parts[0]==='me'&&req.method==='GET'){
  const stats=await get(e,'SELECT COALESCE(SUM(size),0) used FROM assets WHERE owner=?',u.id);
  return json({...u,storage:{used:stats.used,limit:USER_LIMIT,fileLimit:FILE_LIMIT,chunk:CHUNK},youtube:googleReady(e)})
 }
 if(parts[0]==='local-sources'&&req.method==='GET')return json(await all(e,'SELECT id,name,size,has_srt,seen FROM local_sources WHERE owner=? AND seen>? ORDER BY name',u.id,clock()-300000));
 if(parts[0]==='batch'&&req.method==='POST')return batchClips(req,e,u);
 if(parts[0]==='records')return recordsRoute(req,e,u,parts[1],parts[2]);
 if(parts[0]==='assets')return uploadRoute(req,e,u,parts.slice(1));
 if(parts[0]==='renderer'){
  if(req.method==='GET')return json({connected:!!await get(e,'SELECT hash FROM agent_keys WHERE owner=?',u.id)});
  if(req.method==='DELETE'){await e.DB.batch([statement(e,'DELETE FROM agent_keys WHERE owner=?',u.id),statement(e,'DELETE FROM local_sources WHERE owner=?',u.id)]);return json({ok:true})}
  if(req.method==='POST'){const k=token();await e.DB.batch([statement(e,'DELETE FROM agent_keys WHERE owner=?',u.id),statement(e,'DELETE FROM local_sources WHERE owner=?',u.id),statement(e,'INSERT INTO agent_keys VALUES(?,?,?)',await digest(k),u.id,clock())]);return json({key:k},201)}
 }
 if(parts[0]==='private-uploads'&&req.method==='GET')return json(await all(e,'SELECT channel,asset,state,video_id,updated FROM private_uploads WHERE owner=? ORDER BY updated DESC LIMIT 200',u.id));
 if(parts[0]==='links'){
  if(req.method==='GET')return json(await all(e,'SELECT id,provider,channel,title,updated FROM oauth_links WHERE owner=?',u.id));
  if(req.method==='DELETE'&&parts[1]){const l=await get(e,'SELECT * FROM oauth_links WHERE id=? AND owner=?',parts[1],u.id);if(!l)fail('Not found.',404);if(googleReady(e)){const s=await unseal(e,l);const r=await fetch('https://oauth2.googleapis.com/revoke',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({token:s.refresh_token})});if(!r.ok&&r.status!==400)fail('Google revocation failed; retry or revoke in Google account settings.',502)}await write(e,'DELETE FROM oauth_links WHERE id=? AND owner=?',parts[1],u.id);return json({ok:true})}
  if(req.method==='POST'&&parts[2]==='private-upload')return publishPrivate(req,e,u,parts[1]);
 }
 if(parts[0]==='oauth'&&parts[1]==='google')return connectGoogle(req,e,u,parts[2]);
 if(parts[0]==='invites'){
  requireOwner(u);
  if(req.method==='POST'){const x=await smallJSON(req,1000),name=str(x.name,120,true),k=token();await write(e,'INSERT INTO invites VALUES(?,?,?,0,?)',await digest(k),name,clock()+7*DAY,clock());return json({invite:k,expires:clock()+7*DAY},201)}
  if(req.method==='GET')return json(await all(e,'SELECT hash AS id,name,used,created,expires FROM invites ORDER BY created DESC LIMIT 100'));
  if(req.method==='DELETE'&&parts[1]){await write(e,'DELETE FROM invites WHERE hash=? AND used=0',parts[1]);return json({ok:true})}
 }
 if(parts[0]==='members'){
  requireOwner(u);
  if(req.method==='GET')return json(await all(e,"SELECT id,name,created,disabled FROM users WHERE role='member' ORDER BY created DESC LIMIT 500"));
  if(req.method==='POST'&&parts[1]){
   const x=await smallJSON(req,1000);
   if(typeof x.disabled!=='boolean')fail('Invalid access setting.');
   const member=await get(e,"SELECT id FROM users WHERE id=? AND role='member'",parts[1]);if(!member)fail('Not found.',404);
   const list=[statement(e,"UPDATE users SET disabled=? WHERE id=? AND role='member'",x.disabled?1:0,member.id)];
   if(x.disabled)list.push(statement(e,'DELETE FROM sessions WHERE user_id=?',member.id),statement(e,'DELETE FROM agent_keys WHERE owner=?',member.id),statement(e,'DELETE FROM local_sources WHERE owner=?',member.id));
   await e.DB.batch(list);return json({ok:true});
  }
 }
 if(parts[0]==='logout'&&req.method==='POST'){await write(e,'DELETE FROM sessions WHERE hash=?',await digest(getCookie(req)));return json({ok:true},200) /* client navigates; expired session cannot be reused */}
 fail('Not found.',404)
}
export default {async fetch(req,e){
 const u=new URL(req.url),path=u.pathname;
 if(u.origin!==e.ORIGIN||!(path===P||path.startsWith(P+'/')))return response('Not found',404);
 if(!config(e))return response('Not found',404);
 try{
  if(path.startsWith(P+'/api/agent/'))return await rendererAgent(req,e,path.slice((P+'/api/agent/').length));
  if(req.method!=='GET'&&req.method!=='HEAD')origin(req,e);
  if(path===P+'/access'&&req.method==='POST')return await auth(req,e);
  const user=await session(req,e);
  if(!user){if(path===P||path===P+'/')return html(loginPage(),200);return response('Not found',404)}
  if((path===P||path===P+'/')&&req.method==='GET')return html(dashboardPage());
  if(path===P+'/styles.css'&&req.method==='GET')return response(css,200,'text/css; charset=utf-8');
  if(path===P+'/app.js'&&req.method==='GET')return response('('+client.toString()+')();',200,'application/javascript; charset=utf-8');
  if(path===P+'/oauth/google/callback')return await connectGoogle(req,e,user,'callback');
  if(path.startsWith(P+'/api/'))return await api(req,e,user,path.slice((P+'/api/').length));
  return response('Not found',404)
 }catch(err){const status=err.status||500;return json({error:status>=500&&!err.status?'Server error.':err.message},status)}
}};
