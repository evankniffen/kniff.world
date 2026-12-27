import {test} from 'node:test';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import worker from '../worker.mjs';
import {env} from './local.mjs';
import {quoteCampaign,compareEarnings,opportunities,programs,checkedOn} from '../earn.mjs';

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
 assert.equal(quoteCampaign('lucky-us','YouTube',100,100),null);
 assert.equal(quoteCampaign('cliphaus-extinct','YouTube',100,100).net,-100);
 assert.equal(quoteCampaign('nas2go','YouTube',100000,0),null);
 assert.equal(quoteCampaign('psychology','YouTube',100000,0),null);
 assert.equal(quoteCampaign('sega-demo','Facebook',1000,0),null);
 assert.equal(quoteCampaign('cliphaus-extinct','YouTube',NaN,0),null);
 assert.equal(quoteCampaign('cliphaus-extinct','YouTube',1000,-1),null);
});

test('Dated offers: current and paused snapshots, fixed-post fees, geography, pending payouts',()=>{
 assert.ok(opportunities.every(c=>c.checked_on===checkedOn&&c.priority>=1&&c.priority<=4&&c.evidence.length>=2&&/verify/i.test(c.fee_note)));
 assert.equal(new Set(opportunities.map(c=>c.id)).size,opportunities.length);
 assert.equal(new Set(programs.map(p=>p.id)).size,programs.length);
 assert.ok(programs.every(p=>p.availability==='Eligibility required'&&p.checked_on===checkedOn&&p.evidence.length>=1&&p.payment&&p.next&&p.audience_gate));
 assert.equal(opportunities.find(c=>c.id==='lucky-us').status,'Paused');
 assert.equal(opportunities.find(c=>c.id==='systeme-ugc').status,'Paused');
 assert.ok(opportunities.every(c=>c.remaining===null||c.remaining<=c.budget));
 const q=quoteCampaign('sega-demo','YouTube',10000,100);
 assert.deepEqual([q.gross,q.platformFee,q.afterFee,q.net,q.geographic_ceiling,q.scenarioOnly],[2000,200,1800,1700,true,true]);
 const perPost=quoteCampaign('remvi-ugc','YouTube',0,500);
 assert.deepEqual([perPost.gross,perPost.platformFee,perPost.net,perPost.minimumViews,perPost.eligibleMinimum,perPost.model],[7500,750,6250,null,null,'Per post']);
 assert.equal(quoteCampaign('remvi-ugc','YouTube',1000000,500).gross,perPost.gross);
 assert.equal(quoteCampaign('superstore-ugc','YouTube',0,0).afterFee,900);
 assert.equal(quoteCampaign('systeme-ugc','YouTube',10000,0),null);
 assert.equal(quoteCampaign('async-ugc','YouTube',10000,0),null);
 assert.equal(quoteCampaign('remvi-ugc','LinkedIn',0,0),null);
 assert.equal(quoteCampaign('avatar-legends','YouTube',9999,0).gross,0);
 assert.equal(quoteCampaign('avatar-legends','YouTube',10000,0).gross,1000);
});
test('Compare fixed-fee original UGC vs qualifying-view CPM: fees, costs, time, min/cap and invalid assumptions',()=>{
 const input={fee_cents:7500,fee_bps:1000,cost_cents:0,minutes:60,qualifying_views:5000,cpm_cents:200,cpm_fee_bps:1000,cpm_cost_cents:0,cpm_minutes:15,min_cents:200,max_cents:70000};
 const x=compareEarnings(input);
 assert.equal(x.scenarioOnly,true);
 assert.deepEqual(x.ugc,{gross:7500,platformFee:750,afterFee:6750,net:6750,netPerHour:6750});
 assert.deepEqual(x.cpm,{gross:1000,platformFee:100,afterFee:900,net:900,netPerHour:3600,minimumViews:1000,eligibleMinimum:true,capped:false});
 assert.equal(compareEarnings({...input,qualifying_views:20000}).cpm.net,3600);
 assert.equal(compareEarnings({...input,qualifying_views:999,cpm_cost_cents:300}).cpm.net,-300);
 assert.equal(compareEarnings({...input,qualifying_views:1000000}).cpm.capped,true);
 assert.equal(compareEarnings({...input,qualifying_views:1000000}).cpm.gross,70000);
 for(const patch of [{minutes:0},{fee_bps:10001},{qualifying_views:-1},{cost_cents:NaN},{cpm_cents:0},{max_cents:100}])assert.equal(compareEarnings({...input,...patch}),null);
 assert.equal(compareEarnings(),null);
 assert.equal(compareEarnings(null),null);
 assert.equal(compareEarnings([]),null);
});

