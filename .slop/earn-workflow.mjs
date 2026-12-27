// Private pipeline for researched leads. A saved or self-reported application
// stage is never evidence of platform enrollment or an earned payout.
const stages=new Set(['Saved','Applied','Approved','Rejected','Paused']);
const invalid=message=>Object.assign(new Error(message),{status:400});
export function leadPayload(input,source,previous=null) {
 if(!input||typeof input!=='object'||Array.isArray(input)||typeof input.key!=='string'||!/^[a-z0-9][a-z0-9-]{0,79}$/.test(input.key)||!source||source.id!==input.key)throw invalid('Choose a catalog lead.');
 const stage=input.stage??'Saved';
 if(!stages.has(stage))throw invalid('Choose a valid application stage.');
 if(input.evidence!==undefined&&typeof input.evidence!=='string')throw invalid('Evidence must be text.');
 const evidence=(input.evidence??'').trim();
 if(evidence.length>1500)throw invalid('Keep evidence to 1,500 characters or fewer.');
 if(stage!=='Saved'&&!evidence)throw invalid('Record the actual application or decision reference before updating its status.');
 // Save is idempotent, never resets a submitted/approved lead by accident.
 if(previous&&stage==='Saved')return {...previous};
 return {key:source.id,name:source.name,source_url:source.url,category:source.category||source.kind||'Campaign',stage,evidence,
  provenance:'Self-reported workflow status; does not grant permission or prove earnings.'};
}
const usd=cents=>(cents/100).toFixed(2)+' USD';
export function campaignSeedFields(c,checkedOn) {
 const rates=Array.isArray(c.rates)?c.rates:[],fixed=c.model==='Per post';
 const same=rates.length>0&&rates.every(r=>r.rate===rates[0].rate&&(fixed||r.qualifier==='Approved qualifying views'));
 const terms=rates.map(r=>[r.platform+': '+usd(r.rate)+(fixed?' per approved post':' per 1,000 qualified views')+' before fees',
  Number.isSafeInteger(r.min)?'minimum '+usd(r.min):'',Number.isSafeInteger(r.max)?'maximum '+usd(r.max):'',r.qualifier].filter(Boolean).join('; ')).join(' | ');
 return {
  name:c.name,partner:c.partner,model:c.model,rate_cents:same?rates[0].rate:0,budget_cents:Number.isSafeInteger(c.budget)?c.budget:0,status:'Research',brief_url:c.url,
  rights:'NOT VERIFIED. Join the official offer and document the exact permitted assets and commercial-use rights before creating or posting.',
  requirements:('Public snapshot checked '+(c.checked_on||checkedOn)+'; availability and terms may have changed. '+(c.notes||'')+' '+terms+
   '. Remaining pool observed: '+(Number.isSafeInteger(c.remaining)?usd(c.remaining):'unknown')+'. '+(c.fee_note||'Confirm platform and payment fees.')+
   ' Confirm the account-specific rules, submission, preapproval, usage rights, disclosure, attribution, acceptance and payment requirements. Prospect only; no enrollment, approval or expected earnings.').slice(0,4000)
 };
}
const contracted=new Set(['Booked','In production','Submitted','Accepted','Paid']);
export function ugcFeeStatus(deal,ledger,deliverables,asOf) {
 const fee=deal.relationship==='Paid'&&contracted.has(deal.status)&&Number.isSafeInteger(deal.fee_cents)?deal.fee_cents:0;
 let collected=0,pending=0;
 for(const entry of ledger) {
  if(entry.ugc_id!==deal.id||!Number.isSafeInteger(entry.amount_cents)||entry.amount_cents<0)continue;
  const amount=entry.direction==='Income'?entry.amount_cents:entry.direction==='Refund'?-entry.amount_cents:0;
  if(entry.status==='Settled')collected+=amount;
  if(entry.status==='Pending')pending+=amount;
 }
 const items=deliverables.filter(x=>x.ugc_id===deal.id);
 const completed=items.filter(x=>['Accepted','Delivered'].includes(x.status)).length;
 return {agreed_fee:fee,collected_fee:collected,recorded_pending:pending,remaining_against_fee:Math.max(0,fee-collected),
  deliverables_total:deal.deliverables_count||items.length,accepted:completed,
  delivery_overdue:contracted.has(deal.status)&&!['Accepted','Paid'].includes(deal.status)&&!!deal.due&&deal.due<asOf&&completed<(deal.deliverables_count||items.length)};
}

// Strictly require verified, recorded brief rules before campaign publication.
// A user-entered receipt is an attestation, not a verified provider approval.
export function campaignPublicationGate(campaigns,reference=''){
 if(typeof reference!=='string'||reference.length>1600)throw invalid('Keep the preapproval evidence reference to 1,600 characters.');
 const ref=reference.trim();
 for(const campaign of campaigns){
  if(campaign.status!=='Active'||!campaign.rights||campaign.rights.startsWith('NOT VERIFIED'))throw invalid('Campaign unavailable, inactive, or source rights not confirmed.');
  if(!['Required','Not required'].includes(campaign.preapproval)||!campaign.preapproval_evidence)throw invalid('Record the exact campaign preapproval rule from the brief before publishing.');
  if(campaign.preapproval==='Required'&&!ref)throw invalid('Record the actual draft preapproval reference before publishing.');
 }
 return {campaign_ids:campaigns.map(c=>c.id),campaign_preapproval_ref:campaigns.some(c=>c.preapproval==='Required')?ref:''};
}
