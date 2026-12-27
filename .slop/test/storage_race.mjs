// Deterministic archive-vs-publish races against the in-memory Worker adapter.
// No real uploads, provider credentials, or production data are used.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import worker from '../worker.mjs';
import {env} from './local.mjs';

const MiB=1048576,asset='a'.repeat(64),job='b'.repeat(64);
async function setup(){
 const e=env(),old=Date.now()-120000;
 const login=await worker.fetch(new Request(e.ORIGIN+'/slop/access',{
  method:'POST',headers:{origin:e.ORIGIN},body:new URLSearchParams({code:e.SLOP_GATE,key:e.SLOP_OWNER_KEY})
 }),e);
 assert.equal(login.status,303);
 const cookie=login.headers.get('set-cookie').split(';')[0];
 const api=(path,body)=>worker.fetch(new Request(e.ORIGIN+'/slop/api/'+path,{
  method:'POST',headers:{cookie,origin:e.ORIGIN,'content-type':'application/json'},body:JSON.stringify(body)
 }),e);
 e.GOOGLE_CLIENT_ID=e.GOOGLE_CLIENT_SECRET='fixture';e.OAUTH_ENCRYPTION_KEY='d'.repeat(64);
 const iv=crypto.getRandomValues(new Uint8Array(12)),enc=new TextEncoder();
 const key=await crypto.subtle.importKey('raw',new Uint8Array(32).fill(221),{name:'AES-GCM'},false,['encrypt']);
 const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode('link')},key,enc.encode(JSON.stringify({refresh_token:'fixture'})));
 e.sql.prepare('INSERT INTO oauth_links VALUES(?,?,?,?,?,?,?,?)').run('link','owner','youtube','target','Target',Buffer.from(iv).toString('base64'),Buffer.from(ciphertext).toString('base64'),old);
 const record=e.sql.prepare('INSERT INTO records VALUES(?,?,?,?,?,?)');
 record.run(job,'owner','job',JSON.stringify({
  title:'Fixture',format:'clip',status:'Ready',outputs:[asset],media:[{asset_id:asset,title:'Fixture',file:'one.mp4'}],
  local_count:1,export_folder:job+'/'+('c'.repeat(20)),export_fingerprint:'d'.repeat(64)
 }),old,old);
 record.run('prior','owner','publication',JSON.stringify({asset_id:asset,status:'Uploaded',upload_status:'uploaded',video_id:'abcdefghijk',channel:'other'}),old,old);
 const put=e.sql.prepare('INSERT INTO assets VALUES(?,?,?,?,?,?,?,?)');
 const fixtureBytes=Uint8Array.from([0,0,0,20,102,116,121,112,105,115,111,109,0,0,0,0,0,0,0,0]);
 put.run(asset,'owner','one.mp4','video/mp4',fixtureBytes.length,'Own','ready',old);
 e.sql.prepare('INSERT INTO chunks VALUES(?,?,?)').run(asset,0,fixtureBytes);
 e.sql.prepare('INSERT INTO render_uploads VALUES(?,?,?,?)').run(asset,job,'owner','e'.repeat(64));
 // Owner exactly fills the byte quota; only the generated review asset is
 // eligible to free space. The partner asset must never be touched.
 for(const [i,size] of [16*MiB,16*MiB,16*MiB,16*MiB,16*MiB,16*MiB-fixtureBytes.length].entries())put.run('protected-'+i,'owner','raw.mp4','video/mp4',size,'Own','ready',old);
 e.sql.prepare('INSERT INTO users VALUES(?,?,?,?,?,?)').run('partner','Partner','member','f'.repeat(64),old,0);
 put.run('partner-asset','partner','partner.mp4','video/mp4',20,'Own','ready',old);
 return {
  e,
  upload:()=>api('links/link/reviewed-publish',{asset_id:asset,title:'Fixture',description:'#UsefulTopic',privacy:'private',made_for_kids:false,paid_promotion:false,confirm:true}),
  pressure:()=>api('assets',{name:'new.mp4',mime:'video/mp4',size:20,rights:'Own',authorized:true})
 };
}
function deferred(){
 let resolve;
 const promise=new Promise(r=>resolve=r);
 return {promise,resolve};
}
test('Archive wins before provider reservation; no request to upload is sent', {timeout:10000}, async()=>{
 const x=await setup(),entered=deferred(),gate=deferred(),saved=globalThis.fetch;
 let uploads=0;let sending;
 try{
  globalThis.fetch=async(url)=>{
   if(String(url).includes('/token')){entered.resolve();await gate.promise;return Response.json({access_token:'fixture'})}
   uploads++;throw Error('Unexpected provider upload');
  };
  sending=x.upload();await entered.promise;
  assert.equal((await x.pressure()).status,201);
  gate.resolve();assert.equal((await sending).status,409);assert.equal(uploads,0);
  const archived=JSON.parse(x.e.sql.prepare('SELECT payload FROM records WHERE id=?').get(job).payload);
  assert.equal(archived.media[0].archived_asset_id,asset);
  assert.equal(archived.media[0].asset_id,'');assert.equal(archived.status,'Ready');
  assert.equal(x.e.sql.prepare("SELECT COUNT(*) n FROM records WHERE kind='publication'").get().n,1);
  assert.ok(x.e.sql.prepare('SELECT id FROM assets WHERE id=?').get('partner-asset'));
 }finally{gate.resolve();await sending?.catch(()=>{});globalThis.fetch=saved}
});
test('Provider reservation wins before archival; in-flight upload, grace period and duplicate receipt remain protected', {timeout:10000}, async()=>{
 const x=await setup(),entered=deferred(),gate=deferred(),saved=globalThis.fetch;
 let uploads=0;let active;
 try{
  globalThis.fetch=async(url)=>{
   if(String(url).includes('/token'))return Response.json({access_token:'fixture'});
   if(!String(url).includes('/upload/'))throw Error('Unexpected provider request');
   uploads++;entered.resolve();await gate.promise;
   return Response.json({id:'lmnopqrstuv',snippet:{channelId:'target'},status:{privacyStatus:'private',uploadStatus:'uploaded'}});
  };
  active=x.upload();await entered.promise;
  assert.equal((await x.pressure()).status,409);
  assert.ok(x.e.sql.prepare('SELECT id FROM assets WHERE id=?').get(asset));
  gate.resolve();assert.equal((await active).status,201);assert.equal(uploads,1);
  assert.equal((await x.pressure()).status,409,'Fresh successful receipt grace must prevent archival');
  assert.equal((await x.upload()).status,200,'Duplicate request should return the original receipt');
  assert.equal(uploads,1,'Provider should have received exactly one upload');
 }finally{gate.resolve();await active?.catch(()=>{});globalThis.fetch=saved}
});