test('Earn snapshots, safe idempotent owner-specific seed, kit, commercial-job approval gate',async()=>{
 const e=env(),a=await sign(e),invite=await (await call(e,a,'invites',{name:'Other'})).json(),b=await sign(e,invite.invite);
 assert.equal((await call(e,'','earn')).status,404);
 assert.equal((await call(e,'','earn/kit')).status,404);
 let r=await call(e,a,'earn');assert.equal(r.status,200);let x=await r.json();assert.equal(x.saved.length,0);assert.equal(x.opportunities.length,opportunities.length);
 const n=opportunities.filter(c=>c.status==='Accepting clips').length+programs.filter(p=>p.partner).length+1;
 r=await call(e,a,'earn/seed',{});assert.equal(r.status,201,await r.clone().text());assert.equal((await r.json()).created,n);
 let w=await (await call(e,a,'workspace')).json();
 assert.equal(w.campaign.length,opportunities.filter(c=>c.status==='Accepting clips').length);assert.equal(w.partner.length,programs.filter(p=>p.partner).length);assert.equal(w.product.length,1);assert.equal(w.ugc.length,0);assert.equal(w.affiliate.length,0);assert.equal(w.job.length,0);assert.equal(w.ledger.length,0);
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
 // Old samples cannot be queued anymore; migrate only deterministic queued legacy jobs.
 r=await call(e,a,'earn/samples',{});assert.equal(r.status,410);
 const seedId=i=>createHash('sha256').update('owner:earn-v1:spec-'+i).digest('hex');
 const put=e.sql.prepare("INSERT INTO records(id,owner,kind,payload,created,updated) VALUES(?,'owner','job',?,?,?)");
 for(const i of [0,1])put.run(seedId(i),JSON.stringify({...p,title:'Portfolio sample — Legacy',status:i?'Rendering':'Queued',format:'promo'}),Date.now(),Date.now());
 r=await call(e,a,'earn/retire-samples',{});assert.equal((await r.json()).canceled,1);
 r=await call(e,a,'earn/retire-samples',{});assert.equal((await r.json()).canceled,0);
 assert.equal((await(await call(e,a,'records/job/'+seedId(0))).json()).status,'Canceled');
 assert.equal((await(await call(e,a,'records/job/'+seedId(1))).json()).status,'Rendering');
 put.run(seedId(2),JSON.stringify({...p,title:'Portfolio sample — Legacy',status:'Queued',format:'promo'}),Date.now(),Date.now());
 await call(e,a,'workspace');assert.equal((await(await call(e,a,'records/job/'+seedId(2))).json()).status,'Canceled');
 const video={source_type:'url',source:'https://www.youtube.com/watch?v=abcdefghijk',relationship:'campaign',relationship_id:c.id,authorized:true,rights:'Test permission fixture, source video and speech',brief:'Complete authorized moment',clip_profile:'YouTube Shorts',export_mode:'Local only'};
 r=await call(e,a,'real-video',video);assert.equal(r.status,201,await r.clone().text());const real=await r.json();assert.equal(real.item.format,'clip');assert.equal(real.item.campaign_id,c.id);assert.equal(real.item.disclosure,'Ad • Paid clipping campaign.');assert.equal(real.item.export_mode,'Local only');
 r=await call(e,a,'real-video',video);assert.equal((await r.json()).created,false);
 assert.equal((await call(e,a,'real-video',{...video,authorized:false})).status,400);
 assert.equal((await call(e,a,'real-video',{...video,relationship:'organic'})).status,400);
 assert.equal((await call(e,b,'real-video',video)).status,404);
 const portfolio={...video,relationship:'portfolio',relationship_id:'',source:'https://www.youtube.com/watch?v=abcdefghijl'};
 r=await call(e,a,'real-video',portfolio);assert.equal(r.status,201,await r.clone().text());const spec=await r.json();assert.equal(spec.item.max_clips,1);assert.equal(spec.item.format,'clip');assert.equal(spec.item.monetization,'none');
 const product=(await(await call(e,a,'records/product',{name:'Fixture product',status:'Ready',facts:'Two parts.\nRed finish.',rights:'Fixture original',evidence:'Fixture observations'})).json());
 const offer=(await(await call(e,a,'records/affiliate',{name:'Fixture offer',product_id:product.id,program:'Fixture',status:'Approved',approval_ref:'Test approved',affiliate_url:'https://example.com/demo',destination:'Affiliate link'})).json());
 r=await call(e,a,'real-video',{...video,relationship:'affiliate',relationship_id:offer.id});assert.equal(r.status,201,await r.clone().text());const aff=(await r.json()).item;assert.equal(aff.max_clips,1);assert.equal(aff.affiliate_url,'https://example.com/demo');assert.equal(aff.monetization,'affiliate');
 const deal=(await(await call(e,a,'records/ugc',{name:'Fixture UGC',brand:'Fixture',status:'Booked',relationship:'Paid',fee_cents:10000,due:'2027-01-15',rights:'Fixture rights',agreement:'Fixture agreement',brief:'Original genuine demo'})).json());
 r=await call(e,a,'real-video',{...video,relationship:'ugc',relationship_id:deal.id});assert.equal(r.status,201,await r.clone().text());const ugc=(await r.json()).item;assert.equal(ugc.ugc_id,deal.id);assert.equal(ugc.max_clips,1);
 w=await(await call(e,a,'workspace')).json();assert.equal(w.ledger.length,0);
 assert.equal((await(await call(e,b,'earn')).json()).saved.length,0);
 r=await call(e,b,'earn/seed',{});assert.equal((await r.json()).created,n);
 assert.notEqual((await(await call(e,b,'workspace')).json()).campaign[0].id,c.id);
 r=await call(e,a,'earn/kit');assert.equal(r.status,200);assert.match(r.headers.get('content-disposition'),/creator-operations-kit\.md/);assert.match(await r.text(),/No income or ranking guarantee/);
 r=await call(e,a,'earn/quote',{campaign:'sega-demo',platform:'YouTube',views:10000,cost:100});assert.equal(r.status,200);assert.equal((await r.json()).net,1700);
 assert.equal((await call(e,a,'earn/quote',{campaign:'nas2go',platform:'YouTube',views:10000,cost:100})).status,400);
});
