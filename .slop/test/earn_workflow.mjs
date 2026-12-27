import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker.mjs';
import {env} from './local.mjs';
import {leadPayload,campaignSeedFields,ugcFeeStatus,campaignPublicationGate} from '../earn-workflow.mjs';
import {opportunities,programs} from '../earn.mjs';

async function signin(e,key='a'.repeat(64)){
 const r=await worker.fetch(new Request(e.ORIGIN+'/slop/access',{method:'POST',headers:{origin:e.ORIGIN},body:new URLSearchParams({code:e.SLOP_GATE,key})}),e);
 assert.ok([200,303].includes(r.status));
 return r.headers.get('set-cookie').split(';')[0];
}
const call=(e,c,path,body,method=body===undefined?'GET':'POST')=>worker.fetch(new Request(e.ORIGIN+'/slop/api/'+path,{method,headers:{cookie:c||'',origin:e.ORIGIN,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})}),e);
async function json(r,status=200){assert.equal(r.status,status,await r.clone().text());return r.json()}

test('Lead state and campaign seed do not confuse a fixed approved-post fee with CPM',()=>{
 const source={id:'fixed-fixture',name:'Original test campaign',partner:'Test',model:'Per post',kind:'UGC',url:'https://example.com/brief',budget:100000,remaining:null,rates:[{platform:'YouTube',rate:7500,min:null,max:null,qualifier:'Approved post'}]};
 const p=leadPayload({key:source.id,stage:'Saved'},source);
 assert.equal(p.stage,'Saved');
 assert.throws(()=>leadPayload({key:source.id,stage:'Approved'},source),/actual application/);
 const approved=leadPayload({key:source.id,stage:'Approved',evidence:'Fixture-only receipt'},source,p);
 assert.deepEqual(leadPayload({key:source.id,stage:'Saved'},source,approved),approved);
 const campaign=campaignSeedFields(source,'2026-12-26');
 assert.equal(campaign.rate_cents,7500);assert.equal(campaign.status,'Research');
 assert.match(campaign.requirements,/75\.00 USD per approved post/);assert.doesNotMatch(campaign.requirements,/per 1,000|minimum 0/);
 assert.ok(campaign.rights.startsWith('NOT VERIFIED'));
});
test('Agreed UGC fee separated from actual settled payments, refunds, pending and costs',()=>{
 const d={id:'deal',relationship:'Paid',status:'Accepted',fee_cents:50000,deliverables_count:2,due:'2026-12-25'};
 const ledger=[
  {ugc_id:'deal',direction:'Income',status:'Settled',amount_cents:20000},
  {ugc_id:'deal',direction:'Income',status:'Pending',amount_cents:30000},
  {ugc_id:'deal',direction:'Refund',status:'Settled',amount_cents:2000},
  {ugc_id:'deal',direction:'Expense',status:'Settled',amount_cents:500},
  {ugc_id:'other',direction:'Income',status:'Settled',amount_cents:100000},
  {ugc_id:'deal',direction:'Income',status:'Reversed',amount_cents:50000}
 ];
 const deliveries=[{ugc_id:'deal',status:'Accepted'},{ugc_id:'deal',status:'Review'}];
 const result=ugcFeeStatus(d,ledger,deliveries,'2026-12-26');
 assert.deepEqual(result,{agreed_fee:50000,collected_fee:18000,recorded_pending:30000,remaining_against_fee:32000,deliverables_total:2,accepted:1,delivery_overdue:false});
 assert.equal(ugcFeeStatus({...d,status:'Prospect'},[],[],'2026-12-26').agreed_fee,0);
 assert.equal(ugcFeeStatus({...d,status:'In production'},ledger,deliveries,'2026-12-26').delivery_overdue,true);
 assert.equal(ugcFeeStatus({...d,status:'Paid'},[],deliveries,'2026-12-26').collected_fee,0);
});
test('Authenticated lead save is scoped and idempotent, with a private linked prospect and evidence gate',async()=>{
 const e=env(),a=await signin(e),invite=await json(await call(e,a,'invites',{name:'Partner'}),201),b=await signin(e,invite.invite);
 const source=opportunities.find(x=>x.status==='Accepting clips')||programs.find(x=>x.partner);
 assert.ok(source);
 const request={key:source.id,stage:'Saved'};
 assert.equal((await call(e,'','earn/lead',request)).status,404);
 assert.equal((await call(e,a,'earn/lead',{key:'unknown-fixture',stage:'Saved'})).status,400);
 const saved=await json(await call(e,a,'earn/lead',request),201);
 assert.equal(saved.lead.stage,'Saved');assert.ok(saved.lead.linked_record_id);assert.ok(saved.lead.linked_kind);
 const recordId=saved.lead.linked_record_id,kind=saved.lead.linked_kind;
 let prospect=await json(await call(e,a,'records/'+kind+'/'+recordId));assert.ok(['Research','Prospect'].includes(prospect.status));
 assert.equal((await call(e,a,'earn/lead',{key:source.id,stage:'Approved'})).status,400);
 const approved=await json(await call(e,a,'earn/lead',{key:source.id,stage:'Approved',evidence:'Mock application evidence only'}));
 assert.equal(approved.lead.stage,'Approved');
 const resave=await json(await call(e,a,'earn/lead',request));assert.equal(resave.lead.stage,'Approved');
 prospect=await json(await call(e,a,'records/'+kind+'/'+recordId));assert.ok(['Research','Prospect'].includes(prospect.status));assert.ok(!prospect.rights||prospect.rights.startsWith('NOT VERIFIED'));
 await json(await call(e,a,'records/'+kind+'/'+recordId,{...prospect,name:'Edited private prospect'},'PUT'));
 await json(await call(e,a,'earn/lead',{key:source.id,stage:'Applied',evidence:'Actual self-recorded reference fixture'}));
 assert.equal((await json(await call(e,a,'records/'+kind+'/'+recordId))).name,'Edited private prospect');
 assert.equal((await json(await call(e,a,'earn'))).leads.length,1);
 assert.equal((await json(await call(e,b,'earn'))).leads.length,0);
 assert.equal((await call(e,b,'records/'+kind+'/'+recordId)).status,404);
 const isolated=await json(await call(e,b,'earn/lead',request),201);
 assert.notEqual(isolated.lead.id,saved.lead.id);assert.notEqual(isolated.lead.linked_record_id,recordId);
 assert.equal((await json(await call(e,a,'workspace'))).commerce.actual.net,0);
});

