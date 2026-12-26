import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker.mjs';
import {env} from './local.mjs';
import {quoteCampaign,opportunities,programs} from '../earn.mjs';

async function sign(e,key='a'.repeat(64)){
 const r=await worker.fetch(new Request(e.ORIGIN+'/slop/access',{method:'POST',headers:{origin:e.ORIGIN},body:new URLSearchParams({code:e.SLOP_GATE,key})}),e);
 return r.headers.get('set-cookie')?.split(';')[0]
}
function call(e,c,path,body,method=body===undefined?'GET':'POST'){
 return worker.fetch(new Request(e.ORIGIN+'/slop/api/'+path,{method,headers:{cookie:c||'',origin:e.ORIGIN,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})}),e)
}
test('Campaign scenario: platform, min, cap, remaining budget, cost and paused gate',()=>{
 assert.equal(quoteCampaign('cliphaus-extinct','YouTube',1999,0).gross,0);
 assert.equal(quoteCampaign('cliphaus-extinct','YouTube',2000,100).gross,200);
 assert.equal(quoteCampaign('cliphaus-extinct','YouTube',2000000,0).gross,20000);
 assert.equal(quoteCampaign('sega-demo','YouTube',10000,0).gross,2000);
 assert.equal(quoteCampaign('sega-demo','Instagram',10000,0).gross,1500);
 assert.equal(quoteCampaign('lucky-us','YouTube',100,100).net,-100);
 assert.equal(quoteCampaign('nas2go','YouTube',100000,0),null);
 assert.equal(quoteCampaign('psychology','YouTube',100000,0),null);
 assert.equal(quoteCampaign('sega-demo','Facebook',1000,0),null);
 assert.equal(quoteCampaign('cliphaus-extinct','YouTube',NaN,0),null);
 assert.equal(quoteCampaign('cliphaus-extinct','YouTube',1000,-1),null);
});
test('Earn snapshots, safe idempotent owner-specific seed, kit, commercial-job approval gate',async()=>{
 const e=env(),a=await sign(e),invite=await (await call(e,a,'invites',{name:'Other'})).json(),b=await sign(e,invite.invite);
 assert.equal((await call(e,'','earn')).status,404);
 assert.equal((await call(e,'','earn/kit')).status,404);
 let r=await call(e,a,'earn');assert.equal(r.status,200);let x=await r.json();assert.equal(x.saved.length,0);assert.equal(x.opportunities.length,opportunities.length);
 const n=opportunities.filter(c=>c.status==='Accepting clips').length+programs.filter(p=>p.partner).length+1;
 r=await call(e,a,'earn/seed',{});assert.equal(r.status,201,await r.clone().text());assert.equal((await r.json()).created,n);
 let w=await (await call(e,a,'workspace')).json();
 assert.equal(w.campaign.length,5);assert.equal(w.partner.length,6);assert.equal(w.product.length,1);assert.equal(w.ugc.length,0);assert.equal(w.affiliate.length,0);assert.equal(w.job.length,0);assert.equal(w.ledger.length,0);
 assert.ok(w.campaign.every(c=>c.status==='Research'&&c.rights.startsWith('NOT VERIFIED')));
 assert.ok(w.partner.every(p=>p.status==='Prospect'));
 assert.equal(w.product[0].status,'Research');assert.equal(w.product[0].price_cents,0);assert.equal(w.commerce.actual.net,0);
 const c=w.campaign[0];let data={...c,name:'My edited saved lead'};
 r=await call(e,a,'records/campaign/'+c.id,data,'PUT');assert.equal(r.status,200);
 r=await call(e,a,'earn/seed',{});assert.equal((await r.json()).created,0);
 assert.equal((await(await call(e,a,'records/campaign/'+c.id)).json()).name,data.name);
 const p={title:'Fixture commercial creative',format:'promo',campaign_id:c.id,rights:'Authorized original text',brief:'Test fixture',slides:'A | A\nB | B',status:'Queued',export_mode:'Local only'};
 r=await call(e,a,'records/job',p);assert.equal(r.status,400);
 r=await call(e,b,'records/job',p);assert.equal(r.status,400);
 r=await call(e,a,'records/campaign/'+c.id,{...data,status:'Active',rights:'Verified test-only campaign permission and original text'},'PUT');assert.equal(r.status,200);
 r=await call(e,a,'records/job',p);assert.equal(r.status,201,await r.clone().text());const j=await r.json();assert.equal(j.campaign_id,c.id);assert.equal(j.offer_id,c.id);assert.equal(j.disclosure,'Ad • Paid clipping campaign.');
 r=await call(e,a,'records/post',{title:'Test post draft',job_id:j.id,status:'Draft'});assert.equal(r.status,201,await r.clone().text());assert.equal((await r.json()).campaign_id,c.id);
 r=await call(e,a,'earn/samples',{});assert.equal(r.status,201,await r.clone().text());assert.equal((await r.json()).created,3);
 r=await call(e,a,'earn/samples',{});assert.equal((await r.json()).created,0);
 w=await(await call(e,a,'workspace')).json();assert.equal(w.job.length,4);assert.equal(w.ledger.length,0);
 const samples=w.job.filter(j=>j.title.startsWith('Portfolio sample'));assert.equal(samples.length,3);
 for(const sample of samples){const full=await(await call(e,a,'records/job/'+sample.id)).json();assert.equal(full.export_mode,'Local only');assert.equal(full.monetization,'none');assert.equal(full.format,'promo');assert.match(full.slides,/SPEC SAMPLE/)}
 assert.equal((await(await call(e,b,'earn')).json()).saved.length,0);
 r=await call(e,b,'earn/seed',{});assert.equal((await r.json()).created,n);
 assert.notEqual((await(await call(e,b,'workspace')).json()).campaign[0].id,c.id);
 r=await call(e,a,'earn/kit');assert.equal(r.status,200);assert.match(r.headers.get('content-disposition'),/creator-operations-kit\.md/);assert.match(await r.text(),/No income or ranking guarantee/);
 r=await call(e,a,'earn/quote',{campaign:'sega-demo',platform:'YouTube',views:10000,cost:100});assert.equal(r.status,200);assert.equal((await r.json()).net,1900);
 assert.equal((await call(e,a,'earn/quote',{campaign:'nas2go',platform:'YouTube',views:10000,cost:100})).status,400);
});
