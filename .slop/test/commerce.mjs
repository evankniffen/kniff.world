import assert from 'node:assert/strict';
import {test} from 'node:test';
import worker from '../worker.mjs';
import {env} from './local.mjs';
import {commissionCents,scenario,totals,promoCopy,parseCSV} from '../commerce.mjs';
async function sign(e,key='a'.repeat(64)){
 const r=await worker.fetch(new Request(e.ORIGIN+'/slop/access',{method:'POST',headers:{origin:e.ORIGIN},body:new URLSearchParams({code:e.SLOP_GATE,key})}),e);
 return r.headers.get('set-cookie')?.split(';')[0]
}
function call(e,c,path,body,method=body===undefined?'GET':'POST'){
 return worker.fetch(new Request(e.ORIGIN+'/slop/api/'+path,{method,headers:{cookie:c,origin:e.ORIGIN,'content-type':'application/json'},...(body!==undefined?{body:JSON.stringify(body)}:{})}),e)
}
async function add(e,c,kind,body){const r=await call(e,c,'records/'+kind,body);assert.equal(r.status,201,await r.clone().text());return r.json()}
const product={name:'Example desk tray',brand:'Original test brand',price_cents:2000,facts:'Made from test material.\nTwo removable compartments.',evidence:'Fixture product specifications',rights:'Authorized original product image and facts',status:'Ready'};
const offer={name:'Official program',program:'Test affiliate',status:'Approved',destination:'Affiliate link',affiliate_url:'https://example.com/authorized?ref=example',approval_ref:'Fixture approved account',commission_type:'Percent',commission_bps:1000,base_cents:2000,estimate_mode:'Scenario',ctr_bps:500,conversion_bps:300,cost_per_1k_cents:100};
const request_id='12345678-1234-1234-1234-123456789abc';
test('Commission math, actual cash and disclosure-safe templates',()=>{
 assert.equal(commissionCents(offer),200);assert.deepEqual(scenario(offer),{perSale:200,gross:300,net:200});
 assert.equal(scenario({...offer,estimate_mode:'Not set'}),null);
 assert.equal(totals([{amount_cents:1000,status:'Settled'},{amount_cents:200,status:'Settled',direction:'Expense'},{amount_cents:100,status:'Settled',direction:'Refund'},{amount_cents:500,status:'Pending'},{amount_cents:600,status:'Reversed'}]).net,700);
 const copy=promoCopy(product,offer,null);assert.match(copy.brief,/I may earn a commission/);assert.match(copy.brief,/https:\/\/example.com/);assert.match(copy.slides,/Two removable compartments/);assert.doesNotMatch(copy.slides,/I tried|I love|best ever/);
 assert.deepEqual(parseCSV('name,notes\r\n"one","line one\nline two, yes"').rows,[{name:'one',notes:'line one\nline two, yes'}]);assert.throws(()=>parseCSV('name,notes\na,"unclosed'));
});
test('Product / affiliate approval gates, batch idempotency and partner isolation',async()=>{
 const e=env(),a=await sign(e);
 const invite=await (await call(e,a,'invites',{name:'Other'})).json(),b=await sign(e,invite.invite);
 const p=await add(e,a,'product',product),p2=await add(e,a,'product',{...product,name:'Second product'});
 const o=await add(e,a,'affiliate',{...offer,product_id:p.id}),o2=await add(e,a,'affiliate',{...offer,name:'Second offer',product_id:p2.id});
 assert.equal((await call(e,a,'records/affiliate',{...offer,product_id:p.id,approval_ref:''})).status,400);
 assert.equal((await call(e,b,'records/affiliate',{...offer,product_id:p.id})).status,400);
 assert.equal((await call(e,b,'records/product/'+p.id)).status,404);
 const x={request_id,offer_ids:[o.id,o2.id],authorized:true,facts_reviewed:true,angle:'Feature overview',format:'promo',export_mode:'Local only'};
 assert.equal((await call(e,b,'commerce/promo-batch',x)).status,404);
 assert.equal((await call(e,a,'commerce/promo-batch',{...x,authorized:false})).status,400);
 const res=await call(e,a,'commerce/promo-batch',x);assert.equal(res.status,201,await res.clone().text());assert.equal((await res.json()).created,2);
 const replay=await call(e,a,'commerce/promo-batch',x);assert.equal((await replay.json()).created,0);
 const jobs=await (await call(e,a,'records/job')).json();assert.equal(jobs.length,2);assert.ok(jobs.every(j=>j.disclosure&&j.affiliate_url&&j.product_id));
 const expired=await add(e,a,'affiliate',{...offer,product_id:p.id,valid_until:'2000-01-01'});
 assert.equal((await call(e,a,'commerce/promo',{request_id,affiliate_id:expired.id,authorized:true,facts_reviewed:true})).status,400);
 assert.equal((await call(e,a,'records/product/'+p.id,undefined,'DELETE')).status,409);
 const other=await (await call(e,b,'workspace')).json();assert.equal(other.product.length,0);assert.equal(other.affiliate.length,0);assert.equal(other.commerce.actual.net,0);
});
test('Catalog import skips existing keys; actual statements deduplicate and reconcile',async()=>{
 const e=env(),a=await sign(e);
 const csv='catalog_key,product_name,offer_key,offer_name,program,price_cents,facts,evidence,rights\nmerchant:p1,Tray,merchant:o1,Offer one,Network,2000,"Feature one\nFeature two",Spec,Owned';
 let r=await call(e,a,'commerce/import-catalog',{csv,confirm:true});assert.equal(r.status,201,await r.clone().text());assert.equal((await r.json()).created,2);
 r=await call(e,a,'commerce/import-catalog',{csv,confirm:true});assert.equal((await r.json()).created,0);
 const w=await (await call(e,a,'workspace')).json(),id=w.affiliate[0].id;assert.equal(w.affiliate[0].status,'Prospect');assert.equal(w.product[0].status,'Research');
 const header='network,transaction_id,date,amount_cents,status,direction,affiliate_id\n';
 const statement=header+'Network,tx1,2026-12-25,1000,Settled,Income,'+id+'\nNetwork,tx2,2026-12-25,200,Settled,Expense,'+id+'\nNetwork,tx3,2026-12-25,100,Settled,Refund,'+id;
 r=await call(e,a,'commerce/import-ledger',{csv:statement,confirm:true});assert.equal(r.status,201,await r.clone().text());
 r=await call(e,a,'commerce/import-ledger',{csv:statement,confirm:true});assert.equal(r.status,201);
 let actual=await (await call(e,a,'workspace')).json();assert.equal(actual.ledger.length,3);assert.equal(actual.commerce.actual.net,700);assert.equal(actual.commerce.offers[0].actual.net,700);assert.equal(actual.commerce.offers[0].scenario,null);
 r=await call(e,a,'commerce/import-ledger',{csv:header+'network,tx1,2026-12-25,1000,Reversed,Income,'+id,confirm:true});assert.equal(r.status,201);
 actual=await (await call(e,a,'workspace')).json();assert.equal(actual.ledger.length,3);assert.equal(actual.commerce.actual.net,-300);
 assert.equal((await call(e,a,'commerce/import-ledger',{csv:statement,confirm:false})).status,400);
 assert.equal((await call(e,a,'records/ledger',{name:'Duplicate',network:'NETWORK',transaction_id:'tx1',date:'2026-12-25',amount_cents:1000,status:'Settled'})).status,409);
});
test('Booked UGC creates a stable deliverable plan without inventing payment',async()=>{
 const e=env(),a=await sign(e);
 assert.equal((await call(e,a,'records/ugc',{name:'No contract',brand:'Fixture',status:'Booked',fee_cents:50000,deliverables_count:3})).status,400);
 const d=await add(e,a,'ugc',{name:'Three videos',brand:'Fixture brand',status:'Booked',fee_cents:50000,deliverables_count:3,due:'2027-01-20',rights:'Approved footage',agreement:'Signed fixture',usage:'Organic social, 30 days',revision_limit:1});
 const url='commerce/plan/'+d.id;let r=await call(e,a,url,{format:'Vertical video'});assert.equal(r.status,201,await r.clone().text());assert.equal((await r.json()).created,3);
 r=await call(e,a,url,{format:'Vertical video'});assert.equal((await r.json()).created,0);
 let w=await (await call(e,a,'workspace')).json();assert.equal(w.deliverable.length,3);assert.equal(w.commerce.actual.net,0);
 assert.equal((await call(e,a,'records/deliverable/'+w.deliverable[0].id,{...w.deliverable[0],status:'Accepted',acceptance:''},'PUT')).status,400);
 await add(e,a,'ledger',{name:'Actual receipt',ugc_id:d.id,amount_cents:20000,direction:'Income',status:'Settled',date:'2026-12-25',reference:'Bank receipt'});
 w=await (await call(e,a,'workspace')).json();assert.equal(w.commerce.actual.net,20000);assert.equal(w.commerce.deals[0].actual.settledIncome,20000);assert.equal(w.ugc[0].fee_cents,50000);
});