test('Campaign rule and proof gate blocks unknown, paused, unavailable and unverified campaigns',()=>{
 const c={id:'fixture',status:'Active',rights:'Original permitted footage',preapproval:'Required',preapproval_evidence:'Original mock brief'};
 assert.throws(()=>campaignPublicationGate([c]),/actual draft preapproval/);
 assert.throws(()=>campaignPublicationGate([{...c,preapproval:'Unknown'}],'receipt'),/exact campaign/);
 assert.throws(()=>campaignPublicationGate([{...c,status:'Paused'}],'receipt'),/inactive/);
 assert.throws(()=>campaignPublicationGate([{...c,rights:'NOT VERIFIED'}],'receipt'),/source rights/);
 assert.throws(()=>campaignPublicationGate([{...c,preapproval_evidence:''}],'receipt'),/exact campaign/);
 assert.deepEqual(campaignPublicationGate([c],'  receipt  '),{campaign_ids:['fixture'],campaign_preapproval_ref:'receipt'});
 assert.deepEqual(campaignPublicationGate([{...c,preapproval:'Not required'}]),{campaign_ids:['fixture'],campaign_preapproval_ref:''});
});
test('Comparison is authenticated, valid and scenario-only',async()=>{
 const e=env(),a=await signin(e);
 const body={fee_cents:7500,fee_bps:1000,cost_cents:0,minutes:45,qualifying_views:20000,cpm_cents:200,cpm_fee_bps:1000,cpm_minutes:30};
 assert.equal((await call(e,'','earn/compare',body)).status,404);
 const x=await json(await call(e,a,'earn/compare',body));
 assert.equal(x.scenarioOnly,true);
 assert.equal(x.ugc.net,6750);assert.equal(x.cpm.net,3600);
 assert.equal((await call(e,a,'earn/compare',{...body,minutes:0})).status,400);
 assert.equal((await json(await call(e,a,'workspace'))).commerce.actual.net,0);
 const p={name:'Sponsor fixture',status:'Research',preapproval:'Required'};
 assert.equal((await call(e,a,'records/campaign',p)).status,400);
 assert.equal((await call(e,a,'records/campaign',{...p,preapproval_evidence:'Fixture official brief'})).status,201);
});
