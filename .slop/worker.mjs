import {loginPage, dashboardPage, css} from './ui.mjs';
import {clientScript} from './client-bundle.mjs';
import {windowsUpdater} from './renderer-updater.mjs';
import {youtubeLink} from './url-source.mjs';
import {youtubeSnippet} from './youtube-metadata.mjs';
import {checkedOn,programs,opportunities,quoteCampaign,compareEarnings,productKit,specSamples} from './earn.mjs';
import {commissionCents,scenario,totals,promoCopy,parseCSV} from './commerce.mjs';
import {leadPayload,campaignSeedFields,ugcFeeStatus,campaignPublicationGate} from './earn-workflow.mjs';
const P='/slop', DAY=86400000, CHUNK=512*1024, FILE_LIMIT=16*1024*1024, USER_LIMIT=96*1024*1024, TOTAL_LIMIT=288*1024*1024, LEASE=240000, ONLINE=100000;
const CLIP_PROFILES=Object.freeze({'Universal':35,'TikTok':25,'Instagram Reels':28,'YouTube Shorts':90,'Facebook Reels':50,'Snapchat Spotlight':35});
const CLIP_PROFILE_NAMES=Object.keys(CLIP_PROFILES),MODERN_CLIP_VERSION=12,EDITORIAL_CLIP_VERSION=22;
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
const headers={'cache-control':'private, no-store, max-age=0','x-robots-tag':'noindex, nofollow, noarchive, nosnippet','x-content-type-options':'nosniff','referrer-policy':'same-origin','x-frame-options':'DENY','permissions-policy':'camera=(), microphone=(), geolocation=(), payment=()','cross-origin-resource-policy':'same-origin','content-security-policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob:; media-src 'self' blob:; connect-src 'self'; font-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'"};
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
// Review bytes are a limited cache of generated local masters, not the
// sole source of a video. Never use global quota pressure to evict a partner's
// data. A valid provider receipt AND an original local export fingerprint
// are required before a cloud copy may be archived.
const REVIEW_STORAGE_VERSION=16, DRAFT_RESTORE_VERSION=17, REVIEW_ARCHIVE_GRACE=60000, MAX_ASSETS=200;
const archiveEligible=`
 FROM assets a JOIN render_uploads ru ON ru.asset=a.id AND ru.owner=a.owner
 JOIN records j ON j.id=ru.job AND j.owner=a.owner AND j.kind='job'
 WHERE a.owner=? AND a.state='ready' AND a.mime LIKE 'video/%' AND a.created<=?
 AND json_extract(j.payload,'$.status') IN ('Ready','Local ready')
 AND length(json_extract(j.payload,'$.export_fingerprint'))=64
 AND json_extract(j.payload,'$.export_fingerprint') NOT GLOB '*[^0-9a-f]*'
 AND json_extract(j.payload,'$.export_folder') GLOB j.id||'/????????????????????'
 AND substr(json_extract(j.payload,'$.export_folder'),length(j.id)+2) NOT GLOB '*[^0-9a-f]*'
 AND json_extract(j.payload,'$.local_count')>0
 AND json_extract(j.payload,'$.local_count')=json_array_length(j.payload,'$.media')
 AND EXISTS(SELECT 1 FROM json_each(j.payload,'$.outputs') o WHERE o.value=a.id)
 AND EXISTS(SELECT 1 FROM json_each(j.payload,'$.media') m WHERE json_extract(m.value,'$.asset_id')=a.id AND json_extract(m.value,'$.file')=a.name)
 AND (
   EXISTS(SELECT 1 FROM private_uploads p WHERE p.owner=a.owner AND p.asset=a.id AND p.state='private' AND p.updated<=? AND length(p.video_id)=11 AND p.video_id NOT GLOB '*[^A-Za-z0-9_-]*')
   OR EXISTS(SELECT 1 FROM records p WHERE p.owner=a.owner AND p.kind='publication' AND json_extract(p.payload,'$.asset_id')=a.id
    AND json_extract(p.payload,'$.status')='Uploaded' AND json_extract(p.payload,'$.upload_status') IN ('uploaded','processed') AND p.updated<=?
    AND length(json_extract(p.payload,'$.video_id'))=11 AND json_extract(p.payload,'$.video_id') NOT GLOB '*[^A-Za-z0-9_-]*')
 )
 AND NOT EXISTS(SELECT 1 FROM private_uploads p WHERE p.owner=a.owner AND p.asset=a.id AND (p.state!='private' OR p.updated>?))
 AND NOT EXISTS(SELECT 1 FROM records p WHERE p.owner=a.owner AND p.kind='publication' AND json_extract(p.payload,'$.asset_id')=a.id
  AND (COALESCE(json_extract(p.payload,'$.status'),'')!='Uploaded' OR COALESCE(json_extract(p.payload,'$.upload_status'),'') NOT IN ('uploaded','processed') OR p.updated>?))
 AND NOT EXISTS(SELECT 1 FROM records ref WHERE ref.owner=a.owner AND ref.kind!='publication'
  AND (json_extract(ref.payload,'$.source_id')=a.id OR json_extract(ref.payload,'$.product_asset_id')=a.id
   OR json_extract(ref.payload,'$.photo_id')=a.id OR json_extract(ref.payload,'$.asset_id')=a.id
   OR (ref.id!=j.id AND (EXISTS(SELECT 1 FROM json_each(ref.payload,'$.outputs') o WHERE o.value=a.id)
    OR EXISTS(SELECT 1 FROM json_each(ref.payload,'$.media') m WHERE json_extract(m.value,'$.asset_id')=a.id)))))
`;
const archiveArgs=(u,cutoff)=>[u.id,cutoff,cutoff,cutoff,cutoff,cutoff];
async function storageSnapshot(e,u){
 const r=await get(e,'SELECT COALESCE(SUM(CASE WHEN owner=? THEN size ELSE 0 END),0) AS used,COALESCE(SUM(size),0) AS total,COUNT(CASE WHEN owner=? THEN 1 END) AS slots FROM assets',u.id,u.id);
 return {used:r.used,limit:USER_LIMIT,totalLimit:TOTAL_LIMIT,fileLimit:FILE_LIMIT,chunk:CHUNK,available:Math.max(0,Math.min(USER_LIMIT-r.used,TOTAL_LIMIT-r.total)),assetSlots:Math.max(0,MAX_ASSETS-r.slots)};
}
async function archiveCandidates(e,u,cutoff){
 return all(e,'SELECT a.id,a.size,j.id AS job_id'+archiveEligible+' ORDER BY a.created,a.id',...archiveArgs(u,cutoff))
}
async function storageStatus(e,u){
 const cutoff=clock()-REVIEW_ARCHIVE_GRACE,s=await storageSnapshot(e,u),rows=await archiveCandidates(e,u,cutoff);
 return {...s,reclaimable:rows.reduce((n,r)=>n+r.size,0),reclaimableSlots:rows.length,policy:'published-review-copies'}
}
async function reclaimReviewStorage(e,u,desired=0,slots=1){
 let s=await storageSnapshot(e,u);desired=Math.min(USER_LIMIT,Math.max(0,desired));slots=Math.min(MAX_ASSETS,Math.max(0,slots));
 if(s.available>=desired&&s.assetSlots>=slots)return s;
 const now=clock(),cutoff=now-REVIEW_ARCHIVE_GRACE,eligible=await archiveCandidates(e,u,cutoff);
 // Select the smallest necessary prefix. Limit a single Worker invocation
 // to a bounded number of SQL statements; later claims may reclaim more.
 let expected=s.available,expectedSlots=s.assetSlots,batch=[];
 for(const r of eligible.slice(0,16)){
  if(expected>=desired&&expectedSlots>=slots)break;
  batch.push(statement(e,'DELETE FROM assets WHERE owner=? AND id=? AND EXISTS(SELECT 1'+archiveEligible+' AND a.id=? AND j.id=?)',u.id,r.id,...archiveArgs(u,cutoff),r.id,r.job_id));
  // Archive metadata transactionally with the bytes. Keep the historical id
  // used by provider receipts, so restoration cannot create duplicate posts.
  batch.push(statement(e,`UPDATE records SET payload=json_set(payload,
   '$.outputs',json((SELECT json_group_array(o.value) FROM json_each(payload,'$.outputs') o WHERE o.value!=?)),
   '$.media',json((SELECT json_group_array(json(CASE WHEN json_extract(m.value,'$.asset_id')=? THEN json_set(m.value,'$.asset_id','','$.rendition','','$.archived_asset_id',?,'$.archived_at',?) ELSE m.value END)) FROM json_each(payload,'$.media') m)),
   '$.status',CASE WHEN EXISTS(SELECT 1 FROM json_each(payload,'$.media') m WHERE COALESCE(json_extract(m.value,'$.asset_id'),'')='' AND COALESCE(json_extract(m.value,'$.archived_asset_id'),'')='') THEN 'Local ready' ELSE 'Ready' END,
   '$.stage',CASE WHEN EXISTS(SELECT 1 FROM json_each(payload,'$.media') m WHERE COALESCE(json_extract(m.value,'$.asset_id'),'')='' AND COALESCE(json_extract(m.value,'$.archived_asset_id'),'')='') THEN 'Local copies waiting' ELSE 'Published copies archived' END
   ),updated=? WHERE owner=? AND id=? AND kind='job' AND NOT EXISTS(SELECT 1 FROM assets WHERE owner=? AND id=?) AND EXISTS(SELECT 1 FROM json_each(payload,'$.outputs') o WHERE o.value=?)`,r.id,r.id,r.id,now,now,u.id,r.job_id,u.id,r.id,r.id));
  expected+=r.size;expectedSlots++;
 }
 if(batch.length){await e.DB.batch(batch);s=await storageSnapshot(e,u)}
 return s;
}
function str(x,max=300,required=false){if(typeof x!=='string'||x.length>max||(required&&!x.trim()))fail('Invalid or missing field.');return x.trim()}
function integer(x,min,max){const n=Number(x);if(!Number.isSafeInteger(n)||n<min||n>max)fail('Invalid number.');return n}
function url(x,required=false){const value=str(x,1800,required);if(value){let u;try{u=new URL(value)}catch{fail('Enter a valid HTTPS URL.')};if(u.protocol!=='https:'||u.username||u.password)fail('Enter a valid HTTPS URL.')}return value}
const kinds={
 product:{label:'name',fields:{catalog_key:[160],name:[120,1],brand:[100],category:[100],product_url:['url'],photo_id:['asset'],price_cents:['number',0,100000000],facts:[3000],evidence:[1800],rights:[1800],status:['enum','Research','Ready','Archived']}},
 affiliate:{label:'name',fields:{catalog_key:[160],name:[160,1],product_id:['ref','product'],program:[120,1],destination:['enum','Affiliate link','Platform product tag'],affiliate_url:['url'],product_tag:[160],terms_url:['url'],approval_ref:[500],status:['enum','Prospect','Approved','Paused','Expired'],valid_until:[20],commission_type:['enum','Percent','Fixed'],commission_bps:['number',0,10000],base_cents:['number',0,100000000],fixed_cents:['number',0,100000000],estimate_mode:['enum','Not set','Scenario'],ctr_bps:['number',0,10000],conversion_bps:['number',0,10000],cost_per_1k_cents:['number',0,100000000],notes:[2000]}},
 ugc:{label:'name',fields:{name:[160,1],brand:[120,1],product_id:['ref','product'],partner_id:['ref','partner'],contact:[200],status:['enum','Prospect','Negotiating','Booked','In production','Submitted','Accepted','Paid','Closed'],relationship:['enum','Paid','Gifted','Other brand arrangement'],fee_cents:['number',0,100000000],deliverables_count:['number',1,20],due:[20],usage:[2000],license_end:[20],revision_limit:['number',0,20],brief:[3000],rights:[1800],agreement:[1000],notes:[2000]}},
 deliverable:{label:'name',fields:{name:[160,1],ugc_id:['ref','ugc'],format:['enum','Vertical video','Raw footage','Photo','Carousel','Script','Other'],status:['enum','Planned','In production','Review','Revision','Accepted','Delivered'],due:[20],job_id:['ref','job'],asset_id:['asset'],delivery_url:['url'],acceptance:[1000],revisions:['number',0,20],notes:[1500]}},

 channel:{label:'name',fields:{name:[120,1],platform:['enum','YouTube','TikTok','Instagram','Facebook','Snapchat','X','Other'],handle:[160,1],url:['url'],notes:[2000]}},
 campaign:{label:'name',fields:{name:[160,1],partner:[120],model:['enum','CPM','Per post','Affiliate','Retainer','Other'],rate_cents:['number',0,100000000],budget_cents:['number',0,100000000],status:['enum','Research','Active','Paused','Complete'],brief_url:['url'],rights:[2000],requirements:[4000],preapproval:['enum','Unknown','Required','Not required'],preapproval_evidence:[1000]}},
 partner:{label:'name',fields:{name:[160,1],contact:[200],url:['url'],status:['enum','Prospect','Active','Paused','Closed'],terms:[3000]}},
 post:{label:'title',fields:{title:[160,1],channel_id:['ref','channel'],campaign_id:['ref','campaign'],product_id:['ref','product'],affiliate_id:['ref','affiliate'],ugc_id:['ref','ugc'],job_id:['ref','job'],asset_id:['asset'],status:['enum','Draft','Scheduled','Published','Submitted','Approved','Rejected'],scheduled_at:[50],published_url:['url'],caption:[4000],disclosure:[300],views:['number',0,1000000000],engaged_views:[10],stayed_to_watch:[6],avg_view_pct:[7],clicks:['number',0,1000000000],orders:['number',0,1000000000],metric_source:[200],metrics_as_of:[20],notes:[1500]}},
 job:{label:'title',fields:{title:[160,1],campaign_id:['ref','campaign'],format:['enum','carousel','promo','clip'],product_id:['ref','product'],affiliate_id:['ref','affiliate'],ugc_id:['ref','ugc'],product_asset_id:['asset'],creative_angle:[100],affiliate_url:['url'],product_tag:[160],source_id:['asset'],local_source_id:['local'],rights:[2000,1],brief:[6000,1],slides:[6000],clip_profile:['enum',...CLIP_PROFILE_NAMES],clip_strategy:['enum','Best moments','More clips','Comedy first'],clip_seconds:['number',3,180],trim_start:['number',0,86400],trim_end:['number',0,86400],focus_at:['number',0,86400],max_clips:['number',1,20],caption_mode:['enum','Off','Auto speech','Provided SRT'],subtitle_text:[10000],crop:['enum','Fit with blur','Fill center','Fit','Smart reframe','Adaptive scene'],caption_style:['enum','Bold','Clean','Yellow','Native'],selection:['enum','Highlights','Sequential'],hook:[130],export_mode:['enum','Cloud and local','Local only'],retain_audio:['enum','Mute','Retain authorized audio'],status:['enum','Queued','Rendering','Ready','Local ready','Failed'],monetization:['enum','none','paid_campaign','affiliate'],offer_id:[300],disclosure:[300]}},
 ledger:{label:'name',fields:{name:[160,1],campaign_id:['ref','campaign'],product_id:['ref','product'],affiliate_id:['ref','affiliate'],ugc_id:['ref','ugc'],post_id:['ref','post'],direction:['enum','Income','Expense','Refund'],network:[120],transaction_id:[200],amount_cents:['number',0,100000000],status:['enum','Pending','Settled','Reversed'],date:[50,1],reference:[500],notes:[1500]}}
};
async function normalize(e,user,kind,input,refCache=null,allowURL=false){
 const spec=kinds[kind];if(!spec||!input||typeof input!=='object'||Array.isArray(input))fail('Invalid record.');
 const data={};for(const [name,rule] of Object.entries(spec.fields)){
  const x=input[name]??(rule[0]==='number'?Math.max(0,rule[1]):rule[0]==='enum'?rule[1]:'');
  if(rule[0]==='number')data[name]=integer(x,rule[1],rule[2]);
  else if(rule[0]==='enum'){if(!rule.slice(1).includes(x))fail('Invalid option: '+name);data[name]=x}
  else if(rule[0]==='url')data[name]=url(x);
  else if(rule[0]==='ref'){data[name]=str(x,64);if(x&&!(refCache?refCache.get(rule[1]+':'+x):await get(e,'SELECT id FROM records WHERE id=? AND owner=? AND kind=?',x,user.id,rule[1])))fail('Referenced item not found.')}
  else if(rule[0]==='local'){data[name]=str(x,64);if(x&&!await get(e,'SELECT id FROM local_sources WHERE id=? AND owner=? AND (seen>? OR EXISTS(SELECT 1 FROM renderer_state WHERE owner=local_sources.owner AND seen>?))',x,user.id,clock()-300000,clock()-ONLINE))fail('Local source is not currently connected.')}
  else if(rule[0]==='asset'){data[name]=str(x,64);if(x&&!await get(e,"SELECT id FROM assets WHERE id=? AND owner=? AND state='ready'",x,user.id))fail('Media not found.')}
  else data[name]=str(x,rule[0],!!rule[1]);
 }
 const dated={affiliate:['valid_until'],ugc:['due','license_end'],deliverable:['due'],post:['metrics_as_of'],ledger:['date']};
 for(const k of dated[kind]||[]){if(data[k]&&(!/^\d{4}-\d{2}-\d{2}$/.test(data[k])||Number.isNaN(Date.parse(data[k]))||new Date(data[k]).toISOString().slice(0,10)!==data[k]))fail('Use a valid YYYY-MM-DD date.')}
 if(kind==='campaign'&&data.preapproval!=='Unknown'&&!data.preapproval_evidence)fail('Document the actual campaign preapproval requirement from the brief.');
 if(kind==='product'&&data.status==='Ready'){
  const facts=data.facts.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  if(new Set(facts).size<2||facts.some(x=>x.length>160)||!data.evidence||!data.rights)fail('Ready products need at least two distinct verified facts (160 characters each), evidence and rights.');
 }
 if(kind==='product'&&data.photo_id&&!await get(e,"SELECT id FROM assets WHERE id=? AND owner=? AND mime LIKE 'image/%'",data.photo_id,user.id))fail('Product photo must be an image.');
 if(kind==='affiliate'){
  if(!data.product_id)fail('Choose a product.');
  if(data.status==='Approved'&&(!data.approval_ref||(data.destination==='Affiliate link'?!data.affiliate_url:!data.product_tag)))fail('An approved offer needs evidence and the authorized link or product tag.');
  if(data.estimate_mode==='Scenario'&&data.commission_type==='Percent'&&!data.base_cents)fail('Scenario needs a commissionable order value.');
 }
 if(kind==='ugc'&&['Booked','In production','Submitted','Accepted','Paid'].includes(data.status)&&(!data.agreement||!data.rights||!data.due||(data.relationship==='Paid'&&!data.fee_cents)))fail('Booked paid UGC requires a fee, agreement, rights evidence and a due date.');
 if(kind==='deliverable'){
  if(!data.ugc_id)fail('Choose the UGC deal.');
  if(['Accepted','Delivered'].includes(data.status)&&!data.acceptance)fail('Record the acceptance/delivery evidence.');
 }
 if((kind==='ledger'&&data.post_id)||(kind==='post'&&data.job_id)){
  const sourceKind=kind==='ledger'?'post':'job',sourceId=kind==='ledger'?data.post_id:data.job_id;
  const row=refCache?refCache.get(sourceKind+':'+sourceId):await get(e,'SELECT payload FROM records WHERE owner=? AND kind=? AND id=?',user.id,sourceKind,sourceId);
  if(!row)fail('Attribution source not found.');
  const source=JSON.parse(row.payload);
  for(const k of ['product_id','affiliate_id','ugc_id','campaign_id']){
   if(!Object.hasOwn(data,k)||!source[k])continue;
   if(data[k]&&data[k]!==source[k])fail('Attribution does not match the linked '+sourceKind+'.');data[k]=source[k]
  }
  if(kind==='post'&&!data.disclosure&&source.disclosure)data.disclosure=source.disclosure;
 }
 if(kind==='job'&&data.affiliate_id&&data.ugc_id)fail('Choose one commercial relationship per job.');
 if(data.affiliate_id){
  const row=refCache?refCache.get('affiliate:'+data.affiliate_id):await get(e,"SELECT payload FROM records WHERE id=? AND owner=? AND kind='affiliate'",data.affiliate_id,user.id);
  if(!row)fail('Affiliate attribution is unavailable.');const offer=JSON.parse(row.payload);
  if(data.product_id&&data.product_id!==offer.product_id)fail('Affiliate offer belongs to a different product.');
  if(Object.hasOwn(data,'product_id'))data.product_id=offer.product_id;
  if(kind==='job'){
   if(offer.status!=='Approved'||offer.valid_until&&offer.valid_until<new Date(clock()).toISOString().slice(0,10))fail('Affiliate offer is not currently approved.');
   data.monetization='affiliate';data.offer_id=data.affiliate_id;data.affiliate_url=offer.destination==='Affiliate link'?offer.affiliate_url:'';data.product_tag=offer.product_tag||'';data.disclosure=data.disclosure||'Ad • I may earn a commission.';
  }
 }
 if(data.ugc_id&&(data.product_id||kind==='job')){
  const row=refCache?refCache.get('ugc:'+data.ugc_id):await get(e,"SELECT payload FROM records WHERE id=? AND owner=? AND kind='ugc'",data.ugc_id,user.id);
  if(!row)fail('UGC attribution is unavailable.');const deal=JSON.parse(row.payload);if(deal.product_id&&data.product_id&&deal.product_id!==data.product_id)fail('UGC deal belongs to a different product.');
  if(kind==='job'){if(!['Booked','In production','Submitted','Accepted'].includes(deal.status))fail('Book the UGC deal before production.');data.product_id=data.product_id||deal.product_id;data.monetization='paid_campaign';data.offer_id=data.ugc_id;data.disclosure=data.disclosure||(deal.relationship==='Gifted'?'Ad • Product provided by brand.':deal.relationship==='Other brand arrangement'?'Ad • Brand collaboration.':'Ad • Paid brand content.')}
 }
 if(kind==='job'&&data.product_asset_id&&!await get(e,"SELECT id FROM assets WHERE id=? AND owner=? AND mime LIKE 'image/%'",data.product_asset_id,user.id))fail('Product photo must be an image.');
 if(kind==='post'&&(data.affiliate_id||data.ugc_id)&&!data.disclosure)fail('Commercial post requires a clear disclosure.');
 if(kind==='ledger'&&data.network&&!data.transaction_id)fail('Supply a transaction ID for an imported network payment.');
 if(kind==='ledger'&&data.status==='Settled'&&!data.reference&&!data.transaction_id)fail('Provide receipt, statement or actual payment reference.');
 if(kind==='post'&&['Published','Submitted','Approved'].includes(data.status)&&!data.published_url)fail('A public post URL is required for this status.');
 if(kind==='post'){
  for(const [k,max,pattern] of [['engaged_views',1000000000,/^\d+$/],['stayed_to_watch',100,/^\d+(?:\.\d{1,2})?$/],['avg_view_pct',1000,/^\d+(?:\.\d{1,2})?$/]]){
   if(data[k]!==''&&(!pattern.test(data[k])||Number(data[k])>max))fail('Invalid recorded metric: '+k);
  }
  if([data.engaged_views,data.stayed_to_watch,data.avg_view_pct].some(v=>v!=='')&&(!data.metric_source||!data.metrics_as_of))fail('Provide the actual analytics source and reporting date.');
 }

 if(kind==='job'&&data.campaign_id){
  const campaign=await ownedRecord(e,user,'campaign',data.campaign_id);
  if(campaign.status!=='Active'||!campaign.rights||campaign.rights.startsWith('NOT VERIFIED'))fail('Activate the campaign only after confirming its exact source rights.');
  if(data.affiliate_id||data.ugc_id)fail('Choose a single paid attribution source for this job.');
  data.monetization='paid_campaign';data.offer_id=data.campaign_id;data.disclosure=data.disclosure||'Ad • Paid clipping campaign.';
 }
 if(kind==='job'&&data.monetization!=='none'&&(!data.offer_id||!data.disclosure))fail('Commercial jobs need an offer and a disclosure.');
 if(kind==='job'&&data.format==='clip'){
  if(Object.hasOwn(input,'clip_profile')||data.caption_style==='Native'){
   data.required_renderer_version=MODERN_CLIP_VERSION;
   if(input.clip_seconds==null)data.clip_seconds=CLIP_PROFILES[data.clip_profile];
   if(input.max_clips==null)data.max_clips=5;
   if(input.caption_style==null)data.caption_style='Native';
   if(input.crop==null)data.crop='Smart reframe';
  }
  if(Object.hasOwn(input,'clip_strategy')||data.crop==='Adaptive scene'||(data.clip_profile==='YouTube Shorts'&&data.clip_seconds>=50&&data.selection==='Highlights')){
   data.required_renderer_version=EDITORIAL_CLIP_VERSION;
   if(input.crop==null)data.crop='Adaptive scene';
   if(input.caption_style==null)data.caption_style='Native';
  }
  if(allowURL){
   requireOwner(user);let source;try{source=youtubeLink(input.youtube_url)}catch(e){fail(e.message)}
   data.youtube_url=source.url;
  }
  if([data.source_id,data.local_source_id,data.youtube_url].filter(Boolean).length!==1)fail('Select exactly one authorized source.');
  if(data.source_id&&!await get(e,"SELECT id FROM assets WHERE id=? AND owner=? AND mime LIKE 'video/%'",data.source_id,user.id))fail('Source must be video.');
  if(data.trim_end&&data.trim_end<=data.trim_start)fail('Trim end must exceed trim start.');
  if(data.focus_at&&(data.focus_at<data.trim_start||data.trim_end&&data.focus_at>data.trim_end))fail('Focused moment must be inside the search range.');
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
function record(r){const {agent_claim,agent_receipt,agent_finish_hash,draft_thumbnails,...p}=JSON.parse(r.payload);return {id:r.id,kind:r.kind,...p,created:r.created,updated:r.updated}}
function jobSummary(r){const j=record(r);return {id:j.id,kind:j.kind,title:j.title,format:j.format,clip_profile:j.clip_profile||'Universal',required_renderer_version:j.required_renderer_version||0,youtube_url:j.youtube_url||'',status:j.status,created:j.created,updated:j.updated,stage:j.stage||'',progress:j.progress||0,attempts:j.attempts||0,local_count:j.local_count||0,output_count:j.output_count??(j.outputs||[]).length,media_count:j.media_count??(j.media||[]).length,archived_count:j.archived_count??(j.media||[]).filter(m=>m.archived_asset_id&&!m.asset_id).length,waiting_count:j.waiting_count??(j.media||[]).filter(m=>!m.asset_id&&!m.archived_asset_id).length,export_folder:j.export_folder||'',failure:(j.failure||'').slice(0,300),processing_ms:processingTiming(j.processing_ms),offer_id:j.offer_id||'',product_id:j.product_id||'',affiliate_id:j.affiliate_id||'',ugc_id:j.ugc_id||''}}
const defaults={enabled:false,rights:'',brief:'',clip_profile:'Universal',clip_seconds:35,max_clips:5,caption_mode:'Auto speech',crop:'Smart reframe',caption_style:'Native',selection:'Highlights',retain_audio:'Mute',export_mode:'Local only'};
async function automation(e,u){const r=await get(e,'SELECT payload FROM automation_settings WHERE owner=?',u.id);const saved=r?JSON.parse(r.payload):{};const {url_capable,renderer_version,...preset}=saved;return {...defaults,...preset}}
async function saveAutomation(req,e,u){
 const x=await smallJSON(req,10000);if(typeof x.enabled!=='boolean')fail('Invalid automation setting.');
 const settings={enabled:x.enabled};
 for(const k of ['rights','brief'])settings[k]=str(x[k]||'',1800,x.enabled);
 if(x.enabled&&x.authorized!==true)fail('Confirm commercial-use rights for the entire inbox.');
 for(const k of ['clip_seconds','max_clips']){const rule=kinds.job.fields[k];settings[k]=integer(x[k]??(k==='clip_seconds'&&Object.hasOwn(CLIP_PROFILES,x.clip_profile)?CLIP_PROFILES[x.clip_profile]:defaults[k]),rule[1],rule[2])}
 for(const k of ['clip_profile','caption_mode','crop','caption_style','selection','retain_audio','export_mode',...(Object.hasOwn(x,'clip_strategy')?['clip_strategy']:[])]){
  const v=x[k]??(k==='caption_style'&&Object.hasOwn(x,'clip_profile')?'Native':k==='crop'&&Object.hasOwn(x,'clip_strategy')?'Adaptive scene':k==='crop'&&Object.hasOwn(x,'clip_profile')?'Smart reframe':defaults[k]);if(!kinds.job.fields[k].slice(1).includes(v))fail('Invalid automation preset.');settings[k]=v;
 }
 if(settings.caption_mode==='Provided SRT')fail('Use Auto speech (matching SRT takes precedence) or Off.');
 if(settings.retain_audio==='Retain authorized audio'&&x.enabled&&x.audio_authorized!==true)fail('Confirm audio rights.');
 await write(e,"INSERT INTO automation_settings VALUES(?,?,?) ON CONFLICT(owner) DO UPDATE SET payload=json_set(excluded.payload,'$.url_capable',COALESCE(json_extract(automation_settings.payload,'$.url_capable'),0),'$.renderer_version',COALESCE(json_extract(automation_settings.payload,'$.renderer_version'),0)),updated=excluded.updated",u.id,JSON.stringify(settings),clock());
 return json(settings);
}
async function deviceState(e,u){const [d,key]=await Promise.all([get(e,"SELECT r.seen,r.allow_auto,COALESCE(json_extract(a.payload,'$.url_capable'),0) AS url_capable,COALESCE(json_extract(a.payload,'$.renderer_version'),0) AS renderer_version FROM renderer_state r LEFT JOIN automation_settings a ON a.owner=r.owner WHERE r.owner=?",u.id),get(e,'SELECT hash FROM agent_keys WHERE owner=?',u.id)]);return {connected:!!key,online:!!key&&!!d&&d.seen>clock()-ONLINE,seen:d?.seen||0,renderer_version:d?.renderer_version||0,allow_auto:!!key&&!!d?.allow_auto,allow_url:!!key&&!!d&&d.seen>clock()-ONLINE&&!!d.url_capable&&u.role==='owner'}}
async function recoverExpired(e,u){
 const cutoff=clock()-LEASE;
 const stale=await get(e,"SELECT id FROM records WHERE owner=? AND kind='job' AND json_extract(payload,'$.status')='Rendering' AND NOT EXISTS(SELECT 1 FROM agent_claims WHERE job=records.id AND owner=? AND created>?) LIMIT 1",u.id,u.id,cutoff);
 if(!stale)return;
 await e.DB.batch([
  statement(e,`UPDATE records SET payload=json_remove(json_set(payload,'$.status',CASE WHEN COALESCE(json_extract(payload,'$.attempts'),1)>=3 THEN CASE WHEN json_extract(payload,'$.review_retry')=1 THEN 'Local ready' ELSE 'Failed' END ELSE 'Queued' END,'$.stage','Connection interrupted','$.progress',0,'$.failure',CASE WHEN COALESCE(json_extract(payload,'$.attempts'),1)>=3 THEN 'Renderer disconnected three times. Check the local renderer and retry.' ELSE 'Renderer disconnected; queued for automatic recovery.' END),'$.agent_claim'),updated=? WHERE owner=? AND kind='job' AND json_extract(payload,'$.status')='Rendering' AND NOT EXISTS(SELECT 1 FROM agent_claims WHERE job=records.id AND owner=? AND created>?)`,clock(),u.id,u.id,cutoff),
  statement(e,'DELETE FROM agent_claims WHERE owner=? AND created<=?',u.id,cutoff)
 ]);
}
async function production(e,u,recover=true){
 if(recover){await recoverExpired(e,u);await retireLegacySamples(e,u)}
 const [jobs,local,device,preset]=await Promise.all([all(e,`SELECT id,kind,created,updated,json_object('title',json_extract(payload,'$.title'),'format',json_extract(payload,'$.format'),'clip_profile',json_extract(payload,'$.clip_profile'),'required_renderer_version',json_extract(payload,'$.required_renderer_version'),'youtube_url',json_extract(payload,'$.youtube_url'),'status',json_extract(payload,'$.status'),'stage',json_extract(payload,'$.stage'),'progress',json_extract(payload,'$.progress'),'attempts',json_extract(payload,'$.attempts'),'local_count',json_extract(payload,'$.local_count'),'output_count',COALESCE(json_array_length(payload,'$.outputs'),0),'media_count',COALESCE(json_array_length(payload,'$.media'),0),'archived_count',(SELECT COUNT(*) FROM json_each(records.payload,'$.media') m WHERE COALESCE(json_extract(m.value,'$.archived_asset_id'),'')!='' AND COALESCE(json_extract(m.value,'$.asset_id'),'')=''),'waiting_count',(SELECT COUNT(*) FROM json_each(records.payload,'$.media') m WHERE COALESCE(json_extract(m.value,'$.asset_id'),'')='' AND COALESCE(json_extract(m.value,'$.archived_asset_id'),'')=''),'export_folder',json_extract(payload,'$.export_folder'),'offer_id',json_extract(payload,'$.offer_id'),'product_id',json_extract(payload,'$.product_id'),'affiliate_id',json_extract(payload,'$.affiliate_id'),'ugc_id',json_extract(payload,'$.ugc_id'),'failure',substr(json_extract(payload,'$.failure'),1,300),'processing_ms',json_extract(payload,'$.processing_ms')) AS payload FROM records WHERE owner=? AND kind='job' ORDER BY created DESC LIMIT 1000`,u.id),all(e,'SELECT id,name,size,has_srt FROM local_sources WHERE owner=? AND (seen>? OR EXISTS(SELECT 1 FROM renderer_state WHERE owner=local_sources.owner AND seen>?)) ORDER BY name',u.id,clock()-300000,clock()-ONLINE),deviceState(e,u),automation(e,u)]);
 const result={job:jobs.map(jobSummary),local,device:{...device,seen:0},preset};return {...result,revision:await digest(JSON.stringify(result))};
}
async function workspace(e,u){
 const [p,stats,assets,links,uploads,rows,team,invites]=await Promise.all([production(e,u),storageStatus(e,u),all(e,'SELECT id,name,mime,size,rights,state,created FROM assets WHERE owner=? ORDER BY created DESC LIMIT 200',u.id),all(e,'SELECT id,provider,channel,title,updated FROM oauth_links WHERE owner=?',u.id),all(e,'SELECT channel,asset,state,video_id,updated FROM private_uploads WHERE owner=? ORDER BY updated DESC LIMIT 200',u.id),all(e,"SELECT * FROM records WHERE owner=? AND kind NOT IN ('job','publication_tracking') ORDER BY updated DESC LIMIT 1000",u.id),u.role==='owner'?all(e,"SELECT id,name,created,disabled FROM users WHERE role='member' ORDER BY created DESC LIMIT 500"):[],u.role==='owner'?all(e,'SELECT hash AS id,name,used,created,expires FROM invites ORDER BY created DESC LIMIT 100'):[]]);
 const publications=(await all(e,"SELECT * FROM records WHERE owner=? AND kind='publication' ORDER BY updated DESC LIMIT 200",u.id)).map(record);
 const out={...p,publications,me:{...u,storage:stats,youtube:googleReady(e),oauth_key_ready:oauthKeyReady(e)},assets:assets.map(publicAsset),links,privateUploads:uploads,members:team,invites,channel:[],campaign:[],partner:[],post:[],ledger:[],product:[],affiliate:[],ugc:[],deliverable:[]};
 for(const r of rows)if(Array.isArray(out[r.kind]))out[r.kind].push(record(r));
 out.commerce=commerceSummary(out);return out;
}
async function jobAction(req,e,u,id,action){
 if(!/^[a-f0-9-]{36,64}$/.test(id))fail('Not found.',404);
 const row=await get(e,"SELECT * FROM records WHERE id=? AND owner=? AND kind='job'",id,u.id);
 if(!row)fail('Not found.',404);const j=record(row);
 if(action==='recut'){
  if(j.format!=='clip'||!['Ready','Local ready','Failed','Canceled'].includes(j.status))fail('Choose a completed, failed or canceled clip job.',409);
  const x=await smallJSON(req,5000);
  if(!Object.hasOwn(CLIP_PROFILES,x.clip_profile))fail('Choose a platform profile.');
  const settings={clip_profile:x.clip_profile,...(Object.hasOwn(x,'clip_strategy')?{clip_strategy:x.clip_strategy}:{}),clip_seconds:x.clip_seconds??CLIP_PROFILES[x.clip_profile],max_clips:x.max_clips??j.max_clips??5,crop:x.crop??(Object.hasOwn(x,'clip_strategy')?'Adaptive scene':'Smart reframe'),caption_style:x.caption_style??'Native',export_mode:x.export_mode??'Cloud and local'};
  // A focused re-cut explicitly sets a source range. It never mutates a prior export.
  if(Object.hasOwn(x,'trim_start'))settings.trim_start=integer(x.trim_start,0,86400);
  if(Object.hasOwn(x,'trim_end'))settings.trim_end=integer(x.trim_end,0,86400);
  settings.focus_at=Object.hasOwn(x,'focus_at')?integer(x.focus_at,0,86400):0;
  // Avoid interpreting a legacy/defaulted strategy field as explicitly requested.
  const original={...j};if(!Object.hasOwn(x,'clip_strategy')&&(j.required_renderer_version||0)<13)delete original.clip_strategy;

  const data=await normalize(e,u,'job',{...original,...settings,status:'Queued'},null,!!j.youtube_url);
  data.stage='Waiting for renderer V'+(data.required_renderer_version||MODERN_CLIP_VERSION)+'+ (editorial profile)';
  data.recut_of=id;
  const recutId=await digest(u.id+':recut:'+id+':'+JSON.stringify(data));
  return json(await insertDeterministic(e,u,'job',recutId,data),201);
 }
 if(action==='cancel'){
  const r=await write(e,"UPDATE records SET payload=json_remove(json_set(payload,'$.status',CASE WHEN json_extract(payload,'$.review_retry')=1 THEN 'Local ready' ELSE 'Canceled' END,'$.stage','Canceled','$.progress',0),'$.agent_claim','$.review_retry','$.review_file'),updated=? WHERE id=? AND owner=? AND json_extract(payload,'$.status') IN ('Queued','Rendering')",clock(),id,u.id);
  if(!changes(r))fail('Job is no longer cancelable.',409);await write(e,'DELETE FROM agent_claims WHERE job=? AND owner=?',id,u.id);return json({ok:true})
 }
 if(action==='restore-clip'){
  const x=await smallJSON(req,2500),index=integer(x.index,0,24),m=j.media?.[index];
  if(!m||await draftId(u,id,index,m)!==x.id)fail('Draft not found.',404);
  if(m.asset_id&&await get(e,"SELECT id FROM assets WHERE id=? AND owner=? AND state='ready' AND mime LIKE 'video/%'",m.asset_id,u.id))return json({ok:true,existing:true,asset_id:m.asset_id});
  if(!verifiedDraft(j,id,m))fail('This draft does not have a verified local master.',409);
  if(j.review_retry===true&&j.review_file===m.file&&['Queued','Rendering'].includes(j.status))return json({ok:true,review_only:true,pending:true});
  if(!['Ready','Local ready','Failed','Canceled'].includes(j.status))fail('Wait for the existing job to finish.',409);
  // Reclaim only already-published cache copies. Keep every unposted draft.
  // Targeted review is allowed even if another sibling remains unavailable.
  await reclaimReviewStorage(e,u,Math.min(FILE_LIMIT,Math.max(768*1024,Math.ceil(Number(m.duration||0)*55000))),1);
  const now=clock(),r=await e.DB.batch([
   statement(e,`UPDATE records SET payload=json_remove(json_set(payload,'$.status','Queued','$.stage','Restoring selected draft','$.progress',0,'$.attempts',0,'$.failure','','$.review_retry',json('true'),'$.review_file',?,'$.restore_archived',json('true'),'$.required_renderer_version',MAX(COALESCE(json_extract(payload,'$.required_renderer_version'),0),?)),'$.agent_claim','$.agent_receipt','$.agent_finish_hash'),updated=? WHERE id=? AND owner=? AND kind='job' AND json_extract(payload,'$.status') IN ('Ready','Local ready','Failed','Canceled') AND json_extract(payload,'$.export_fingerprint')=? AND json_extract(payload,'$.media['||?||'].file')=?`,m.file,DRAFT_RESTORE_VERSION,now,id,u.id,j.export_fingerprint,String(index),m.file),
   statement(e,"DELETE FROM assets WHERE owner=? AND state='uploading' AND id IN (SELECT asset FROM render_uploads WHERE owner=? AND job=?) AND EXISTS(SELECT 1 FROM records WHERE id=? AND owner=? AND updated=? AND json_extract(payload,'$.status')='Queued' AND json_extract(payload,'$.review_retry')=1)",u.id,u.id,id,id,u.id,now)
  ]);
  if(!changes(r[0]))fail('Draft changed; refresh and try again.',409);
  return json({ok:true,review_only:true,pending:true});
 }
 if(action==='retry-review'){
  // Upload only missing review copies from a previously verified local export.
  // A retry must not re-download, re-edit, or discard already available media.
  const options=req.body?await smallJSON(req,2000):{},restoreArchives=options.restore_archived===true;
  let archived=(j.media||[]).some(m=>!m.asset_id&&m.archived_asset_id);
  if(j.local_count>0&&typeof j.export_folder==='string'&&new RegExp('^'+id+'/[a-f0-9]{20}$').test(j.export_folder)&&(['Local ready','Failed','Canceled'].includes(j.status)||(j.status==='Ready'&&archived&&restoreArchives))){
   if(!restoreArchives){
    const waiting=(j.media||[]).filter(m=>!m.asset_id&&!m.archived_asset_id).length;
    if(waiting){
     await reclaimReviewStorage(e,u,Math.min(USER_LIMIT,waiting*FILE_LIMIT),waiting);
     const latest=await get(e,'SELECT payload FROM records WHERE owner=? AND id=?',u.id,id);
     archived=(JSON.parse(latest.payload).media||[]).some(m=>!m.asset_id&&m.archived_asset_id)
    }
   }
   const now=clock(),r=await e.DB.batch([
    statement(e,"UPDATE records SET payload=json_remove(json_set(payload,'$.status','Queued','$.stage','Waiting to restore local review copies (renderer v10+)','$.progress',0,'$.attempts',0,'$.failure','','$.export_mode','Cloud and local','$.review_retry',json('true'),'$.restore_archived',json(?),'$.storage_wait_bytes',0,'$.required_renderer_version',MAX(COALESCE(json_extract(payload,'$.required_renderer_version'),0),?)),'$.agent_claim','$.agent_receipt','$.agent_finish_hash','$.review_file'),updated=? WHERE id=? AND owner=? AND kind='job' AND (json_extract(payload,'$.status') IN ('Local ready','Failed','Canceled') OR (json_extract(payload,'$.status')='Ready' AND ?=1)) AND json_extract(payload,'$.export_folder')=? AND COALESCE(json_extract(payload,'$.local_count'),0)>0",JSON.stringify(restoreArchives),archived?REVIEW_STORAGE_VERSION:10,now,id,u.id,archived&&restoreArchives?1:0,j.export_folder),
    // Only incomplete temporary cloud chunks belonging to this exact job.
    // The local export is the source of truth; complete assets never get removed.
    statement(e,"DELETE FROM assets WHERE owner=? AND state='uploading' AND id IN (SELECT asset FROM render_uploads WHERE owner=? AND job=?) AND EXISTS(SELECT 1 FROM records WHERE id=? AND owner=? AND updated=? AND json_extract(payload,'$.status')='Queued' AND json_extract(payload,'$.review_retry')=1)",u.id,u.id,id,id,u.id,now)
   ]);
   if(!changes(r[0]))fail('Job changed; refresh and try again.',409);return json({ok:true,review_only:true});
  }
  if(!j.youtube_url||restoreArchives)fail('Select a local export or failed URL import.',409);
  const r=await write(e,"UPDATE records SET payload=json_remove(json_set(payload,'$.status','Queued','$.stage',CASE WHEN instr(COALESCE(json_extract(payload,'$.failure'),''),'metadata_errors')>0 THEN 'Waiting for renderer v11+ (audio compatibility)' ELSE 'Waiting for renderer' END,'$.required_renderer_version',CASE WHEN COALESCE(json_extract(payload,'$.required_renderer_version'),0)>=19 OR json_extract(payload,'$.clip_strategy')='Comedy first' THEN MAX(22,COALESCE(json_extract(payload,'$.required_renderer_version'),0)) WHEN instr(COALESCE(json_extract(payload,'$.failure'),''),'metadata_errors')>0 THEN MAX(11,COALESCE(json_extract(payload,'$.required_renderer_version'),0)) ELSE COALESCE(json_extract(payload,'$.required_renderer_version'),0) END,'$.progress',0,'$.attempts',0,'$.failure','','$.export_mode','Cloud and local'),'$.agent_claim','$.agent_receipt','$.agent_finish_hash'),updated=? WHERE id=? AND owner=? AND kind='job' AND json_extract(payload,'$.status') IN ('Failed','Canceled')",clock(),id,u.id);
  if(!changes(r))fail('Job cannot be retried in its current state.',409);return json({ok:true});
 }
 if(action==='retry'){
  const r=await write(e,"UPDATE records SET payload=json_remove(json_set(payload,'$.status','Queued','$.stage',CASE WHEN instr(COALESCE(json_extract(payload,'$.failure'),''),'metadata_errors')>0 THEN 'Waiting for renderer v11+ (audio compatibility)' ELSE 'Waiting' END,'$.required_renderer_version',CASE WHEN COALESCE(json_extract(payload,'$.required_renderer_version'),0)>=19 OR json_extract(payload,'$.clip_strategy')='Comedy first' THEN MAX(22,COALESCE(json_extract(payload,'$.required_renderer_version'),0)) WHEN instr(COALESCE(json_extract(payload,'$.failure'),''),'metadata_errors')>0 THEN MAX(11,COALESCE(json_extract(payload,'$.required_renderer_version'),0)) ELSE COALESCE(json_extract(payload,'$.required_renderer_version'),0) END,'$.progress',0,'$.attempts',0,'$.failure',''),'$.agent_claim','$.agent_receipt','$.agent_finish_hash'),updated=? WHERE id=? AND owner=? AND json_extract(payload,'$.status') IN ('Failed','Canceled')",clock(),id,u.id);
  if(!changes(r))fail('Job cannot be retried in its current state.',409);return json({ok:true})
 }
 fail('Not found.',404)
}

const QUALITY_SIGNALS=['hook','payoff','coherence','pacing','boundary','comedy','context','timing'];
const SHOT_MODES=['speaker','context','facecam+context','portrait'];
function processingTiming(x){
 if(!x||typeof x!=='object'||Array.isArray(x))return {};
 const out={};for(const k of ['acquire','transcribe','select','render','review_upload','total'])if(Number.isSafeInteger(x[k])&&x[k]>=0&&x[k]<=86400000)out[k]=x[k];
 if(typeof x.transcript_cache_hit==='boolean')out.transcript_cache_hit=x.transcript_cache_hit;
 return out
}
function editorialMetadata(m){
 const q={};
 if(Number.isFinite(m.source_start)&&m.source_start>=0&&m.source_start<=86400)q.source_start=Math.round(m.source_start*1000)/1000;
 if(Number.isFinite(m.source_end)&&m.source_end>=0&&m.source_end<=86600&&m.source_end>=(q.source_start??0))q.source_end=Math.round(m.source_end*1000)/1000;
 if(m.boundary_confidence!=null&&Number.isInteger(m.boundary_confidence)&&m.boundary_confidence>=0&&m.boundary_confidence<=100)q.boundary_confidence=m.boundary_confidence;
 if(Array.isArray(m.quality_flags))q.quality_flags=m.quality_flags.filter(v=>typeof v==='string').slice(0,8).map(v=>v.slice(0,120));
 if(m.signals&&typeof m.signals==='object'&&!Array.isArray(m.signals))q.signals=Object.fromEntries(QUALITY_SIGNALS.filter(k=>Number.isInteger(m.signals[k])&&m.signals[k]>=0&&m.signals[k]<=100).map(k=>[k,m.signals[k]]));
 if(Array.isArray(m.beat_timeline)){
  const beats=[];let previous=-1;
  for(const x of m.beat_timeline.slice(0,16)){
   if(!x||!['comic','content'].includes(x.kind)||!Number.isFinite(x.at)||x.at<=previous||x.at<0||x.at>Number(m.duration||0)+.25)continue;
   beats.push({at:Math.round(x.at*1000)/1000,kind:x.kind});previous=x.at;
  }q.beat_timeline=beats;
 }
 if(Array.isArray(m.shot_plan)){
  const plan=[];let end=0;for(const x of m.shot_plan.slice(0,12)){
   if(!x||!SHOT_MODES.includes(x.mode)||!Number.isFinite(x.start)||!Number.isFinite(x.end)||x.start<end-.05||x.end<=x.start||x.end>Number(m.duration||0)+.25)continue;
   plan.push({start:Math.round(x.start*1000)/1000,end:Math.round(x.end*1000)/1000,mode:x.mode,reason:typeof x.reason==='string'?x.reason.slice(0,120):''});end=x.end;
  }q.shot_plan=plan;
 }
 if(['Best moments','More clips','Comedy first'].includes(m.clip_strategy))q.clip_strategy=m.clip_strategy;
 if([13,14,15,16,17,18,19,20,21,22].includes(m.editorial_version))q.editorial_version=m.editorial_version;
 return q
}
// The catalogue is keyed by the durable job inventory, not the ephemeral
// review assets table. No catalogue read can upload, reclaim bytes or approve.
const draftFile=m=>typeof m?.file==='string'&&/^[A-Za-z0-9_.-]{1,100}\.(mp4|webm)$/i.test(m.file);
async function draftId(u,job,index,m){
 return draftFile(m)?digest(u.id+':'+job+':'+m.file):digest(u.id+':draft:'+job+':'+index+':'+(m?.asset_id||''));
}
function verifiedDraft(j,id,m){
 return draftFile(m)&&typeof j.export_folder==='string'&&new RegExp('^'+id+'/[a-f0-9]{20}$').test(j.export_folder)&&/^[a-f0-9]{64}$/.test(j.export_fingerprint||'')&&Number.isSafeInteger(j.local_count)&&j.local_count>0&&Array.isArray(j.media)&&j.local_count===j.media.length;
}
function savedDraft(v){
 return v&&typeof v==='object'&&typeof v.title==='string'&&typeof v.description==='string'&&typeof v.paid==='boolean'?{title:v.title,description:v.description,paid:v.paid,updated:Number(v.updated)||0}:null;
}
async function draftCampaignMap(e,u,ids){
 const distinct=[...new Set(ids.filter(id=>typeof id==='string'&&id))];
 if(!distinct.length)return new Map();
 const rows=await all(e,"SELECT id,json_extract(payload,'$.name') AS name,json_extract(payload,'$.status') AS status,json_extract(payload,'$.preapproval') AS preapproval FROM records WHERE owner=? AND kind='campaign' AND id IN(SELECT value FROM json_each(?))",u.id,JSON.stringify(distinct));
 const map=new Map(rows.map(c=>[c.id,{id:c.id,name:c.name||'Campaign',status:c.status||'Unknown',preapproval:c.preapproval||'Unknown'}]));
 for(const id of distinct)if(!map.has(id))map.set(id,{id,name:'Campaign unavailable',status:'Unavailable',preapproval:'Unknown'});
 return map
}
const draftInventory=`
 WITH inventory AS (
  SELECT r.id AS job_id,r.created,r.updated,r.payload AS p,CAST(m.key AS INTEGER) AS idx,m.value AS md
   FROM records r JOIN json_each(r.payload,'$.media') m
   WHERE r.owner=? AND r.kind='job'
    AND (lower(COALESCE(json_extract(m.value,'$.file'),'')) LIKE '%.mp4' OR lower(COALESCE(json_extract(m.value,'$.file'),'')) LIKE '%.webm'
     OR EXISTS(SELECT 1 FROM assets a WHERE a.owner=r.owner AND a.id=json_extract(m.value,'$.asset_id') AND a.mime LIKE 'video/%'))
  UNION ALL
  SELECT r.id,r.created,r.updated,r.payload,25+CAST(o.key AS INTEGER),json_object('title',COALESCE(json_extract(r.payload,'$.title'),a.name),'asset_id',a.id,'file',a.name)
   FROM records r JOIN json_each(r.payload,'$.outputs') o JOIN assets a ON a.owner=r.owner AND a.id=o.value AND a.state='ready' AND a.mime LIKE 'video/%'
   WHERE r.owner=? AND r.kind='job' AND NOT EXISTS(SELECT 1 FROM json_each(r.payload,'$.media') m WHERE json_extract(m.value,'$.asset_id')=a.id)
 ), drafts AS (
  SELECT i.job_id,i.created,i.updated,i.idx,i.md,json_extract(i.p,'$.title') AS job_title,json_extract(i.p,'$.status') AS job_status,
  json_extract(i.p,'$.stage') AS stage,json_extract(i.p,'$.progress') AS progress,substr(COALESCE(json_extract(i.p,'$.failure'),''),1,500) AS failure,
  json_extract(i.p,'$.review_retry') AS retry,json_extract(i.p,'$.review_file') AS review_file,
  json_extract(i.p,'$.draft_edits.'||i.idx) AS draft,COALESCE(json_extract(i.p,'$.draft_thumbnails.'||i.idx),'')!='' AS thumb,
  json_extract(i.p,'$.campaign_id') AS campaign_id,json_extract(i.p,'$.affiliate_id') AS affiliate_id,json_extract(i.p,'$.ugc_id') AS ugc_id,
  a.id AS asset_id,a.name AS asset_name,a.mime AS asset_mime,a.size AS asset_size,a.rights AS asset_rights,a.state AS asset_state,a.created AS asset_created,
  CASE WHEN i.idx<25 AND length(COALESCE(json_extract(i.md,'$.file'),'')) BETWEEN 5 AND 100 AND json_extract(i.md,'$.file') NOT GLOB '*[^A-Za-z0-9_.-]*' AND length(json_extract(i.p,'$.export_fingerprint'))=64 AND json_extract(i.p,'$.export_fingerprint') NOT GLOB '*[^a-f0-9]*'
   AND json_extract(i.p,'$.export_folder') GLOB i.job_id||'/????????????????????'
   AND substr(json_extract(i.p,'$.export_folder'),length(i.job_id)+2) NOT GLOB '*[^a-f0-9]*'
   AND json_extract(i.p,'$.local_count')>0 AND json_extract(i.p,'$.local_count')=json_array_length(i.p,'$.media') THEN 1 ELSE 0 END AS has_master
  FROM inventory i LEFT JOIN assets a ON a.owner=? AND a.id=json_extract(i.md,'$.asset_id') AND a.state='ready' AND a.mime LIKE 'video/%'
 ), available AS (
  SELECT *,CASE WHEN asset_id IS NOT NULL THEN 'cloud' WHEN has_master=1 AND COALESCE(json_extract(md,'$.archived_asset_id'),'')!='' THEN 'archived' WHEN has_master=1 THEN 'local' ELSE 'missing' END AS availability FROM drafts
 )
`;
async function draftLibrary(req,e,u){
 const q=new URL(req.url).searchParams;
 const state=q.get('state')||'all',limit=integer(q.get('limit')??24,1,48),offset=integer(q.get('offset')??0,0,25000),term=str(q.get('q')||'',160);
 if(!['all','cloud','local','archived','missing'].includes(state))fail('Invalid draft filter.');
 const filter=" WHERE (?='' OR instr(lower(COALESCE(job_title,'')),lower(?))>0 OR instr(lower(COALESCE(json_extract(md,'$.title'),'')),lower(?))>0 OR instr(lower(COALESCE(json_extract(md,'$.file'),'')),lower(?))>0 OR instr(lower(COALESCE(json_extract(draft,'$.title'),'')),lower(?))>0 OR instr(lower(COALESCE(json_extract(md,'$.description'),'')),lower(?))>0 OR instr(lower(COALESCE(json_extract(md,'$.hashtags'),'')),lower(?))>0)";
 const params=[u.id,u.id,u.id,...Array(7).fill(term)];
 const [countRows,rows,storage,device]=await Promise.all([
  all(e,draftInventory+'SELECT availability,COUNT(*) AS n FROM available'+filter+' GROUP BY availability',...params),
  all(e,draftInventory+'SELECT * FROM available'+filter+" AND (?='all' OR availability=?) ORDER BY created DESC,job_id,idx LIMIT ? OFFSET ?",...params,state,state,limit,offset),
  storageStatus(e,u),deviceState(e,u)
 ]);
 const counts={all:0,cloud:0,local:0,archived:0,missing:0};
 for(const r of countRows){counts[r.availability]=r.n;counts.all+=r.n}
 const items=await Promise.all(rows.map(async r=>{
  const metadata=JSON.parse(r.md),id=await draftId(u,r.job_id,r.idx,metadata);
  const can_restore=r.availability!=='cloud'&&r.has_master===1&&draftFile(metadata);
  const restoring=!!(r.retry&&['Queued','Rendering'].includes(r.job_status)&&(!r.review_file||r.review_file===metadata.file)&&r.availability!=='cloud');
  return {id,job_id:r.job_id,job_title:r.job_title,job_status:r.job_status,created:r.created,updated:r.updated,index:r.idx,metadata,
   asset:r.asset_id?publicAsset({id:r.asset_id,name:r.asset_name,mime:r.asset_mime,size:r.asset_size,rights:r.asset_rights,state:r.asset_state,created:r.asset_created}):null,
   availability:can_restore?r.availability:r.availability==='cloud'?'cloud':'missing',can_restore,restoring,can_edit:r.idx<25,draft:savedDraft(r.draft?JSON.parse(r.draft):null),stage:r.stage||'',progress:r.progress||0,failure:r.failure||'',
   thumbnail_url:r.thumb?P+'/api/drafts/'+id+'/thumbnail?job_id='+encodeURIComponent(r.job_id)+'&index='+r.idx:'',
   campaign_id:r.campaign_id||'',affiliate_id:r.affiliate_id||'',ugc_id:r.ugc_id||'',receipts:[]};
 }));
 const idsOf=x=>[x.id,x.asset?.id,x.metadata.asset_id,x.metadata.archived_asset_id].filter(Boolean);
 const ids=[...new Set(items.flatMap(idsOf))];
 if(ids.length){
  const p=JSON.stringify(ids);
  const [legacy,reviewed]=await Promise.all([
   all(e,"SELECT asset AS asset_id,channel,CASE WHEN state='private' THEN 'Uploaded' WHEN state='sending' THEN 'Sending' ELSE 'Needs check' END AS status,video_id,'private' AS privacy,updated FROM private_uploads WHERE owner=? AND asset IN(SELECT value FROM json_each(?))",u.id,p),
   all(e,"SELECT json_extract(payload,'$.asset_id') AS asset_id,json_extract(payload,'$.channel') AS channel,json_extract(payload,'$.status') AS status,json_extract(payload,'$.video_id') AS video_id,json_extract(payload,'$.privacy') AS privacy,updated FROM records WHERE owner=? AND kind='publication' AND json_extract(payload,'$.asset_id') IN(SELECT value FROM json_each(?))",u.id,p)
  ]);
  const byId=new Map();for(const r of [...legacy,...reviewed]){
   const list=byId.get(r.asset_id)||[];list.push({status:r.status,video_id:r.video_id||'',channel:r.channel,privacy:r.privacy||'',updated:r.updated,url:validVideoID(r.video_id)?'https://www.youtube.com/watch?v='+r.video_id:''});byId.set(r.asset_id,list);
  }
  for(const item of items)item.receipts=[...new Set(idsOf(item))].flatMap(id=>byId.get(id)||[]).sort((a,b)=>b.updated-a.updated);
 }
 const campaigns=await draftCampaignMap(e,u,items.map(i=>i.campaign_id));
 for(const item of items)item.campaigns=item.campaign_id?[campaigns.get(item.campaign_id)]:[];
 const total=counts[state];
 return json({items,total,offset,limit,next_offset:offset+items.length<total?offset+items.length:null,counts,storage,device})
}
// Deliberate owner-only reset. In-flight external publication attempts stop
// the reset. Uncertain historical receipts stay untouched.
async function resetCloudDrafts(req,e,u){
 requireOwner(u);const x=await smallJSON(req,1000);
 if(x.confirmation!=='DELETE ALL CLOUD DRAFTS')fail('Type DELETE ALL CLOUD DRAFTS to confirm permanent deletion.');
 const guard="NOT EXISTS(SELECT 1 FROM private_uploads WHERE owner=? AND state='sending') AND NOT EXISTS(SELECT 1 FROM records WHERE owner=? AND kind='publication' AND json_extract(payload,'$.status')='Sending')";
 const g=[u.id,u.id],now=clock();
 const results=await e.DB.batch([
  statement(e,"UPDATE automation_settings SET payload=json_set(payload,'$.enabled',json('false')),updated=? WHERE owner=? AND "+guard,now,u.id,...g),
  statement(e,"UPDATE records SET payload=json_set(payload,'$.post_id',''),updated=? WHERE owner=? AND kind='ledger' AND json_extract(payload,'$.post_id') IN (SELECT id FROM records WHERE owner=? AND kind='post' AND json_extract(payload,'$.status')='Draft') AND "+guard,now,u.id,u.id,...g),
  statement(e,"DELETE FROM records WHERE owner=? AND (kind='job' OR kind='post' AND json_extract(payload,'$.status')='Draft') AND "+guard,u.id,...g),
  statement(e,"UPDATE records SET payload=json_set(payload,'$.photo_id',''),updated=? WHERE owner=? AND kind='product' AND COALESCE(json_extract(payload,'$.photo_id'),'')!='' AND "+guard,now,u.id,...g),
  statement(e,"UPDATE records SET payload=json_set(payload,'$.job_id','','$.asset_id',''),updated=? WHERE owner=? AND kind IN ('deliverable','post') AND (COALESCE(json_extract(payload,'$.job_id'),'')!='' OR COALESCE(json_extract(payload,'$.asset_id'),'')!='') AND "+guard,now,u.id,...g),
  statement(e,"DELETE FROM assets WHERE owner=? AND "+guard,u.id,...g)
 ]);
 const remaining=await get(e,"SELECT (SELECT COUNT(*) FROM assets WHERE owner=?) AS media,(SELECT COUNT(*) FROM records WHERE owner=? AND (kind='job' OR kind='post' AND json_extract(payload,'$.status')='Draft')) AS drafts",u.id,u.id);
 const safe=await get(e,"SELECT CASE WHEN "+guard+" THEN 1 ELSE 0 END AS ok",...g);
 if(!safe.ok)fail('Wait for active external publication attempts to finish before clearing cloud drafts.',409);
 return json({ok:true,removed_drafts:changes(results[2]),removed_media:changes(results[5]),remaining_media:remaining.media,remaining_drafts:remaining.drafts,auto_paused:true});
}
async function draftRoute(req,e,u,parts){
 if(parts.length===1&&req.method==='GET')return draftLibrary(req,e,u);
 const id=parts[1];
 if(!/^[a-f0-9]{64}$/.test(id||''))fail('Not found.',404);
 const x=req.method==='PUT'&&parts.length===2?await smallJSON(req,22000):Object.fromEntries(new URL(req.url).searchParams);
 const job=str(x.job_id,64,true),index=integer(x.index,0,24);
 if(!/^[a-f0-9-]{36,64}$/.test(job))fail('Not found.',404);
 const row=await get(e,"SELECT * FROM records WHERE id=? AND owner=? AND kind='job'",job,u.id);
 if(!row)fail('Not found.',404);const j=record(row),m=j.media?.[index];
 if(!m||await draftId(u,job,index,m)!==id)fail('Not found.',404);
 if(parts[2]==='thumbnail'&&parts.length===3&&req.method==='GET'){
  const jpeg=thumbnail(JSON.parse(row.payload).draft_thumbnails?.[index]);
  if(!jpeg)fail('Not found.',404);
  return response(unb64(jpeg),200,'image/jpeg',{'content-security-policy':"sandbox; default-src 'none'"});
 }
 if(parts.length===2&&req.method==='PUT'){
  const title=str(x.title,100,true),description=str(x.description,4000);
  youtubeSnippet(title,description);
  if(typeof x.paid!=='boolean')fail('Invalid draft settings.');
  if(m.disclosure&&(!x.paid||!description.toLowerCase().includes(m.disclosure.toLowerCase())))fail('Keep the required commercial disclosure and paid-promotion setting.');

  const saved={title,description,paid:x.paid,updated:clock()};
  // Updating a copy never mutates the generated inventory, publishing receipt,
  // or approval status. Compare the exact existing item to avoid stale writes.
  const r=await write(e,`UPDATE records SET payload=json_set(payload,'$.draft_edits.'||?,json(?)) WHERE id=? AND owner=? AND kind='job' AND json_extract(payload,'$.media['||?||']')=json(?)`,String(index),JSON.stringify(saved),job,u.id,String(index),JSON.stringify(m));
  if(!changes(r))fail('Draft changed; refresh and try again.',409);
  return json({ok:true,draft:saved});
 }
 fail('Not found.',404)
}
function thumbnail(v){
 // JPEG only; bound bytes before decoding, accept no data URLs or user CSS.
 if(typeof v!=='string'||v.length>4200||!/^([A-Za-z0-9+/]{4})*([A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(v))return '';
 try{const b=unb64(v);return b.length>=20&&b.length<=3150&&b[0]===255&&b[1]===216&&b[2]===255&&b.at(-2)===255&&b.at(-1)===217?v:''}catch{return ''}
}
async function reviewCatalog(e,u){
 const since=clock()-DAY;
 const [assets,rows,legacy,reviewed,counts]=await Promise.all([
  all(e,"SELECT id,name,mime,size,rights,state,created FROM assets WHERE owner=? AND state='ready' AND mime LIKE 'video/%' ORDER BY created DESC LIMIT 200",u.id),
  all(e,"SELECT r.id AS job_id,a.id AS asset_id,m.value AS metadata,CAST(m.key AS INTEGER) AS idx,json_extract(r.payload,'$.draft_edits.'||m.key) AS draft,json_extract(r.payload,'$.campaign_id') AS campaign_id FROM records r JOIN json_each(r.payload,'$.media') m JOIN assets a ON a.id=json_extract(m.value,'$.asset_id') AND a.owner=r.owner WHERE r.owner=? AND r.kind='job' AND a.state='ready' AND a.mime LIKE 'video/%' ORDER BY r.updated DESC",u.id),
  all(e,"SELECT p.asset AS asset_id,p.channel,CASE WHEN p.state='private' THEN 'Uploaded' WHEN p.state='sending' THEN 'Sending' ELSE 'Needs check' END AS status,p.video_id,EXISTS(SELECT 1 FROM records j JOIN json_each(j.payload,'$.media') m WHERE j.owner=p.owner AND j.kind='job' AND json_extract(m.value,'$.archived_asset_id')=p.asset AND COALESCE(json_extract(m.value,'$.asset_id'),'')='') AS archived FROM private_uploads p WHERE p.owner=?",u.id),
  all(e,"SELECT json_extract(r.payload,'$.asset_id') AS asset_id,json_extract(r.payload,'$.channel') AS channel,json_extract(r.payload,'$.status') AS status,json_extract(r.payload,'$.video_id') AS video_id,EXISTS(SELECT 1 FROM records j JOIN json_each(j.payload,'$.media') m WHERE j.owner=r.owner AND j.kind='job' AND json_extract(m.value,'$.archived_asset_id')=json_extract(r.payload,'$.asset_id') AND COALESCE(json_extract(m.value,'$.asset_id'),'')='') AS archived FROM records r WHERE r.owner=? AND r.kind='publication'",u.id),
  get(e,"SELECT (SELECT COUNT(*) FROM private_uploads WHERE owner=? AND updated>?)+(SELECT COUNT(*) FROM records WHERE owner=? AND kind='publication' AND created>?) AS used",u.id,since,u.id,since)
 ]);
 const metadata=new Map();
 for(const row of rows)if(!metadata.has(row.asset_id)){
  const m=JSON.parse(row.metadata);
  metadata.set(row.asset_id,{job_id:row.job_id,metadata:m,draft_id:await draftId(u,row.job_id,row.idx,m),draft_index:row.idx,draft:savedDraft(row.draft?JSON.parse(row.draft):null)});
 }
 // Include legacy generated media whose metadata is absent, without treating
 // an unedited source upload as a generated clip.
 const generated=await all(e,"SELECT r.id AS job_id,a.id AS asset_id,json_extract(r.payload,'$.campaign_id') AS campaign_id FROM records r JOIN json_each(r.payload,'$.outputs') o JOIN assets a ON a.id=o.value AND a.owner=r.owner WHERE r.owner=? AND r.kind='job' AND a.state='ready' AND a.mime LIKE 'video/%' ORDER BY r.updated DESC",u.id);
 for(const row of generated)if(!metadata.has(row.asset_id))metadata.set(row.asset_id,{job_id:row.job_id,metadata:null});
 const campaignRows=[...rows,...generated].filter(r=>r.campaign_id);
 const campaignMap=await draftCampaignMap(e,u,campaignRows.map(r=>r.campaign_id));
 const assetCampaigns=new Map();
 for(const row of campaignRows){const a=assetCampaigns.get(row.asset_id)||new Map();a.set(row.campaign_id,campaignMap.get(row.campaign_id));assetCampaigns.set(row.asset_id,a)}
 return json({items:assets.map(a=>({asset:publicAsset(a),metadata:metadata.get(a.id)?.metadata||null,job_id:metadata.get(a.id)?.job_id||'',draft_id:metadata.get(a.id)?.draft_id||'',draft_index:metadata.get(a.id)?.draft_index??null,draft:metadata.get(a.id)?.draft||null,campaigns:[...(assetCampaigns.get(a.id)?.values()||[])],generated:metadata.has(a.id)})),remaining:Math.max(0,10-(counts?.used||0)),submissions:[...legacy,...reviewed]});
}

function commerceSummary(data){
 const ledger=data.ledger||[],posts=data.post||[],deals=data.ugc||[],offers=data.affiliate||[];
 const group=(key,id)=>totals(ledger.filter(l=>l[key]===id));
 const offerMetrics=offers.map(o=>{const related=posts.filter(p=>p.affiliate_id===o.id);return {id:o.id,commission:commissionCents(o),scenario:scenario(o),actual:group('affiliate_id',o.id),views:related.reduce((a,p)=>a+(p.views||0),0),clicks:related.reduce((a,p)=>a+(p.clicks||0),0),orders:related.reduce((a,p)=>a+(p.orders||0),0)}});
 const campaignMetrics=(data.campaign||[]).map(c=>{const approved=posts.filter(p=>p.campaign_id===c.id&&p.status==='Approved'),views=approved.reduce((a,p)=>a+(p.views||0),0);return {id:c.id,actual:group('campaign_id',c.id),approved:approved.length,views,scenario:c.model==='CPM'?Math.round(views*c.rate_cents/1000):c.model==='Per post'?approved.length*c.rate_cents:null}});
 const dealMetrics=deals.map(d=>({id:d.id,actual:group('ugc_id',d.id),...ugcFeeStatus(d,ledger,data.deliverable||[],new Date(clock()).toISOString().slice(0,10))}));
 return {actual:totals(ledger),offers:offerMetrics,deals:dealMetrics,campaigns:campaignMetrics}
}
async function ownedRecord(e,u,kind,id){
 const r=await get(e,'SELECT * FROM records WHERE id=? AND owner=? AND kind=?',str(id,64,true),u.id,kind);
 if(!r)fail('Referenced item not found.',404);return record(r)
}
async function insertDeterministic(e,u,kind,id,data){
 const now=clock();const r=await write(e,"INSERT INTO records SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM records WHERE owner=?)<1000 ON CONFLICT(id) DO NOTHING",id,u.id,kind,JSON.stringify(data),now,now,u.id);
 const existing=await get(e,'SELECT * FROM records WHERE id=? AND owner=? AND kind=?',id,u.id,kind);
 if(!existing)fail('Record limit reached.',409);return {item:record(existing),created:!!changes(r)}
}
// Idempotent private research records: no network joins, payment details,
 // external posts, fabricated approvals or payouts. Each login has its own IDs.
function earnPlan(sampleOnly=false){
 if(sampleOnly)return specSamples.map((p,i)=>({key:'spec-'+i,kind:'job',data:{...p,format:'promo',rights:'Original SLOP-written text and graphics only; no third-party footage, music, client brand or endorsement.',monetization:'none',export_mode:'Local only',status:'Queued'}}));
 return [
  ...opportunities.filter(c=>c.status==='Accepting clips').map(c=>({key:c.id,kind:'campaign',data:campaignSeedFields(c,checkedOn)})),
  ...programs.filter(p=>p.partner).map(p=>({key:p.id,kind:'partner',data:{name:p.name,url:p.url,status:'Prospect',terms:'Public program research '+checkedOn+'. '+p.route+' '+p.gate+' Official reference: '+p.source+' No enrollment or fee authorized.'}})),
  {key:'creator-kit',kind:'product',data:{name:productKit.name,brand:'SLOP',category:'Original digital template pack',status:'Research',facts:'Includes original campaign screening, clip review and UGC planning templates.\nIncludes an experiment-log CSV header and deliverable checklist.',evidence:'Prepared original working draft downloadable in the Earn page. Listing and product terms are not yet approved.',rights:'Original text draft; does not include third-party media, trademarks or purchased assets. No claim of client use or sales.'}}
 ]
}
async function seedEarn(e,u,samples=false){
 const plan=earnPlan(samples),entries=[];
 for(const row of plan){const data=await normalize(e,u,row.kind,row.data);entries.push({id:await digest(u.id+':earn-v1:'+row.key),kind:row.kind,payload:JSON.stringify(data)})}
 const now=clock(),encoded=JSON.stringify(entries);
 const r=await write(e,`INSERT INTO records(id,owner,kind,payload,created,updated) SELECT json_extract(value,'$.id'),?,json_extract(value,'$.kind'),json_extract(value,'$.payload'),?,? FROM json_each(?) WHERE (SELECT COUNT(*) FROM records WHERE owner=?) + (SELECT COUNT(*) FROM json_each(?) WHERE json_extract(value,'$.id') NOT IN (SELECT id FROM records WHERE owner=?))<=1000 ON CONFLICT(id) DO NOTHING`,u.id,now,now,encoded,u.id,encoded,u.id);
 const saved=await all(e,"SELECT id FROM records WHERE owner=? AND id IN (SELECT json_extract(value,'$.id') FROM json_each(?))",u.id,encoded);
 if(saved.length!==entries.length)fail('Record limit reached. Existing records left intact.',409);
 return json({created:changes(r),total:entries.length},201)
}
async function retireLegacySamples(e,u){
 const ids=await Promise.all(specSamples.map((_,i)=>digest(u.id+':earn-v1:spec-'+i)));
 const r=await write(e,"UPDATE records SET payload=json_set(payload,'$.status','Canceled','$.stage','Legacy graphic draft retired'),updated=? WHERE owner=? AND kind='job' AND id IN (SELECT value FROM json_each(?)) AND json_extract(payload,'$.status')='Queued' AND json_extract(payload,'$.format')='promo' AND json_extract(payload,'$.review_retry') IS NOT 1",clock(),u.id,JSON.stringify(ids));
 return changes(r);
}
async function saveEarnLead(req,e,u){
 const x=await smallJSON(req,4500);
 const key=str(x.key,80,true),source=[...opportunities,...programs].find(c=>c.id===key);
 const id=await digest(u.id+':earn-lead:'+key),prior=await get(e,"SELECT * FROM records WHERE owner=? AND kind='earn_lead' AND id=?",u.id,id);
 const previous=prior?JSON.parse(prior.payload):null;
 const data=leadPayload(x,source||previous&&{id:key,name:previous.name,url:previous.source_url,category:previous.category},previous);
 // Link a single lead to its deterministic private prospect (when available),
 // without overwriting notes, rights, campaign status or previous approvals.
 const plan=earnPlan().find(p=>p.key===key),entries=[];
 if(plan){const linked=await digest(u.id+':earn-v1:'+key);data.linked_record_id=linked;data.linked_kind=plan.kind;
  entries.push({id:linked,kind:plan.kind,payload:JSON.stringify(await normalize(e,u,plan.kind,plan.data))});
 }
 entries.push({id,kind:'earn_lead',payload:JSON.stringify(data)});
 const encoded=JSON.stringify(entries),now=clock();
 const result=await write(e,`INSERT INTO records(id,owner,kind,payload,created,updated)
 SELECT json_extract(value,'$.id'),?,json_extract(value,'$.kind'),json_extract(value,'$.payload'),?,? FROM json_each(?)
 WHERE (SELECT COUNT(*) FROM records WHERE owner=?) + (SELECT COUNT(*) FROM json_each(?) WHERE json_extract(value,'$.id') NOT IN (SELECT id FROM records WHERE owner=?))<=1000
 ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated=excluded.updated WHERE records.owner=excluded.owner AND records.kind='earn_lead' AND excluded.kind='earn_lead'`,u.id,now,now,encoded,u.id,encoded,u.id);
 if(!changes(result)&&!prior)fail('Record limit reached; existing pipeline left intact.',409);
 const row=await get(e,"SELECT * FROM records WHERE owner=? AND kind='earn_lead' AND id=?",u.id,id);
 if(!row||(!changes(result)&&prior&&JSON.stringify(data)!==prior.payload))fail('Record limit reached; existing pipeline left intact.',409);
 return json({lead:record(row),created:!prior},prior?200:201);
}
async function earnRoute(req,e,u,parts){
 if(parts.length===1&&req.method==='GET'){
  const records=await all(e,"SELECT id,kind FROM records WHERE owner=? AND kind IN ('campaign','partner','product','job')",u.id),ids=new Set(records.map(r=>r.id));
  const seeded=await Promise.all([...earnPlan(),...earnPlan(true)].map(async p=>({key:p.key,id:await digest(u.id+':earn-v1:'+p.key),kind:p.kind})));
  const leads=(await all(e,"SELECT * FROM records WHERE owner=? AND kind='earn_lead' ORDER BY updated DESC LIMIT 1000",u.id)).map(record);
  return json({checked_on:checkedOn,programs,opportunities,kit:{name:productKit.name,tagline:productKit.tagline,price_suggestion:productKit.priceSuggestion},saved:seeded.filter(p=>ids.has(p.id)).map(p=>p.key),leads})
 }
 if(parts.length===2&&parts[1]==='lead'&&req.method==='POST')return saveEarnLead(req,e,u);
 if(parts.length===2&&parts[1]==='seed'&&req.method==='POST')return seedEarn(e,u,false);
 if(parts.length===2&&parts[1]==='samples'&&req.method==='POST')fail('Graphic portfolio generation retired. Create a video from original or authorized footage.',410);
 if(parts.length===2&&parts[1]==='retire-samples'&&req.method==='POST')return json({canceled:await retireLegacySamples(e,u)});
 if(parts.length===2&&parts[1]==='kit'&&req.method==='GET')return response(productKit.body,200,'text/markdown; charset=utf-8',{'content-disposition':'attachment; filename="creator-operations-kit.md"'});
 if(parts.length===2&&parts[1]==='compare'&&req.method==='POST'){
  const x=await smallJSON(req,1500),q=compareEarnings(x);if(!q)fail('Enter valid integer fees, qualifying views, production costs and minutes.');return json(q);
 }
 if(parts.length===2&&parts[1]==='quote'&&req.method==='POST'){
  const x=await smallJSON(req,1500),q=quoteCampaign(x.campaign,x.platform,x.views,x.cost);if(!q)fail('Select an accepting snapshot, platform, and valid integer views and costs.');return json(q)
 }
 fail('Not found.',404)
}
async function buildPromo(e,u,x,cache=null){
 if(x.authorized!==true||x.facts_reviewed!==true)fail('Confirm product facts and commercial-use rights.');
 const lookup=async(kind,id)=>{if(!id)fail('Choose a verified product.');if(!cache)return ownedRecord(e,u,kind,id);const row=cache.get(kind+':'+id);if(!row)fail('Referenced item not found.',404);return record(row)};
 const offer=x.affiliate_id?await lookup('affiliate',x.affiliate_id):null,deal=x.ugc_id?await lookup('ugc',x.ugc_id):null;
 if(Boolean(offer)===Boolean(deal))fail('Select one approved affiliate offer or booked UGC deal.');
 if(offer&&(offer.status!=='Approved'||offer.valid_until&&offer.valid_until<new Date(clock()).toISOString().slice(0,10)))fail('Offer is not approved or has expired.');
 if(deal&&!['Booked','In production','Submitted','Accepted'].includes(deal.status))fail('UGC deal is not booked.');
 const product=await lookup('product',offer?.product_id||deal?.product_id);
 if(product.status!=='Ready')fail('Mark the verified product Ready before production.');
 let copy;try{copy=promoCopy(product,offer,deal,x.angle||'Feature overview')}catch(err){fail(err.message)}
 return normalize(e,u,'job',{title:(product.name+' · '+(x.angle||'Feature overview')).slice(0,160),format:x.format==='carousel'?'carousel':'promo',product_id:product.id,product_asset_id:product.photo_id||'',affiliate_id:offer?.id||'',ugc_id:deal?.id||'',creative_angle:x.angle||'Feature overview',affiliate_url:copy.affiliate_url,product_tag:offer?.product_tag||'',rights:(product.rights+'; '+(deal?.rights||'Approved offer: '+offer?.approval_ref)).slice(0,2000),brief:copy.brief,slides:copy.slides,status:'Queued',export_mode:x.export_mode||'Local only',monetization:offer?'affiliate':'paid_campaign',offer_id:(offer||deal).id,disclosure:copy.disclosure},cache)
}
async function createPromo(req,e,u){
 const x=await smallJSON(req,6000),requestId=str(x.request_id,36,true);
 if(!/^[a-f0-9-]{36}$/.test(requestId))fail('Invalid request ID.');
 const data=await buildPromo(e,u,x);
 const id=await digest(u.id+':commerce-promo:'+requestId);const r=await insertDeterministic(e,u,'job',id,data);return json(r,201)
}
async function promoBatch(req,e,u){
 const x=await smallJSON(req,8000),requestId=str(x.request_id,36,true);
 if(!/^[a-f0-9-]{36}$/.test(requestId)||!Array.isArray(x.offer_ids)||x.offer_ids.length<1||x.offer_ids.length>8||new Set(x.offer_ids).size!==x.offer_ids.length)fail('Choose 1–8 distinct approved offers.');
 const rows=await all(e,"SELECT * FROM records WHERE owner=? AND kind IN ('product','affiliate')",u.id),cache=new Map(rows.map(r=>[r.kind+':'+r.id,r]));
 const [entries,products]=[[],new Set()];
 for(const id of x.offer_ids){
  const data=await buildPromo(e,u,{...x,ugc_id:'',affiliate_id:id},cache);
  if(products.has(data.product_id))fail('Select distinct products for a batch.');products.add(data.product_id);
  entries.push({id:await digest(u.id+':commerce-batch:'+requestId+':'+id),payload:JSON.stringify(data)})
 }
 const now=clock(),encoded=JSON.stringify(entries);
 const r=await write(e,`INSERT INTO records(id,owner,kind,payload,created,updated) SELECT json_extract(value,'$.id'),?,'job',json_extract(value,'$.payload'),?,? FROM json_each(?) WHERE (SELECT COUNT(*) FROM records WHERE owner=?) + (SELECT COUNT(*) FROM json_each(?) WHERE json_extract(value,'$.id') NOT IN (SELECT id FROM records WHERE owner=?))<=1000 ON CONFLICT(id) DO NOTHING`,u.id,now,now,encoded,u.id,encoded,u.id);
 const check=await get(e,"SELECT COUNT(*) n FROM records WHERE owner=? AND id IN (SELECT json_extract(value,'$.id') FROM json_each(?))",u.id,encoded);
 if(check.n!==entries.length)fail('Record limit reached.',409);return json({created:changes(r),count:check.n},201)
}
async function dealPlan(req,e,u,id){
 const deal=await ownedRecord(e,u,'ugc',id);if(!['Booked','In production','Submitted','Accepted','Paid'].includes(deal.status))fail('Book the deal before creating deliverables.');
 const x=await smallJSON(req,2000),format=x.format||'Vertical video';const entries=[];
 for(let i=1;i<=deal.deliverables_count;i++){
  const nid=await digest(u.id+':deliverable:'+id+':'+i);
  const data=await normalize(e,u,'deliverable',{name:deal.name.slice(0,130)+' · Deliverable '+i,ugc_id:id,status:'Planned',format,due:deal.due||'',notes:'Review against the signed brand brief.'});
  entries.push({id:nid,payload:JSON.stringify(data)})
 }
 const now=clock(),encoded=JSON.stringify(entries);
 const r=await write(e,`INSERT INTO records(id,owner,kind,payload,created,updated) SELECT json_extract(value,'$.id'),?,'deliverable',json_extract(value,'$.payload'),?,? FROM json_each(?) WHERE (SELECT COUNT(*) FROM records WHERE owner=?) + (SELECT COUNT(*) FROM json_each(?) WHERE json_extract(value,'$.id') NOT IN (SELECT id FROM records WHERE owner=?))<=1000 ON CONFLICT(id) DO NOTHING`,u.id,now,now,encoded,u.id,encoded,u.id);
 const check=await get(e,"SELECT COUNT(*) n FROM records WHERE owner=? AND id IN (SELECT json_extract(value,'$.id') FROM json_each(?))",u.id,encoded);
 if(check.n!==entries.length)fail('Record limit reached.',409);return json({created:changes(r),count:check.n},201)
}
async function importCatalog(req,e,u){
 const x=await smallJSON(req,220000);if(x.confirm!==true)fail('Confirm that this is authorized catalog and program data.');
 let parsed;try{parsed=parseCSV(x.csv)}catch(err){fail(err.message)}
 const required=['catalog_key','product_name','offer_key','offer_name','program'];
 const optional=['brand','category','product_url','price_cents','facts','evidence','rights','product_status','destination','affiliate_url','product_tag','terms_url','approval_ref','offer_status','valid_until','commission_type','commission_bps','base_cents','fixed_cents'];
 if(required.some(k=>!parsed.header.includes(k))||parsed.header.some(k=>![...required,...optional].includes(k)))fail('CSV must use the published product and offer template.');
 const existing=await all(e,"SELECT id,kind,payload FROM records WHERE owner=? AND kind IN ('product','affiliate')",u.id),cache=new Map(existing.map(r=>[r.kind+':'+r.id,r]));
 const entries=new Map(),seenOffers=new Set();let skipped=0;
 const intfields=['price_cents','commission_bps','base_cents','fixed_cents'];
 for(const row of parsed.rows){
  for(const k of intfields)if(row[k]&&!/^\d+$/.test(row[k]))fail(k+' must be a nonnegative integer in cents or basis points.');
  const key=str(row.catalog_key,160,true),offerKey=str(row.offer_key,160,true),pid=await digest(u.id+':catalog-product:'+key),oid=await digest(u.id+':catalog-offer:'+offerKey);
  if(seenOffers.has(oid))fail('Duplicate offer key in catalog.');seenOffers.add(oid);
  if(!cache.has('product:'+pid)){
   const product=await normalize(e,u,'product',{catalog_key:key,name:row.product_name,brand:row.brand||'',category:row.category||'',product_url:row.product_url||'',price_cents:Number(row.price_cents||0),facts:row.facts||'',evidence:row.evidence||'',rights:row.rights||'',status:row.product_status||'Research'},cache);
   const payload=JSON.stringify(product);entries.set(pid,{id:pid,kind:'product',payload});cache.set('product:'+pid,{id:pid,kind:'product',payload});
  }
  if(cache.has('affiliate:'+oid)){const prior=JSON.parse(cache.get('affiliate:'+oid).payload);if(prior.product_id!==pid)fail('An existing offer key is assigned to another product.');skipped++;continue;}
  const offer=await normalize(e,u,'affiliate',{catalog_key:offerKey,name:row.offer_name,product_id:pid,program:row.program,destination:row.destination||'Affiliate link',affiliate_url:row.affiliate_url||'',product_tag:row.product_tag||'',terms_url:row.terms_url||'',approval_ref:row.approval_ref||'',status:row.offer_status||'Prospect',valid_until:row.valid_until||'',commission_type:row.commission_type||'Percent',commission_bps:Number(row.commission_bps||0),base_cents:Number(row.base_cents||0),fixed_cents:Number(row.fixed_cents||0)},cache);
  entries.set(oid,{id:oid,kind:'affiliate',payload:JSON.stringify(offer)})
 }
 if(!entries.size)return json({created:0,skipped:parsed.rows.length},201);
 const now=clock(),encoded=JSON.stringify([...entries.values()]);
 const r=await write(e,`INSERT INTO records(id,owner,kind,payload,created,updated) SELECT json_extract(value,'$.id'),?,json_extract(value,'$.kind'),json_extract(value,'$.payload'),?,? FROM json_each(?) WHERE (SELECT COUNT(*) FROM records WHERE owner=?) + (SELECT COUNT(*) FROM json_each(?) WHERE json_extract(value,'$.id') NOT IN (SELECT id FROM records WHERE owner=?))<=1000 ON CONFLICT(id) DO NOTHING`,u.id,now,now,encoded,u.id,encoded,u.id);
 if(changes(r)!==entries.size)fail('Record capacity or concurrent import changed; existing records preserved. Refresh and reimport.',409);
 return json({created:changes(r),skipped},201)
}
async function importLedger(req,e,u){
 const x=await smallJSON(req,220000);if(x.confirm!==true)fail('Confirm that the amounts are from actual records, in USD cents.');
 let parsed;try{parsed=parseCSV(x.csv)}catch(err){fail(err.message)}
 const required=['network','transaction_id','date','amount_cents','status','direction'];
 const optional=['name','product_id','affiliate_id','ugc_id','post_id','campaign_id','reference','notes'];
 if(required.some(k=>!parsed.header.includes(k))||parsed.header.some(k=>![...required,...optional].includes(k)))fail('CSV must use the published ledger template.');
 const refs=await all(e,"SELECT id,kind,payload FROM records WHERE owner=? AND kind IN ('affiliate','product','ugc','post','campaign')",u.id),cache=new Map(refs.map(y=>[y.kind+':'+y.id,y]));
 const entries=[],seen=new Set();
 for(const [i,row] of parsed.rows.entries()){
  if(!row.network||!row.transaction_id||!/^\d+$/.test(row.amount_cents))fail('CSV row '+(i+2)+': invalid network, transaction or cents.');
  const network=row.network.toLowerCase(),id=await digest(u.id+':ledger:'+network+':'+row.transaction_id);
  if(seen.has(id))fail('Duplicate transaction in CSV.');seen.add(id);
  const data=await normalize(e,u,'ledger',{...row,name:row.name||('Transaction '+row.transaction_id).slice(0,160),network,reference:row.reference||row.transaction_id,amount_cents:Number(row.amount_cents)},cache);
  entries.push({id,payload:JSON.stringify(data)})
 }
 const now=clock(),encoded=JSON.stringify(entries);
 const res=await write(e,`INSERT INTO records(id,owner,kind,payload,created,updated) SELECT json_extract(value,'$.id'),?,'ledger',json_extract(value,'$.payload'),?,? FROM json_each(?) WHERE (SELECT COUNT(*) FROM records WHERE owner=?) + (SELECT COUNT(*) FROM json_each(?) WHERE json_extract(value,'$.id') NOT IN (SELECT id FROM records WHERE owner=?))<=1000 ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated=excluded.updated WHERE records.owner=excluded.owner AND records.kind='ledger'`,u.id,now,now,encoded,u.id,encoded,u.id);
 if(changes(res)!==entries.length)fail('Record limit reached.',409);return json({imported:entries.length},201)
}
async function recordsRoute(req,e,user,kind,id){
 if(!Object.hasOwn(kinds,kind))fail('Not found.',404);
 if(req.method==='GET'&&id){const row=await get(e,'SELECT * FROM records WHERE id=? AND owner=? AND kind=?',id,user.id,kind);if(!row)fail('Not found.',404);return json(record(row))}
 if(req.method==='GET'&&!id)return json((await all(e,'SELECT * FROM records WHERE owner=? AND kind=? ORDER BY updated DESC LIMIT 500',user.id,kind)).map(record));
 if(req.method==='DELETE'&&id){
  if(kind==='job'&&await get(e,"SELECT id FROM records WHERE id=? AND owner=? AND kind='job' AND (COALESCE(json_extract(payload,'$.local_count'),0)>0 OR COALESCE(json_array_length(payload,'$.media'),0)>0 OR COALESCE(json_array_length(payload,'$.outputs'),0)>0)",id,user.id))fail('Rendered drafts are retained in the Draft Library. Do not delete a completed job to free review storage.',409);
  const references={product:'product_id',affiliate:'affiliate_id',ugc:'ugc_id',post:'post_id',job:'job_id',deliverable:'deliverable_id'};
  if(references[kind]){const linked=await get(e,"SELECT id FROM records WHERE owner=? AND id!=? AND json_extract(payload,'$."+references[kind]+"')=? LIMIT 1",user.id,id,id);if(linked)fail('This item is linked to other records. Preserve it or change its status instead.',409);}
  const r=await write(e,'DELETE FROM records WHERE id=? AND owner=? AND kind=?'+(kind==='job'?" AND json_extract(payload,'$.status')!='Rendering'":''),id,user.id,kind);if(!changes(r))fail('Not found.',404);return json({ok:true})}
 if(req.method!=='POST'&&req.method!=='PUT')fail('Not found.',404);
 const data=await normalize(e,user,kind,await smallJSON(req,30000));
 if(kind==='job'&&data.status!=='Queued')fail('Only the renderer can set job completion status.');
 if(!id&&req.method==='POST'){
  const nid=kind==='ledger'&&data.network?await digest(user.id+':ledger:'+data.network.toLowerCase()+':'+data.transaction_id):uuid(),now=clock();
  if(kind==='ledger'&&data.network){data.network=data.network.toLowerCase();const prior=await get(e,'SELECT id FROM records WHERE id=? AND owner=?',nid,user.id);if(prior)fail('Transaction already recorded. Edit it or reimport the official row.',409)}
  const r=await write(e,'INSERT INTO records SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM records WHERE owner=?)<1000',nid,user.id,kind,JSON.stringify(data),now,now,user.id);
  if(!changes(r))fail('Record limit reached.',409);return json({id:nid,kind,...data,created:now,updated:now},201)
 }
 if(id&&req.method==='PUT'){if(kind==='job'&&await get(e,"SELECT id FROM records WHERE id=? AND owner=? AND kind='job' AND (COALESCE(json_extract(payload,'$.local_count'),0)>0 OR COALESCE(json_array_length(payload,'$.media'),0)>0 OR COALESCE(json_array_length(payload,'$.outputs'),0)>0)",id,user.id))fail('Use the Draft Library to edit saved clip copy or restore the exact export.',409);if(['product','affiliate'].includes(kind)){const prior=await ownedRecord(e,user,kind,id);data.catalog_key=prior.catalog_key||''}if(kind==='ledger'){const prior=await ownedRecord(e,user,'ledger',id);if(data.network.toLowerCase()!==(prior.network||'').toLowerCase()||data.transaction_id!==(prior.transaction_id||''))fail('Network and transaction ID are immutable. Delete/reimport only if correcting an ID.');data.network=data.network.toLowerCase()}const r=await write(e,'UPDATE records SET payload=?,updated=? WHERE id=? AND owner=? AND kind=?'+(kind==='job'?" AND json_extract(payload,'$.status') IN ('Queued','Failed','Canceled')":''),JSON.stringify(data),clock(),id,user.id,kind);if(!changes(r))fail('Not found.',404);return json({id,kind,...data})}
 fail('Not found.',404)
}
async function realVideo(req,e,u){
 const x=await smallJSON(req,12000);
 if(x.authorized!==true)fail('Confirm permission for the exact video, speech and any product claims.');
 const type=x.source_type,src=str(x.source,1800,true),relation=x.relationship||'organic',rid=str(x.relationship_id||'',64);
 if(!['cloud','local','url'].includes(type)||!['organic','portfolio','campaign','affiliate','ugc'].includes(relation))fail('Choose an authorized video source and purpose.');
 if(['campaign','affiliate','ugc'].includes(relation)!==Boolean(rid))fail('Select exactly one approved commercial relationship.');
 const profile=x.clip_profile||'YouTube Shorts';if(!Object.hasOwn(CLIP_PROFILES,profile))fail('Invalid platform style.');
 const rights=str(x.rights,1600,true),brief=str(x.brief||'Find self-contained, truthful moments.',1800,true);
 const attribution={};let context='',label='';
 if(relation==='campaign'){
  const c=await ownedRecord(e,u,'campaign',rid);if(c.status!=='Active'||!c.rights||c.rights.startsWith('NOT VERIFIED'))fail('Confirm campaign enrollment and exact source permission first.');
  attribution.campaign_id=rid;context=c.requirements||'';label=c.name;
 }else if(relation==='affiliate'){
  const offer=await ownedRecord(e,u,'affiliate',rid),product=await ownedRecord(e,u,'product',offer.product_id);
  if(product.status!=='Ready'||!product.evidence||!product.rights)fail('Verify product facts and authorized footage first.');
  attribution.affiliate_id=rid;context='Verified facts: '+product.facts+'\nOffer restrictions: '+offer.notes;label=product.name;
 }else if(relation==='ugc'){
  const deal=await ownedRecord(e,u,'ugc',rid);if(!deal.brief||!deal.agreement||!deal.rights)fail('Record the signed deal, approved brief and media permission first.');
  attribution.ugc_id=rid;context=deal.brief;label=deal.name;
 }else if(relation==='portfolio')context='Uncommissioned portfolio specimen; use genuine footage, no claim of client endorsement.';
 let source,inputs={};
 if(type==='url'){
  requireOwner(u);try{source=youtubeLink(src)}catch(err){fail(err.message)}
  inputs.youtube_url=source.url;source={name:'YouTube · '+source.id};
 }else if(type==='cloud'){
  source=await get(e,"SELECT name FROM assets WHERE id=? AND owner=? AND state='ready' AND mime LIKE 'video/%'",src,u.id);inputs.source_id=src;
 }else{
  source=await get(e,'SELECT name FROM local_sources WHERE id=? AND owner=? AND (seen>? OR EXISTS(SELECT 1 FROM renderer_state WHERE owner=local_sources.owner AND seen>?))',src,u.id,clock()-300000,clock()-ONLINE);inputs.local_source_id=src;
 }
 if(!source)fail('Video source unavailable.');
 const single=['affiliate','ugc','portfolio'].includes(relation);
 const data=await normalize(e,u,'job',{...inputs,...attribution,title:(label?label+' · '+source.name:relation==='portfolio'?'Portfolio · '+source.name:source.name).slice(0,160),format:'clip',rights,brief:(brief+'\n'+context).slice(0,6000),clip_profile:profile,clip_strategy:'Best moments',crop:'Adaptive scene',caption_style:'Native',caption_mode:'Auto speech',selection:'Highlights',clip_seconds:x.clip_seconds??CLIP_PROFILES[profile],max_clips:single?1:(x.max_clips??5),retain_audio:x.retain_audio==='Mute'?'Mute':'Retain authorized audio',export_mode:x.export_mode==='Local only'?'Local only':'Cloud and local',monetization:'none',status:'Queued'},null,type==='url');
 const id=await digest(u.id+':real-video:'+JSON.stringify(data));
 return json(await insertDeterministic(e,u,'job',id,data),201);
}
async function queueURL(req,e,u){
 requireOwner(u);
 const x=await smallJSON(req,5000);let source;try{source=youtubeLink(x.url)}catch(e){fail(e.message)}
 const settings=x.settings||{},data=await normalize(e,u,'job',{
   title:'YouTube · '+source.id,format:'clip',youtube_url:source.url,status:'Queued',
   rights:'Owner standing authorization: original or authorized commercially reusable video and speech; no externally sourced protected music.',
   brief:typeof settings.brief==='string'&&settings.brief.trim()?str(settings.brief,1000):'Authorized video excerpt',
   ...(Object.hasOwn(settings,'clip_profile')?{clip_profile:settings.clip_profile}:{}),
   ...(Object.hasOwn(settings,'clip_strategy')?{clip_strategy:settings.clip_strategy}:{}),
   clip_seconds:settings.clip_seconds??(Object.hasOwn(CLIP_PROFILES,settings.clip_profile)?CLIP_PROFILES[settings.clip_profile]:35),max_clips:settings.max_clips??5,caption_mode:'Auto speech',
   crop:settings.crop??(Object.hasOwn(settings,'clip_strategy')?'Adaptive scene':'Smart reframe'),caption_style:settings.caption_style??(Object.hasOwn(settings,'clip_profile')?'Native':'Bold'),selection:'Highlights',
   retain_audio:settings.retain_audio??'Retain authorized audio',export_mode:settings.export_mode??'Cloud and local',monetization:'none'
 },null,true);
 data.stage=data.required_renderer_version?'Waiting for renderer V'+data.required_renderer_version+'+ (editorial profile)':'Waiting for URL-enabled renderer';
 const jobId=await digest(u.id+':youtube:'+JSON.stringify(data));
 return json(await insertDeterministic(e,u,'job',jobId,data),201);
}
async function batchClips(req,e,u){
 const x=await smallJSON(req,30000),sources=x.sources,requestId=str(x.request_id,64,true);
 if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(requestId)||!Array.isArray(sources)||sources.length<1||sources.length>12||x.authorized!==true)fail('Select 1–12 authorized sources.');
 const refs=await all(e,"SELECT id,kind,payload FROM records WHERE owner=? AND kind IN ('product','affiliate','ugc')",u.id),cache=new Map(refs.map(r=>[r.kind+':'+r.id,r]));
 const entries=[],seen=new Set();
 for(const item of sources){
  if(!item||!['cloud','local'].includes(item.type))fail('Invalid source.');
  const id=str(item.id,64,true),key=item.type+':'+id;if(seen.has(key))fail('Duplicate source.');seen.add(key);
  const source=item.type==='cloud'?await get(e,"SELECT name FROM assets WHERE id=? AND owner=? AND state='ready' AND mime LIKE 'video/%'",id,u.id):await get(e,'SELECT name FROM local_sources WHERE id=? AND owner=? AND (seen>? OR EXISTS(SELECT 1 FROM renderer_state WHERE owner=local_sources.owner AND seen>?))',id,u.id,clock()-300000,clock()-ONLINE);
  if(!source)fail('Source unavailable.');
  const data=await normalize(e,u,'job',{...(x.settings||{}),title:source.name.slice(0,160),format:'clip',source_id:item.type==='cloud'?id:'',local_source_id:item.type==='local'?id:'',status:'Queued'},cache);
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
  let nid=uuid();const now=clock();
  if(x.upload_id!==undefined){
   const key=str(x.upload_id,36,true);if(!/^[a-f0-9-]{36}$/.test(key))fail('Invalid upload ID.');
   nid=await digest(u.id+':browser-upload:'+key);
   const previous=await get(e,'SELECT * FROM assets WHERE id=? AND owner=?',nid,u.id);
   if(previous){
    if(previous.name!==name||previous.size!==size||previous.mime!==mime||previous.rights!==rights)fail('Upload metadata differs from the original attempt.',409);
    const present=previous.state==='ready'?[]:(await all(e,'SELECT num FROM chunks WHERE asset=? ORDER BY num',nid)).map(c=>c.num);
    return json({id:nid,chunkSize:CHUNK,state:previous.state,present})
   }
  }
  await reclaimReviewStorage(e,u,size,1);
  const r=await write(e,"INSERT INTO assets SELECT ?,?,?,?,?,?,'uploading',? WHERE (SELECT COALESCE(SUM(size),0) FROM assets WHERE owner=?) + ?<=? AND (SELECT COALESCE(SUM(size),0) FROM assets)+?<=? AND (SELECT COUNT(*) FROM assets WHERE owner=?)<200",nid,u.id,name,mime,size,rights,now,u.id,size,USER_LIMIT,size,TOTAL_LIMIT,u.id);
  if(!changes(r))fail('Free review storage is full of protected media. Use the local inbox for originals; published review copies will be reclaimed automatically when eligible.',409);
  return json({id:nid,chunkSize:CHUNK,state:'uploading',present:[]},201)
 }
 if(!id)fail('Not found.',404);const a=await ownedAsset(e,u,id);
 if(req.method==='DELETE'&&!op){
  // Explicit cloud deletion releases quota, not the local master. Avoid
  // racing an active job and keep completed job metadata internally consistent.
  const now=clock();
  const active="SELECT 1 FROM records r WHERE r.owner=? AND r.kind='job' AND json_extract(r.payload,'$.status') IN ('Queued','Rendering') AND (json_extract(r.payload,'$.source_id')=? OR json_extract(r.payload,'$.product_asset_id')=? OR EXISTS(SELECT 1 FROM json_each(r.payload,'$.outputs') o WHERE o.value=?) OR EXISTS(SELECT 1 FROM render_uploads ru WHERE ru.job=r.id AND ru.asset=?))";
  const pending="SELECT 1 FROM private_uploads WHERE owner=? AND asset=? AND state!='private' UNION ALL SELECT 1 FROM records WHERE owner=? AND kind='publication' AND json_extract(payload,'$.asset_id')=? AND json_extract(payload,'$.status')!='Uploaded'";
  const changed=await e.DB.batch([
   statement(e,"DELETE FROM assets WHERE id=? AND owner=? AND NOT EXISTS("+active+") AND NOT EXISTS("+pending+")",id,u.id,u.id,id,id,id,id,u.id,id,u.id,id),
   statement(e,`UPDATE records SET payload=json_set(payload,
    '$.outputs',json((SELECT json_group_array(o.value) FROM json_each(payload,'$.outputs') o WHERE o.value!=?)),
    '$.media',json((SELECT json_group_array(json(CASE WHEN json_extract(m.value,'$.asset_id')=? THEN json_set(m.value,'$.asset_id','','$.rendition','') ELSE m.value END)) FROM json_each(payload,'$.media') m)),
    '$.status',CASE WHEN json_extract(payload,'$.status') IN ('Ready','Local ready') THEN CASE WHEN COALESCE(json_extract(payload,'$.local_count'),0)>0 THEN 'Local ready' WHEN EXISTS(SELECT 1 FROM json_each(payload,'$.outputs') o WHERE o.value!=?) THEN 'Ready' ELSE 'Failed' END ELSE json_extract(payload,'$.status') END,
    '$.stage','Cloud copy removed','$.failure',CASE WHEN COALESCE(json_extract(payload,'$.local_count'),0)>0 THEN 'Cloud copy removed to free storage. Local export retained; restore review copies when needed.' ELSE 'Cloud media was removed.' END),updated=?
    WHERE owner=? AND kind='job' AND NOT EXISTS(SELECT 1 FROM assets WHERE id=? AND owner=?) AND EXISTS(SELECT 1 FROM json_each(payload,'$.outputs') o WHERE o.value=?)`,id,id,id,now,u.id,id,u.id,id)
  ]);
  if(!changes(changed[0]))fail('Media is in use by a queued or rendering job or an unfinished publication. Wait or resolve the publication first.',409);
  return json({ok:true});
 }
 if(op==='chunk'&&req.method==='PUT'){
  if(a.state!=='uploading')fail('Upload already finalized.',409);const n=integer(num,0,Math.ceil(a.size/CHUNK)-1),expected=Math.min(CHUNK,a.size-n*CHUNK);
  const data=await smallBytes(req,expected);if(data.length!==expected)fail('Incorrect chunk length.');if(n===0&&!validHeader(a.mime,data))fail('File signature does not match declared media type.');
  const r=await write(e,"INSERT INTO chunks SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM assets WHERE id=? AND owner=? AND state='uploading') ON CONFLICT(asset,num) DO UPDATE SET data=excluded.data",id,n,data.buffer,id,u.id);
  if(!changes(r))fail('Upload no longer active.',409);return json({ok:true})
 }
 if(op==='finish'&&req.method==='POST'){
  if(a.state==='ready')return json({ok:true,replayed:true});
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
const GOOGLE_APP_RECORD='slop-google-oauth-app';
function oauthKeyReady(e){return /^[a-f0-9]{64}$/.test(e.OAUTH_ENCRYPTION_KEY||'')}
async function googleEnvironment(e){
 if(googleReady(e)||!oauthKeyReady(e))return e;
 const row=await get(e,"SELECT payload FROM records WHERE owner='owner' AND kind='oauth_app' AND id=?",GOOGLE_APP_RECORD);
 if(!row)return e;
 try{
  const data=await unseal(e,{id:GOOGLE_APP_RECORD,...JSON.parse(row.payload)});
  if(typeof data.client_id!=='string'||typeof data.client_secret!=='string')return e;
  return {...e,GOOGLE_CLIENT_ID:data.client_id,GOOGLE_CLIENT_SECRET:data.client_secret}
 }catch{return e}
}
async function googleSetup(req,e,u){
 requireOwner(u);
 const redirect_uri=e.ORIGIN+P+'/oauth/google/callback';
 if(req.method==='GET'){
  const effective=await googleEnvironment(e);
  return json({encryption_ready:oauthKeyReady(e),configured:googleReady(effective),cloudflare_configured:googleReady(e),redirect_uri})
 }
 if(req.method!=='POST')fail('Not found.',404);
 if(!oauthKeyReady(e))fail('OAuth encryption key is not installed.',503);
 if(googleReady(e))fail('Google credentials are managed in Cloudflare.',409);
 const x=await smallJSON(req,10000);
 if(typeof x.client_id!=='string'||!/^[A-Za-z0-9_-]{5,220}\.apps\.googleusercontent\.com$/.test(x.client_id)||typeof x.client_secret!=='string'||!/^[A-Za-z0-9_-]{10,300}$/.test(x.client_secret))fail('Choose a valid Google OAuth web application client ID and secret.');
 const [nonce,ciphertext]=await seal(e,GOOGLE_APP_RECORD,{client_id:x.client_id,client_secret:x.client_secret});
 // Do not invalidate existing account tokens or an in-flight OAuth flow.
 const now=clock();
 const changed=await write(e,"INSERT INTO records SELECT ?,'owner','oauth_app',?,?,? WHERE NOT EXISTS(SELECT 1 FROM oauth_links WHERE provider='youtube') AND NOT EXISTS(SELECT 1 FROM oauth_pending WHERE expires>?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated=excluded.updated WHERE records.owner='owner' AND records.kind='oauth_app' AND NOT EXISTS(SELECT 1 FROM oauth_links WHERE provider='youtube') AND NOT EXISTS(SELECT 1 FROM oauth_pending WHERE expires>?)",GOOGLE_APP_RECORD,JSON.stringify({nonce,ciphertext}),now,now,now,now);
 if(!changes(changed))fail('Disconnect existing YouTube connections or finish pending authorization before replacing app credentials.',409);
 return json({configured:true,redirect_uri})
}
async function googleToken(e,values,signal){const result=await fetch('https://oauth2.googleapis.com/token',{method:'POST',signal,headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({...values,client_id:e.GOOGLE_CLIENT_ID,client_secret:e.GOOGLE_CLIENT_SECRET})});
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
// Derive campaign linkage from both current and legacy generated output records, never client claims.
async function linkedCampaigns(e,user,asset){
 const rows=await all(e,`SELECT DISTINCT json_extract(j.payload,'$.campaign_id') AS id,c.payload AS campaign
 FROM records j LEFT JOIN records c ON c.id=json_extract(j.payload,'$.campaign_id') AND c.owner=j.owner AND c.kind='campaign'
 WHERE j.kind='job' AND j.owner=? AND COALESCE(json_extract(j.payload,'$.campaign_id'),'')!=''
 AND (EXISTS(SELECT 1 FROM json_each(j.payload,'$.media') m WHERE json_extract(m.value,'$.asset_id')=?)
 OR EXISTS(SELECT 1 FROM json_each(j.payload,'$.outputs') o WHERE o.value=?))`,user.id,asset,asset);
 return rows.map(row=>({...(row.campaign?JSON.parse(row.campaign):{status:'Unavailable'}),id:row.id}));
}
async function publishPrivate(req,e,user,id){
 if(!googleReady(e))fail('YouTube OAuth is not configured.',503);
 const link=await get(e,'SELECT * FROM oauth_links WHERE owner=? AND id=?',user.id,id);if(!link)fail('Not found.',404);
 const x=await smallJSON(req),title=str(x.title,100,true),description=str(x.description||'',4000),a=await ownedAsset(e,user,str(x.asset_id,64,true));
 if(a.state!=='ready'||!a.mime.startsWith('video/'))fail('Select an uploaded video.');
 if(x.confirm!==true||typeof x.made_for_kids!=='boolean')fail('Explicit upload and audience confirmation required.');
 const snippet=youtubeSnippet(title,description);
 // Legacy private publishing has no paid-placement field. Commercial
 // review assets must use the explicit reviewed-publish route instead.
 if((await linkedCampaigns(e,user,a.id)).length)fail('Campaign videos must use Review & publish with the current campaign rules.');
 if(await get(e,"SELECT 1 AS found FROM records r JOIN json_each(r.payload,'$.media') m WHERE r.owner=? AND r.kind='job' AND json_extract(m.value,'$.asset_id')=? AND COALESCE(json_extract(m.value,'$.disclosure'),'')!='' LIMIT 1",user.id,a.id))fail('Commercial clips must use Review & publish with the required disclosure and paid-promotion setting.');
 const reviewed=await get(e,"SELECT id FROM records WHERE owner=? AND kind='publication' AND json_extract(payload,'$.channel')=? AND json_extract(payload,'$.asset_id')=?",user.id,link.channel,a.id);
 if(reviewed)fail('This video/account has an existing reviewed submission. Check publishing history.',409);
 const prior=await get(e,'SELECT * FROM private_uploads WHERE owner=? AND channel=? AND asset=?',user.id,link.channel,a.id);
 if(prior?.state==='private')return json({id:prior.video_id,url:'https://www.youtube.com/watch?v='+encodeURIComponent(prior.video_id),privacy:'private',existing:true});
 if(prior)fail('An earlier upload may have reached YouTube. Check Studio; automatic retry is blocked.',409);
 const secret=await unseal(e,link),t=await googleToken(e,{refresh_token:secret.refresh_token,grant_type:'refresh_token'});
 // Upload using the documented multipart/related form. Private by design; failure never records a public post.
 const meta=JSON.stringify({snippet,status:{privacyStatus:'private',selfDeclaredMadeForKids:x.made_for_kids===true}});
 const boundary='slop_'+token(),parts=[enc.encode('--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+meta+'\r\n--'+boundary+'\r\nContent-Type: '+a.mime+'\r\n\r\n')];
 for(let n=0;n<Math.ceil(a.size/CHUNK);n++){const c=await get(e,'SELECT data FROM chunks WHERE asset=? AND num=?',a.id,n);if(!c)fail('Incomplete media.',409);parts.push(new Uint8Array(c.data))}
 parts.push(enc.encode('\r\n--'+boundary+'--\r\n'));
 // Reserve the exact asset/channel pair before contacting the provider. Local 10/day guard,
 // in addition to provider quota; no account cycling, blind retries or public posting.
 const reserved=await write(e,"INSERT INTO private_uploads SELECT ?,?,?,'sending',NULL,? WHERE ((SELECT COUNT(*) FROM private_uploads WHERE owner=? AND updated>?)+(SELECT COUNT(*) FROM records WHERE owner=? AND kind='publication' AND created>?))<10 AND NOT EXISTS(SELECT 1 FROM records WHERE owner=? AND kind='publication' AND json_extract(payload,'$.channel')=? AND json_extract(payload,'$.asset_id')=?) AND EXISTS(SELECT 1 FROM assets WHERE id=? AND owner=? AND state='ready') ON CONFLICT(owner,channel,asset) DO NOTHING",user.id,link.channel,a.id,clock(),user.id,clock()-DAY,user.id,clock()-DAY,user.id,link.channel,a.id,a.id,user.id);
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
// Reviewed, explicit user-triggered delivery. Public visibility is never
// inferred from the requested visibility or from a successful HTTP code alone.
async function publishReviewed(req,e,user,id){
 if(!googleReady(e))fail('Connect YouTube after its OAuth application is configured.',503);
 const link=await get(e,"SELECT * FROM oauth_links WHERE owner=? AND id=? AND provider='youtube'",user.id,id);if(!link)fail('Not found.',404);
 const x=await smallJSON(req,10000),asset=await ownedAsset(e,user,str(x.asset_id,64,true)),title=str(x.title,100,true),description=str(x.description||'',4000);
 if(asset.state!=='ready'||!asset.mime.startsWith('video/'))fail('Select a ready review video.');
 if(x.confirm!==true||typeof x.made_for_kids!=='boolean'||typeof x.paid_promotion!=='boolean'||!['public','unlisted','private'].includes(x.privacy))fail('Review the clip, select visibility, audience and promotion status.');
 const snippet=youtubeSnippet(title,description);
 const disclosures=(await all(e,"SELECT DISTINCT json_extract(m.value,'$.disclosure') AS disclosure FROM records r JOIN json_each(r.payload,'$.media') m WHERE r.owner=? AND r.kind='job' AND json_extract(m.value,'$.asset_id')=? AND COALESCE(json_extract(m.value,'$.disclosure'),'')!=''",user.id,asset.id)).map(r=>r.disclosure);
 if(disclosures.length&&(!x.paid_promotion||disclosures.some(d=>!description.toLowerCase().includes(d.toLowerCase()))))fail('Keep the required commercial disclosure in the description and confirm paid promotion.');
 const key=await digest(user.id+':reviewed-publish:'+link.channel+':'+asset.id);
 const prior=await get(e,"SELECT * FROM records WHERE id=? AND owner=? AND kind='publication'",key,user.id);
 if(prior){
  const p=record(prior);if(p.status==='Uploaded')return json({publication:p,existing:true});
  fail('This account/video already has a pending or uncertain attempt. Check publishing history before taking further action.',409);
 }
 const legacy=await get(e,'SELECT * FROM private_uploads WHERE owner=? AND channel=? AND asset=?',user.id,link.channel,asset.id);
 if(legacy)fail('This video already has an earlier upload attempt. Check YouTube Studio.',409);
 const campaignRefs=campaignPublicationGate(await linkedCampaigns(e,user,asset.id),x.campaign_preapproval_ref);
 if(campaignRefs.campaign_ids.length&&!x.paid_promotion)fail('Confirm the required campaign paid promotion disclosure.');
 const credential=await unseal(e,link),t=await googleToken(e,{refresh_token:credential.refresh_token,grant_type:'refresh_token'});
 const boundary='slop_'+token(),meta=JSON.stringify({snippet,status:{privacyStatus:x.privacy,selfDeclaredMadeForKids:x.made_for_kids},paidProductPlacementDetails:{hasPaidProductPlacement:x.paid_promotion}});
 const parts=[enc.encode('--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+meta+'\r\n--'+boundary+'\r\nContent-Type: '+asset.mime+'\r\n\r\n')];
 for(let n=0;n<Math.ceil(asset.size/CHUNK);n++){const c=await get(e,'SELECT data FROM chunks WHERE asset=? AND num=?',asset.id,n);if(!c)fail('Review video incomplete.',409);parts.push(new Uint8Array(c.data))}
 parts.push(enc.encode('\r\n--'+boundary+'--\r\n'));
 const now=clock(),data={title,description,asset_id:asset.id,channel:link.channel,account:link.title,provider:'youtube',status:'Sending',requested_privacy:x.privacy,privacy:'',upload_status:'',video_id:'',url:'',made_for_kids:x.made_for_kids,paid_promotion:x.paid_promotion,...(campaignRefs.campaign_ids.length?campaignRefs:{})};
 const reserve=await write(e,`INSERT INTO records SELECT ?,?,'publication',?,?,? WHERE (SELECT COUNT(*) FROM records WHERE owner=?)<1000 AND ((SELECT COUNT(*) FROM private_uploads WHERE owner=? AND updated>?)+(SELECT COUNT(*) FROM records WHERE owner=? AND kind='publication' AND created>?))<10 AND NOT EXISTS(SELECT 1 FROM private_uploads WHERE owner=? AND channel=? AND asset=?) AND EXISTS(SELECT 1 FROM assets WHERE id=? AND owner=? AND state='ready') ON CONFLICT(id) DO NOTHING`,key,user.id,JSON.stringify(data),now,now,user.id,user.id,now-DAY,user.id,now-DAY,user.id,link.channel,asset.id,asset.id,user.id);
 if(!changes(reserve))fail('Duplicate submission or 10/day workspace review limit reached.',409);
 try{
  const res=await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=multipart&part=snippet,status,paidProductPlacementDetails&notifySubscribers=false',{method:'POST',headers:{authorization:'Bearer '+t.access_token,'content-type':'multipart/related; boundary='+boundary},body:new Blob(parts)});
  if(!res.ok)throw new Error('Upload rejected or response uncertain');
  let info=await res.json();const vid=info.id;
  if(!/^[A-Za-z0-9_-]{11}$/.test(vid||''))throw new Error('Missing video receipt');
  data.video_id=vid;data.url='https://www.youtube.com/watch?v='+vid;
  // Some responses omit the requested parts; ask the official API for verified state.
  if(!info.status?.privacyStatus||!info.snippet?.channelId){
   const verification=await fetch('https://www.googleapis.com/youtube/v3/videos?part=snippet,status&id='+encodeURIComponent(vid),{headers:{authorization:'Bearer '+t.access_token}});
   if(!verification.ok)throw new Error('Provider verification unavailable');
   info=(await verification.json()).items?.[0]||{};
  }
  if(info.snippet?.channelId!==link.channel||!['public','unlisted','private'].includes(info.status?.privacyStatus))throw new Error('Provider visibility or channel could not be verified');
  data.status='Uploaded';data.privacy=info.status.privacyStatus;data.upload_status=typeof info.status.uploadStatus==='string'?info.status.uploadStatus:'unknown';
  await write(e,"UPDATE records SET payload=?,updated=? WHERE id=? AND owner=? AND kind='publication'",JSON.stringify(data),clock(),key,user.id);
  return json({publication:{id:key,...data},existing:false},201);
 }catch(err){
  data.status='Needs check';data.failure='Provider response uncertain. Check YouTube Studio before resubmitting; no automatic retry.';
  await write(e,"UPDATE records SET payload=?,updated=? WHERE id=? AND owner=? AND kind='publication'",JSON.stringify(data),clock(),key,user.id);
  fail(data.failure,502);
 }
}
// Upload receipts are immutable for duplicate prevention. Provider observations
// live separately, never extending the upload quota window or changing intent.
const TRACKING_COOLDOWN=60000,TRACKING_TTL=7*DAY,TRACKING_LIMIT=1000;
const validVideoID=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{11}$/.test(id);
const observationCounter=x=>typeof x==='string'&&/^\d{1,24}$/.test(x)?x:null;
const observedText=(x,max=160)=>typeof x==='string'?x.slice(0,max):'';
const observedDate=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))?new Date(x).toISOString():null;
const trackingCacheKey=u=>digest(u.id+':youtube-tracking-cache');
async function uploadTracking(e,u){
 const cacheID=await trackingCacheKey(u),now=clock();
 const [reviewed,legacy,links,cache,throttle]=await Promise.all([
  all(e,"SELECT * FROM records WHERE owner=? AND kind='publication' ORDER BY created DESC LIMIT ?",u.id,TRACKING_LIMIT+1),
  all(e,"SELECT p.*,a.name FROM private_uploads p LEFT JOIN assets a ON a.id=p.asset AND a.owner=p.owner WHERE p.owner=? ORDER BY p.updated DESC LIMIT ?",u.id,TRACKING_LIMIT+1),
  all(e,"SELECT id,channel,title FROM oauth_links WHERE owner=? AND provider='youtube'",u.id),
  get(e,"SELECT payload FROM records WHERE id=? AND owner=? AND kind='publication_tracking'",cacheID,u.id),
  get(e,'SELECT window FROM throttles WHERE id=?','tracking:'+u.id)
 ]);
 const channels=new Map(links.map(l=>[l.channel,l])),observations=cache?JSON.parse(cache.payload):{};
 if(cache&&Object.values(observations).every(o=>o.checked_at<=now-TRACKING_TTL))await write(e,"DELETE FROM records WHERE id=? AND owner=? AND kind='publication_tracking' AND payload=?",cacheID,u.id,cache.payload);
 const receipts=[
  ...reviewed.slice(0,TRACKING_LIMIT).map(r=>{const p=record(r);return {key:'reviewed:'+r.id,title:p.title,account:p.account,channel:p.channel,asset_id:p.asset_id,status:p.status,requested_privacy:p.requested_privacy,receipt_privacy:p.privacy,receipt_upload_status:p.upload_status,receipt_at:p.created,receipt_timestamp:'Submitted',video_id:p.video_id,failure:p.failure||''}}),
  ...legacy.slice(0,TRACKING_LIMIT).map(p=>({key:'legacy:'+p.channel+':'+p.asset,title:p.name||'Private upload',account:channels.get(p.channel)?.title||'YouTube',channel:p.channel,asset_id:p.asset,status:p.state==='private'?'Uploaded':p.state==='sending'?'Sending':'Needs check',requested_privacy:'private',receipt_privacy:p.state==='private'?'private':'',receipt_at:p.updated,receipt_timestamp:'Receipt',video_id:p.video_id,failure:p.state==='uncertain'?'Check YouTube Studio before taking further action.': ''}))
 ].sort((a,b)=>b.receipt_at-a.receipt_at).map(p=>{
  const connected=channels.has(p.channel),id=validVideoID(p.video_id)?p.video_id:'';
  const saved=connected&&id?observations[p.key]:null;
  const observation=saved&&saved.video_id===id&&saved.channel===p.channel&&saved.link_id===channels.get(p.channel)?.id&&saved.checked_at>now-TRACKING_TTL?{...saved}:null;
  // An error can never keep showing old counters past their independent TTL.
  if(observation?.observed_at<=now-TRACKING_TTL){for(const field of ['title','privacy','upload_status','processing_status','failure_reason','published_at','view_count','like_count','comment_count','observed_at'])delete observation[field]}
  return {...p,account:channels.get(p.channel)?.title||p.account||'YouTube',video_id:id,connected,observation,url:id?'https://www.youtube.com/watch?v='+id:'',studio_url:id?'https://studio.youtube.com/video/'+id+'/edit':''}
 });
 return {receipts,next_refresh_at:Math.max(0,(throttle?.window||0)+TRACKING_COOLDOWN),truncated:reviewed.length>TRACKING_LIMIT||legacy.length>TRACKING_LIMIT,limit_per_kind:TRACKING_LIMIT};
}
async function refreshUploadTracking(req,e,u){
 const x=await smallJSON(req,12000);
 if(!Array.isArray(x.ids)||x.ids.length<1||x.ids.length>50||new Set(x.ids).size!==x.ids.length||x.ids.some(id=>typeof id!=='string'||id.length>160))fail('Select 1–50 upload receipts.');
 e=await googleEnvironment(e);if(!googleReady(e))fail('Connect YouTube to refresh publishing status.',503);
 const current=await uploadTracking(e,u),available=new Map(current.receipts.map(p=>[p.key,p]));
 const selected=x.ids.map(id=>available.get(id));
 if(selected.some(p=>!p))fail('Upload receipt not found.',404);
 if(selected.some(p=>!p.connected||!p.video_id))fail('Refresh only connected receipts with a confirmed video ID.',409);
 const groups=new Map();for(const p of selected){if(!groups.has(p.channel))groups.set(p.channel,[]);groups.get(p.channel).push(p)}
 if(groups.size>8)fail('Filter to at most eight connected channels before refreshing.');
 const now=clock();
 const rate=await write(e,"INSERT INTO throttles VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET window=excluded.window,hits=1 WHERE throttles.window<=?",'tracking:'+u.id,now,now-TRACKING_COOLDOWN);
 if(!changes(rate))fail('Please wait one minute between upload-status refreshes.',429);
 const cacheID=await trackingCacheKey(u),links=await all(e,"SELECT * FROM oauth_links WHERE owner=? AND provider='youtube'",u.id);
 const observations=Object.fromEntries(current.receipts.filter(p=>p.observation).map(p=>[p.key,p.observation]));
 await Promise.all([...groups].map(async([channel,receipts])=>{
  const link=links.find(l=>l.channel===channel);
  let results=new Map(),problem='';
  try{
   if(!link)throw new Error('Disconnected');
   const signal=AbortSignal.timeout(12000),secret=await unseal(e,link),t=await googleToken(e,{refresh_token:secret.refresh_token,grant_type:'refresh_token'},signal);
   if(!t.access_token)throw new Error('Authorization unavailable');
   const query=new URLSearchParams({part:'snippet,status,statistics,processingDetails',id:[...new Set(receipts.map(p=>p.video_id))].join(','),fields:'items(id,snippet(title,channelId,publishedAt),status(privacyStatus,uploadStatus,failureReason,rejectionReason),processingDetails(processingStatus,processingFailureReason),statistics(viewCount,likeCount,commentCount))'});
   const res=await fetch('https://www.googleapis.com/youtube/v3/videos?'+query,{signal,headers:{authorization:'Bearer '+t.access_token}});
   if(!res.ok)problem=res.status===403?'YouTube denied this status request (permissions or quota). Check Studio.':res.status===429?'YouTube rate limit reached. Try later.':'YouTube status is temporarily unavailable.';
   else{const data=await res.json();if(!Array.isArray(data.items))throw new Error('Invalid response');for(const v of data.items)if(v?.snippet?.channelId===channel&&validVideoID(v.id))results.set(v.id,v)}
  }catch{problem='YouTube authorization or status request failed. Check the connected account and Studio.'}
  for(const p of receipts){
   const v=results.get(p.video_id),checked_at=clock();
   const base={video_id:p.video_id,channel,link_id:link?.id||'',checked_at};
   if(problem||!v){
    observations[p.key]={...(observations[p.key]||{}),...base,sync_status:problem?'error':'unavailable',message:problem||'Video was not returned for this channel. Check Studio; do not assume deletion or retry the upload.'};
    continue
   }
   observations[p.key]={...base,sync_status:'verified',observed_at:checked_at,title:observedText(v.snippet?.title),privacy:observedText(v.status?.privacyStatus,30),upload_status:observedText(v.status?.uploadStatus,30),processing_status:observedText(v.processingDetails?.processingStatus,30),failure_reason:observedText(v.processingDetails?.processingFailureReason||v.status?.failureReason||v.status?.rejectionReason,100),published_at:observedDate(v.snippet?.publishedAt),view_count:observationCounter(v.statistics?.viewCount),like_count:observationCounter(v.statistics?.likeCount),comment_count:observationCounter(v.statistics?.commentCount)};
  }
 }));
 await write(e,"INSERT INTO records VALUES(?,?,'publication_tracking',?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated=excluded.updated WHERE records.owner=excluded.owner AND records.kind='publication_tracking'",cacheID,u.id,JSON.stringify(Object.fromEntries(Object.entries(observations).sort((a,b)=>b[1].checked_at-a[1].checked_at).slice(0,400))),now,now);
 return json(await uploadTracking(e,u))
}

async function activeClaim(e,u,id,claim,required=true){
 if(typeof id!=='string'||!/^[a-f0-9-]{36,64}$/.test(id)||typeof claim!=='string'||!/^[a-f0-9]{64}$/.test(claim))fail('Invalid renderer claim.',409);
 const hash=await digest(claim);
 const r=await get(e,"SELECT a.job FROM agent_claims a JOIN records r ON r.id=a.job WHERE a.job=? AND a.owner=? AND a.hash=? AND a.created>? AND json_extract(r.payload,'$.status')='Rendering' AND json_extract(r.payload,'$.agent_claim')=a.hash",id,u.id,hash,clock()-LEASE);
 if(!r&&required)fail('Render lease ended. Stop this job.',409);return r?hash:null
}
async function reserveRenderAsset(req,e,u){
 const x=await smallJSON(req,5000),job=str(x.job_id,64,true),claim=str(x.claim,64,true);await activeClaim(e,u,job,claim);
 const name=str(x.name,180,true),mime=str(x.mime,100,true),size=integer(x.size,12,FILE_LIMIT),rights=str(x.rights,1800,true),fingerprint=str(x.fingerprint,64,true);
 if(!mimes.has(mime)||!(/^[a-f0-9]{64}$/.test(fingerprint))||x.authorized!==true)fail('Invalid render asset.');
 const id=await digest(u.id+':'+job+':'+name);
 const target=await get(e,"SELECT json_extract(payload,'$.review_file') AS file FROM records WHERE id=? AND owner=? AND kind='job'",job,u.id);
 if(target?.file&&target.file!==name)fail('Only the selected draft may be restored.',409);
 const existing=await get(e,'SELECT a.state,a.size,a.mime,r.fingerprint FROM assets a JOIN render_uploads r ON a.id=r.asset WHERE a.id=? AND a.owner=? AND r.job=?',id,u.id,job);
 if(existing){
  if(existing.size!==size||existing.mime!==mime||existing.fingerprint!==fingerprint)fail('A previous render of this file differs; local output kept.',409);
  const present=existing.state==='ready'?[]:(await all(e,'SELECT num FROM chunks WHERE asset=? ORDER BY num',id)).map(x=>x.num);
  return json({id,chunkSize:CHUNK,state:existing.state,present})
 }
 await reclaimReviewStorage(e,u,size,1);
 const result=await e.DB.batch([
  statement(e,"INSERT INTO assets SELECT ?,?,?,?,?,?,'uploading',? WHERE (SELECT COALESCE(SUM(size),0) FROM assets WHERE owner=?) + ?<=? AND (SELECT COALESCE(SUM(size),0) FROM assets)+?<=? AND (SELECT COUNT(*) FROM assets WHERE owner=?)<200",id,u.id,name,mime,size,rights,clock(),u.id,size,USER_LIMIT,size,TOTAL_LIMIT,u.id),
  statement(e,'INSERT INTO render_uploads SELECT id,?,?,? FROM assets WHERE id=? AND owner=?',job,u.id,fingerprint,id,u.id)
 ]);
 if(!changes(result[0]))fail('Free review storage is full of protected or currently publishing media; local master retained for later review.',409);
 return json({id,chunkSize:CHUNK,state:'uploading',present:[]},201)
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
  await e.DB.batch([
   statement(e,"DELETE FROM local_sources WHERE owner=? AND id NOT IN (SELECT json_extract(value,'$.id') FROM json_each(?))",u.id,JSON.stringify(rows)),
   statement(e,`INSERT INTO local_sources SELECT ?,json_extract(value,'$.id'),json_extract(value,'$.name'),json_extract(value,'$.size'),json_extract(value,'$.has_srt'),? FROM json_each(?) WHERE true ON CONFLICT(owner,id) DO UPDATE SET name=excluded.name,size=excluded.size,has_srt=excluded.has_srt,seen=excluded.seen WHERE local_sources.name!=excluded.name OR local_sources.size!=excluded.size OR local_sources.has_srt!=excluded.has_srt`,u.id,clock(),JSON.stringify(rows))
  ]);
  return json({ok:true});
 }
 if(parts[0]==='heartbeat'&&req.method==='POST'){
  const x=await smallJSON(req,4000),allow=x.allow_auto===true;
  await write(e,'INSERT INTO renderer_state VALUES(?,?,?) ON CONFLICT(owner) DO UPDATE SET seen=excluded.seen,allow_auto=excluded.allow_auto',u.id,clock(),allow?1:0);
  {
   const cap=x.allow_url===true&&u.role==='owner'?1:0,version=Number.isInteger(x.renderer_version)&&x.renderer_version>=0&&x.renderer_version<=1000?x.renderer_version:0;
   await write(e,"INSERT INTO automation_settings VALUES(?,?,?) ON CONFLICT(owner) DO UPDATE SET payload=json_set(automation_settings.payload,'$.url_capable',?,'$.renderer_version',?) WHERE COALESCE(json_extract(automation_settings.payload,'$.url_capable'),0)!=? OR COALESCE(json_extract(automation_settings.payload,'$.renderer_version'),0)!=?",u.id,JSON.stringify({url_capable:cap,renderer_version:version}),clock(),cap,version,cap,version);
  }
  if(x.job_id){
   const hash=await activeClaim(e,u,x.job_id,x.claim);
   const stage=str(x.stage||'Rendering',100),progress=integer(x.progress??0,0,99);
   const r=await e.DB.batch([
    statement(e,"UPDATE agent_claims SET created=? WHERE job=? AND owner=? AND hash=? AND EXISTS(SELECT 1 FROM records WHERE id=? AND json_extract(payload,'$.status')='Rendering')",clock(),x.job_id,u.id,hash,x.job_id),
    statement(e,"UPDATE records SET payload=json_set(payload,'$.stage',?,'$.progress',?),updated=? WHERE id=? AND owner=? AND json_extract(payload,'$.status')='Rendering' AND json_extract(payload,'$.agent_claim')=? AND (COALESCE(json_extract(payload,'$.stage'),'')!=? OR COALESCE(json_extract(payload,'$.progress'),0)!=?)",stage,progress,clock(),x.job_id,u.id,hash,stage,progress)
   ]);
   if(!changes(r[0]))fail('Render lease ended. Stop this job.',409)
  }
  return json({ok:true,automation:allow?await automation(e,u):{enabled:false}})
 }
 if(parts[0]==='reserve'&&req.method==='POST')return reserveRenderAsset(req,e,u);
 if(parts[0]==='storage'&&req.method==='POST'){
  const x=await smallJSON(req,4000);await activeClaim(e,u,x.job_id,x.claim);
  const s=await reclaimReviewStorage(e,u,integer(x.bytes??0,0,USER_LIMIT),integer(x.slots??1,0,25));
  return json({...s,policy:'published-review-copies'});
 }
 if(parts[0]==='next'&&req.method==='POST'){
  const x=await smallJSON(req,4000),claim=x.claim||token();if(!/^[a-f0-9]{64}$/.test(claim))fail('Invalid claim.');
  const hash=await digest(claim);
  await recoverExpired(e,u);await retireLegacySamples(e,u);
  // One-time repair of this exact V19 false-negative error. The owner asked
  // to retry that failed source; never regenerate completed or partner jobs.
  if(u.role==='owner'&&x.accept_url===true&&Number.isInteger(x.renderer_version)&&x.renderer_version>=20){
   await write(e,`UPDATE records SET payload=json_remove(json_set(payload,'$.status','Queued','$.stage','Retrying with adaptive V20 selection','$.progress',0,'$.attempts',0,'$.failure','','$.required_renderer_version',20),'$.agent_claim','$.agent_receipt','$.agent_finish_hash'),updated=? WHERE owner=? AND kind='job' AND json_extract(payload,'$.format')='clip' AND json_extract(payload,'$.status')='Failed' AND COALESCE(json_extract(payload,'$.local_count'),0)=0 AND COALESCE(json_array_length(payload,'$.outputs'),0)=0 AND COALESCE(json_array_length(payload,'$.media'),0)=0 AND COALESCE(json_extract(payload,'$.youtube_url'),'')!='' AND instr(COALESCE(json_extract(payload,'$.failure'),''),'No sustained comedy sequence with enough preceding context and multiple supported beats was found.')=1`,clock(),u.id);
  }
  let job=await get(e,"SELECT r.* FROM records r JOIN agent_claims a ON a.job=r.id WHERE a.owner=? AND a.hash=? AND a.created>? AND json_extract(r.payload,'$.status')='Rendering'",u.id,hash,clock()-LEASE);
  if(!job){
   job=await get(e,"SELECT * FROM records WHERE owner=? AND kind='job' AND json_extract(payload,'$.status')='Queued' AND (CASE WHEN json_extract(payload,'$.clip_strategy')='Comedy first' AND COALESCE(json_extract(payload,'$.review_retry'),0)!=1 THEN MAX(20,COALESCE(json_extract(payload,'$.required_renderer_version'),0)) ELSE COALESCE(json_extract(payload,'$.required_renderer_version'),0) END)<=? AND ((json_extract(payload,'$.review_retry')=1 AND ?=1) OR (COALESCE(json_extract(payload,'$.review_retry'),0)=0 AND (COALESCE(json_extract(payload,'$.youtube_url'),'')='' OR ?=1) AND (COALESCE(json_extract(payload,'$.local_source_id'),'')='' OR EXISTS(SELECT 1 FROM local_sources WHERE owner=? AND id=json_extract(records.payload,'$.local_source_id') AND (seen>? OR EXISTS(SELECT 1 FROM renderer_state WHERE owner=local_sources.owner AND seen>?)))))) ORDER BY created LIMIT 1",u.id,Number.isInteger(x.renderer_version)&&x.renderer_version>=0?x.renderer_version:0,Number.isInteger(x.renderer_version)&&x.renderer_version>=10?1:0,x.accept_url===true&&u.role==='owner'&&Number.isInteger(x.renderer_version)&&x.renderer_version>=8?1:0,u.id,clock()-300000,clock()-ONLINE);
   if(!job&&Number.isInteger(x.renderer_version)&&x.renderer_version>=REVIEW_STORAGE_VERSION){
    const waitBytes="COALESCE(json_extract(payload,'$.storage_wait_bytes'),CASE WHEN instr(lower(COALESCE(json_extract(payload,'$.failure'),'')),'storage could not fit')>0 OR instr(lower(COALESCE(json_extract(payload,'$.failure'),'')),'storage quota reached')>0 THEN 786432 ELSE 0 END)";
    const waitingRows=await all(e,`SELECT *,${waitBytes} AS minimum FROM records WHERE owner=? AND kind='job' AND json_extract(payload,'$.status')='Local ready'
     AND ${waitBytes}>0 AND json_extract(payload,'$.export_mode')='Cloud and local'
     AND length(json_extract(payload,'$.export_fingerprint'))=64 AND json_extract(payload,'$.local_count')=json_array_length(payload,'$.media')
     AND updated<=? AND COALESCE(json_extract(payload,'$.required_renderer_version'),0)<=? AND EXISTS(SELECT 1 FROM json_each(payload,'$.media') m WHERE COALESCE(json_extract(m.value,'$.asset_id'),'')='' AND COALESCE(json_extract(m.value,'$.archived_asset_id'),'')='') ORDER BY created LIMIT 10`,u.id,clock()-REVIEW_ARCHIVE_GRACE,x.renderer_version);
    if(waitingRows.length){
     const capacity=await storageStatus(e,u);
     const waiting=waitingRows.find(r=>r.minimum<=capacity.available+capacity.reclaimable&&capacity.assetSlots+capacity.reclaimableSlots>0);
     if(waiting){
      const prior=JSON.parse(waiting.payload),minimum=waiting.minimum,pending=(prior.media||[]).filter(m=>!m.asset_id&&!m.archived_asset_id).length;
      // Same-job completed posts may occupy all capacity. Reclaim before
      // changing its status to Rendering (when all its media are pinned).
      const usable=await reclaimReviewStorage(e,u,Math.min(USER_LIMIT,Math.max(minimum,pending*FILE_LIMIT)),Math.max(1,pending));
      const current=await get(e,'SELECT updated FROM records WHERE id=? AND owner=?',waiting.id,u.id);
      if(usable.available<minimum||!usable.assetSlots||!current)return json({job:null});
      const r=await write(e,`UPDATE records SET payload=json_remove(json_set(payload,'$.status','Queued','$.stage','Automatic review sync','$.progress',0,'$.attempts',0,'$.review_retry',json('true'),'$.restore_archived',json('false'),'$.storage_wait_bytes',0,'$.required_renderer_version',MAX(COALESCE(json_extract(payload,'$.required_renderer_version'),0),?)),'$.agent_claim','$.agent_receipt','$.agent_finish_hash','$.review_file'),updated=? WHERE owner=? AND id=? AND updated=? AND json_extract(payload,'$.status')='Local ready' AND ${waitBytes}>0`,REVIEW_STORAGE_VERSION,clock(),u.id,waiting.id,current.updated);
      if(changes(r))job=await get(e,'SELECT * FROM records WHERE owner=? AND id=?',u.id,waiting.id);
     }
    }
   }
   if(!job)return json({job:null});
   const r=await e.DB.batch([
    statement(e,"UPDATE records SET payload=json_set(payload,'$.status','Rendering','$.stage','Preparing','$.progress',0,'$.attempts',COALESCE(json_extract(payload,'$.attempts'),0)+1,'$.agent_claim',?),updated=? WHERE id=? AND owner=? AND kind='job' AND json_extract(payload,'$.status')='Queued' AND NOT EXISTS(SELECT 1 FROM agent_claims WHERE owner=? AND created>?)",hash,clock(),job.id,u.id,u.id,clock()-LEASE),
    statement(e,"INSERT INTO agent_claims SELECT id,owner,?,? FROM records WHERE id=? AND owner=? AND json_extract(payload,'$.agent_claim')=? ON CONFLICT(job) DO UPDATE SET hash=excluded.hash,created=excluded.created",hash,clock(),job.id,u.id,hash)
   ]);
   if(!changes(r[0]))return json({job:null});
   job=await get(e,'SELECT * FROM records WHERE id=? AND owner=?',job.id,u.id);
  }
  const j=record(job);delete j.draft_edits;delete j.draft_thumbnails;const a=j.source_id?await get(e,"SELECT * FROM assets WHERE id=? AND owner=? AND state='ready'",j.source_id,u.id):null;
  const photo=j.product_asset_id?await get(e,"SELECT * FROM assets WHERE id=? AND owner=? AND state='ready' AND mime LIKE 'image/%'",j.product_asset_id,u.id):null;
  const storage=await storageSnapshot(e,u);
  let review_ready=[];
  if(j.review_retry===true){
   review_ready=(await all(e,"SELECT a.id FROM assets a JOIN json_each(?) o ON o.value=a.id WHERE a.owner=? AND a.state='ready'",JSON.stringify(j.outputs||[]),u.id)).map(r=>r.id);
   const allowed=new Set(review_ready);j.outputs=review_ready;j.media=(j.media||[]).map(m=>({...m,asset_id:allowed.has(m.asset_id)?m.asset_id:''}));
  }
  return json({job:j,claim,review_ready,source:a?publicAsset(a):null,photo:photo?publicAsset(photo):null,storage:{...storage,policy:'published-review-copies'}})
 }
 if(parts[0]==='finish'&&req.method==='POST'){
  const x=await smallJSON(req,250000),id=str(x.job_id,64,true),claim=str(x.claim,64,true);let status=x.status;
  if(!['Ready','Local ready','Failed'].includes(status))fail('Invalid status.');
  const hash=await digest(claim),finishHash=await digest(JSON.stringify(x));
  const row=await get(e,"SELECT payload FROM records WHERE id=? AND owner=? AND kind='job'",id,u.id);
  if(!row)fail('Not found.',404);const current=JSON.parse(row.payload);
  if(current.agent_receipt===hash&&current.agent_finish_hash===finishHash){await write(e,'DELETE FROM agent_claims WHERE job=? AND owner=? AND hash=?',id,u.id,hash);return json({ok:true,replayed:true})}
  await activeClaim(e,u,id,claim);

  let outputs=Array.isArray(x.outputs)?x.outputs:[];if(outputs.length>25||new Set(outputs).size!==outputs.length)fail('Too many outputs.');
  for(const a of outputs)if(typeof a!=='string'||!await get(e,"SELECT id FROM assets WHERE owner=? AND id=? AND state='ready'",u.id,a))fail('Output media not found.');
  if(status==='Ready'&&!outputs.length&&current.review_retry!==true)fail('Ready requires uploaded outputs.');
  let local_count=integer(x.local_count??0,0,25),export_folder=str(x.export_folder||'',110);
  if(status==='Local ready'&&(!local_count||!new RegExp('^'+id+'/[a-f0-9]{20}$').test(export_folder)))fail('Local export metadata required.');
  if(export_folder&&!new RegExp('^'+id+'/[a-f0-9]{20}$').test(export_folder))fail('Invalid export folder.');
  let export_fingerprint=str(x.export_fingerprint||'',64);
  if(export_fingerprint&&!/^[a-f0-9]{64}$/.test(export_fingerprint))fail('Invalid export fingerprint.');
  if(export_fingerprint&&!export_folder)fail('Export fingerprint requires a local export.');
  const media=Array.isArray(x.media)?x.media:[];if(media.length>25)fail('Too many media metadata entries.');
  let metadata=media.map(m=>({asset_id:str(m.asset_id||'',64),title:str(m.title,160,true),caption:str(m.caption||'',4000),disclosure:str(m.disclosure||'',300),duration:Math.round(integer(Math.round(Number(m.duration||0)*1000),0,180000)/1000),score:m.score==null?null:integer(m.score,0,100),reason:str(m.reason||'',240),framing:str(m.framing||'',120),description:str(m.description||'',1000),hashtags:str(m.hashtags||'',300),post_caption:str(m.post_caption||'',4000),file:str(m.file||'',100),rendition:str(m.rendition||'',100),clip_profile:CLIP_PROFILE_NAMES.includes(m.clip_profile)?m.clip_profile:(current.clip_profile||'Universal'),hook:str(m.hook||'',130),edit_notes:str(m.edit_notes||'',400),...editorialMetadata(m)}));
  if(metadata.some(m=>m.asset_id&&!outputs.includes(m.asset_id)))fail('Media metadata is not an output.');

  if(current.review_retry===true){
   const priorReady=(await all(e,"SELECT a.id FROM assets a JOIN json_each(?) o ON o.value=a.id WHERE a.owner=? AND a.state='ready'",JSON.stringify(current.outputs||[]),u.id)).map(r=>r.id);
   const priorSet=new Set(priorReady);
   if(status==='Failed'){
    // The local file may have moved or been damaged. Preserve the prior
    // catalog and report that restoration failed; never lose good cloud copies.
    status='Local ready';outputs=priorReady;local_count=current.local_count;export_folder=current.export_folder;export_fingerprint=current.export_fingerprint||'';
    metadata=(current.media||[]).map(m=>({...m,asset_id:priorSet.has(m.asset_id)?m.asset_id:''}));
   }else{
    if(local_count!==current.local_count||export_folder!==current.export_folder||!export_fingerprint||(current.export_fingerprint&&export_fingerprint!==current.export_fingerprint))fail('Restored export does not match the original manifest.',409);
    if(priorReady.some(a=>!outputs.includes(a)))fail('Existing review copies must be retained.',409);
    const previous=current.media||[];
    if(previous.length!==metadata.length||previous.length!==local_count||metadata.some((m,i)=>m.file!==previous[i].file))fail('Restored review inventory differs from the original.',409);
    // Local review restoration changes availability, never editorial metadata.
    metadata=metadata.map((m,i)=>{
     const old=previous[i];
     if(old.asset_id&&priorSet.has(old.asset_id)&&m.asset_id!==old.asset_id)fail('Existing review identity changed.',409);
     if(old.archived_asset_id&&m.asset_id&&m.asset_id!==old.archived_asset_id)fail('Restored archive identity changed.',409);
     if(current.review_file&&old.file!==current.review_file&&m.asset_id!==(priorSet.has(old.asset_id)?old.asset_id:''))fail('Only the selected draft may change availability.',409);
     return {...old,asset_id:m.asset_id,rendition:m.asset_id?m.rendition:''};
    });
    if(current.review_file){
     for(const m of metadata)if(m.asset_id&&!priorSet.has(m.asset_id)){
      const expected=await digest(u.id+':'+id+':'+m.file);
      if(m.file!==current.review_file||m.asset_id!==expected||!await get(e,"SELECT 1 AS ok FROM render_uploads WHERE owner=? AND job=? AND asset=?",u.id,id,m.asset_id))fail('Restored draft identity changed.',409);
     }
    }
    if(status==='Ready'&&metadata.some(m=>!m.asset_id&&!m.archived_asset_id))fail('Some review copies are still unavailable.',409);
   }
  }
  const storageWait=local_count>0&&export_fingerprint&&current.export_mode==='Cloud and local'&&status==='Local ready'&&x.status!=='Failed'&&metadata.some(m=>!m.asset_id&&!m.archived_asset_id)&&Number.isSafeInteger(x.storage_wait_bytes)&&x.storage_wait_bytes>0&&x.storage_wait_bytes<=FILE_LIMIT?x.storage_wait_bytes:0;
  const waitAfter=storageWait||((current.review_file&&x.status!=='Failed'&&status==='Local ready'&&metadata.some(m=>!m.asset_id&&!m.archived_asset_id))?Math.max(0,Number(current.storage_wait_bytes)||0):0);
  const thumbs=current.review_retry===true?{...(current.draft_thumbnails||{})}:{};
  if(x.thumbnails!==undefined){
   if(!Array.isArray(x.thumbnails)||x.thumbnails.length>25)fail('Invalid draft thumbnails.');
   for(const item of x.thumbnails){
    if(!item||!Number.isInteger(item.index)||item.index<0||item.index>=metadata.length||!draftFile(metadata[item.index])||current.review_file&&metadata[item.index].file!==current.review_file)fail('Thumbnail does not match draft.');
    const jpeg=thumbnail(item.jpeg);if(!jpeg)fail('Invalid JPEG thumbnail.');thumbs[item.index]=jpeg;
   }
  }
  const timing=processingTiming(current.review_retry===true?current.processing_ms:x.processing_ms);
  const sourceTitle=current.youtube_url&&status!=='Failed'&&x.source_title?str(x.source_title,160):current.title;
  const r=await write(e,"UPDATE records SET payload=json_remove(json_set(payload,'$.title',?,'$.status',?,'$.outputs',json(?),'$.failure',?,'$.local_count',?,'$.export_folder',?,'$.export_fingerprint',?,'$.media',json(?),'$.agent_receipt',?,'$.agent_finish_hash',?,'$.stage',?,'$.progress',?,'$.processing_ms',json(?),'$.storage_wait_bytes',?,'$.draft_thumbnails',json(?)), '$.agent_claim','$.review_retry','$.restore_archived','$.review_file'),updated=? WHERE id=? AND owner=? AND kind='job' AND json_extract(payload,'$.status')='Rendering' AND json_extract(payload,'$.agent_claim')=?",sourceTitle,status,JSON.stringify(outputs),str(x.failure||'',1000),local_count,export_folder,export_fingerprint,JSON.stringify(metadata),hash,finishHash,status==='Ready'&&!outputs.length?'Published copies archived':status,status==='Failed'?0:100,JSON.stringify(timing),waitAfter,JSON.stringify(thumbs),clock(),id,u.id,hash);
  if(!changes(r))fail('Job was changed; output not assigned.',409);
  if(export_fingerprint&&local_count&&x.status!=='Failed')await write(e,`DELETE FROM assets WHERE owner=? AND state='uploading' AND id IN (SELECT asset FROM render_uploads WHERE job=? AND owner=?) AND EXISTS(SELECT 1 FROM records WHERE owner=? AND id=? AND json_extract(payload,'$.agent_receipt')=? AND json_extract(payload,'$.status') IN ('Ready','Local ready'))`,u.id,id,u.id,u.id,id,hash);
  await write(e,'DELETE FROM agent_claims WHERE job=? AND owner=? AND hash=?',id,u.id,hash);return json({ok:true})
 }
 if(parts[0]==='assets'&&parts[1]){
  if(req.method==='GET'&&parts[2]==='file')return uploadRoute(req,e,u,parts.slice(1));
  if(req.method==='PUT'&&parts[2]==='chunk'||req.method==='POST'&&parts[2]==='finish'){
   const reserved=await get(e,'SELECT job FROM render_uploads WHERE asset=? AND owner=?',parts[1],u.id);
   if(reserved){await activeClaim(e,u,reserved.job,req.headers.get('x-render-claim'));if(parts[2]==='finish'&&(await ownedAsset(e,u,parts[1])).state==='ready')return json({ok:true,replayed:true});}
   return uploadRoute(req,e,u,parts.slice(1))
  }
  if(req.method==='DELETE'&&!parts[2]){const a=await ownedAsset(e,u,parts[1]);if(a.state!=='uploading'||await get(e,'SELECT asset FROM render_uploads WHERE asset=?',a.id))fail('Not found.',404);return uploadRoute(req,e,u,parts.slice(1))}
 }
 if(parts[0]==='assets'&&!parts[1]&&req.method==='POST')return uploadRoute(req,e,u,[]);
 fail('Not found.',404)
}
async function api(req,e,u,path){
 const parts=path.split('/').filter(Boolean);
 if(parts[0]==='commerce'&&req.method==='POST'){
  if(parts[1]==='promo')return createPromo(req,e,u);
  if(parts[1]==='promo-batch')return promoBatch(req,e,u);
  if(parts[1]==='import-catalog')return importCatalog(req,e,u);
  if(parts[1]==='plan'&&parts[2])return dealPlan(req,e,u,parts[2]);
  if(parts[1]==='import-ledger')return importLedger(req,e,u);
 }
 if(parts[0]==='integrations'&&parts[1]==='google')return googleSetup(req,e,u);
 if(parts[0]==='workspace'&&req.method==='GET')return json(await workspace(await googleEnvironment(e),u));
 if(parts[0]==='production'&&req.method==='GET'){const p=await production(e,u);return json(new URL(req.url).searchParams.get('rev')===p.revision?{unchanged:true,revision:p.revision}:p)}
 if(parts[0]==='automation'){if(req.method==='GET')return json(await automation(e,u));if(req.method==='PUT')return saveAutomation(req,e,u)}
 if(parts[0]==='jobs'&&parts[1]&&req.method==='POST')return jobAction(req,e,u,parts[1],parts[2]);
 if(parts[0]==='media-metadata'&&req.method==='POST'){
  const x=await smallJSON(req,4000);if(!Array.isArray(x.ids)||x.ids.length>12||x.ids.some(id=>typeof id!=='string'||id.length>64))fail('Invalid media request.');
  const rows=await all(e,"SELECT value AS metadata FROM records r,json_each(r.payload,'$.media') WHERE r.owner=? AND r.kind='job' AND json_extract(value,'$.asset_id') IN (SELECT value FROM json_each(?))",u.id,JSON.stringify(x.ids));
  return json(rows.map(r=>JSON.parse(r.metadata)))
 }
 if(parts[0]==='me'&&req.method==='GET'){
  e=await googleEnvironment(e);
  const stats=await storageStatus(e,u);
  return json({...u,storage:stats,youtube:googleReady(e),oauth_key_ready:oauthKeyReady(e)})
 }
 if(parts[0]==='local-sources'&&req.method==='GET')return json(await all(e,'SELECT id,name,size,has_srt,seen FROM local_sources WHERE owner=? AND (seen>? OR EXISTS(SELECT 1 FROM renderer_state WHERE owner=local_sources.owner AND seen>?)) ORDER BY name',u.id,clock()-300000,clock()-ONLINE));
 if(parts[0]==='real-video'&&req.method==='POST')return realVideo(req,e,u);
 if(parts[0]==='url-clips'&&req.method==='POST')return queueURL(req,e,u);
 if(parts[0]==='review-catalog'&&req.method==='GET')return reviewCatalog(e,u);
 if(parts[0]==='drafts'&&parts[1]==='reset'&&parts.length===2&&req.method==='POST')return resetCloudDrafts(req,e,u);
 if(parts[0]==='drafts')return draftRoute(req,e,u,parts);
 if(parts[0]==='earn')return earnRoute(req,e,u,parts);
 if(parts[0]==='upload-tracker'){
  if(parts.length===1&&req.method==='GET')return json(await uploadTracking(e,u));
  if(parts[1]==='refresh'&&parts.length===2&&req.method==='POST')return refreshUploadTracking(req,e,u);
 }
 if(parts[0]==='batch'&&req.method==='POST')return batchClips(req,e,u);
 if(parts[0]==='records')return recordsRoute(req,e,u,parts[1],parts[2]);
 if(parts[0]==='assets'){
  if(parts[1]&&['PUT','POST'].includes(req.method)&&await get(e,'SELECT asset FROM render_uploads WHERE asset=? AND owner=?',parts[1],u.id))fail('This upload is managed by the renderer.',409);
  return uploadRoute(req,e,u,parts.slice(1))
 }
 if(parts[0]==='renderer-update'&&req.method==='GET')return response(windowsUpdater,200,'application/octet-stream',{'content-disposition':'attachment; filename="SLOP_Update_22.cmd"'});
 if(parts[0]==='renderer'){
  if(req.method==='GET')return json(await deviceState(e,u));
  if(req.method==='DELETE'){await e.DB.batch([statement(e,'DELETE FROM agent_keys WHERE owner=?',u.id),statement(e,'DELETE FROM local_sources WHERE owner=?',u.id),statement(e,'DELETE FROM renderer_state WHERE owner=?',u.id),statement(e,'UPDATE agent_claims SET created=0 WHERE owner=?',u.id)]);return json({ok:true})}
  if(req.method==='POST'){const k=token();await e.DB.batch([statement(e,'DELETE FROM agent_keys WHERE owner=?',u.id),statement(e,'DELETE FROM local_sources WHERE owner=?',u.id),statement(e,'DELETE FROM renderer_state WHERE owner=?',u.id),statement(e,'UPDATE agent_claims SET created=0 WHERE owner=?',u.id),statement(e,'INSERT INTO agent_keys VALUES(?,?,?)',await digest(k),u.id,clock())]);return json({key:k},201)}
 }
 if(parts[0]==='publications'&&req.method==='GET')return json((await all(e,"SELECT * FROM records WHERE owner=? AND kind='publication' ORDER BY updated DESC LIMIT 200",u.id)).map(record));
 if(parts[0]==='private-uploads'&&req.method==='GET')return json(await all(e,'SELECT channel,asset,state,video_id,updated FROM private_uploads WHERE owner=? ORDER BY updated DESC LIMIT 200',u.id));
 if(parts[0]==='links'){
  e=await googleEnvironment(e);
  if(req.method==='GET')return json(await all(e,'SELECT id,provider,channel,title,updated FROM oauth_links WHERE owner=?',u.id));
  if(req.method==='DELETE'&&parts[1]){const l=await get(e,'SELECT * FROM oauth_links WHERE id=? AND owner=?',parts[1],u.id);if(!l)fail('Not found.',404);if(googleReady(e)){const s=await unseal(e,l);const r=await fetch('https://oauth2.googleapis.com/revoke',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({token:s.refresh_token})});if(!r.ok&&r.status!==400)fail('Google revocation failed; retry or revoke in Google account settings.',502)}await e.DB.batch([statement(e,'DELETE FROM oauth_links WHERE id=? AND owner=?',parts[1],u.id),statement(e,"DELETE FROM records WHERE id=? AND owner=? AND kind='publication_tracking'",await trackingCacheKey(u),u.id)]);return json({ok:true})}
  if(req.method==='POST'&&parts[2]==='private-upload')return publishPrivate(req,e,u,parts[1]);
  if(req.method==='POST'&&parts[2]==='reviewed-publish')return publishReviewed(req,e,u,parts[1]);
 }
 if(parts[0]==='oauth'&&parts[1]==='google')return connectGoogle(req,await googleEnvironment(e),u,parts[2]);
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
   if(x.disabled)list.push(statement(e,'DELETE FROM sessions WHERE user_id=?',member.id),statement(e,'DELETE FROM agent_keys WHERE owner=?',member.id),statement(e,'DELETE FROM local_sources WHERE owner=?',member.id),statement(e,'DELETE FROM renderer_state WHERE owner=?',member.id),statement(e,'UPDATE agent_claims SET created=0 WHERE owner=?',member.id));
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
  if(path===P+'/app.js'&&req.method==='GET')return response(clientScript,200,'application/javascript; charset=utf-8');
  if(path===P+'/oauth/google/callback')return await connectGoogle(req,await googleEnvironment(e),user,'callback');
  if(path.startsWith(P+'/api/'))return await api(req,e,user,path.slice((P+'/api/').length));
  return response('Not found',404)
 }catch(err){const status=err.status||500;return json({error:status>=500&&!err.status?'Server error.':err.message},status)}
}};
