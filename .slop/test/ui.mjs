// Browserless UI smoke: exercises the shipped browser program with controlled DOM/fetch stubs.
// This is not a visual/layout test or a replacement for a real browser.
import assert from 'node:assert/strict';
import {client} from '../ui.mjs';
import {checkedOn,programs,opportunities,productKit} from '../earn.mjs';
import {clientScript} from '../client-bundle.mjs';
import {runInThisContext} from 'node:vm';
const source='('+client.toString()+')();';
if(process.env.SLOP_UI_SOURCE!=='1')assert.equal(clientScript,source,'Generated browser script must match source.');
const handlers={},calls=[];
const el={innerHTML:''},mc={innerHTML:'',querySelectorAll:()=>[]},modal={open:false,addEventListener(){},showModal(){this.open=true},close(){this.open=false},setAttribute(){},removeAttribute(){}},notice={className:'',textContent:''};
const elements={app:el,modal,'modal-content':mc,notice};
const doc={hidden:false,activeElement:null,getElementById:id=>elements[id]||null,querySelector:()=>null,addEventListener:(name,cb)=>{handlers[name]=cb}};
const fixture={me:{name:'Test',role:'member',youtube:false,storage:{used:0,limit:40000000,fileLimit:16000000}},revision:'rev1',device:{connected:true,online:true,allow_auto:true},preset:{enabled:true,rights:'Owned',brief:'Context',clip_seconds:35,max_clips:3,caption_mode:'Auto speech',crop:'Fit with blur',caption_style:'Bold',selection:'Highlights',retain_audio:'Mute',export_mode:'Local only'},local:[{id:'a'.repeat(64),name:'<script>footage</script>',size:12345,has_srt:true}],job:[{id:'b'.repeat(64),title:'Rendering test',format:'clip',status:'Rendering',stage:'Encoding clip 1/2',progress:51,created:1,updated:2,output_count:0,media_count:0}],assets:[],links:[],privateUploads:[],channel:[],campaign:[],partner:[],post:[],ledger:[],invites:[],members:[]};
fixture.product=[{id:'p1',name:'Verified tray',brand:'Test',status:'Ready',price_cents:2000,facts:'One\nTwo'}];
fixture.affiliate=[{id:'o1',name:'Approved fixture',product_id:'p1',program:'Example network',status:'Approved',commission_type:'Percent',commission_bps:1000,affiliate_url:'https://example.com/ref'}];
fixture.ugc=[{id:'u1',name:'Brand deal',brand:'Test brand',status:'Booked',product_id:'p1',fee_cents:50000,deliverables_count:3,due:'2027-01-15'}];
fixture.deliverable=[];fixture.commerce={actual:{net:700,settledIncome:1000,settledExpense:300,pendingIncome:500},offers:[{id:'o1',commission:200,actual:{net:700,settledIncome:1000},clicks:30,orders:2,scenario:{net:200}}],deals:[{id:'u1',actual:{settledIncome:0},accepted:0}],campaigns:[]};
globalThis.document=doc;globalThis.window={scrollTo(){}};globalThis.location={href:'https://kniff.world/slop',assign(){}};
globalThis.history={replaceState(){}};
const savedTimeout=globalThis.setTimeout;globalThis.setTimeout=()=>0;
const catalog={items:[],remaining:10,submissions:[]},published=[];
const trackFixture={receipts:[
 {key:'reviewed:fixture1',title:'<script>Receipt',account:'Channel A',channel:'channel-a',status:'Uploaded',receipt_at:Date.now(),receipt_timestamp:'Submitted',requested_privacy:'public',receipt_privacy:'private',connected:true,video_id:'abcdefghijk',url:'https://www.youtube.com/watch?v=abcdefghijk',studio_url:'https://studio.youtube.com/video/abcdefghijk/edit',observation:null},
 {key:'reviewed:fixture2',title:'Uncertain attempt',account:'Channel B',channel:'channel-b',status:'Needs check',receipt_at:Date.now(),receipt_timestamp:'Submitted',connected:true,video_id:'',observation:null}
],next_refresh_at:0,truncated:false};
let trackerRefreshes=0,productionResponse=null,queueRequests=[],restoreRequests=[];
const quickId='quick-queued-job';
const draftRows=[],draftReads=[],draftEdits=[],draftRestores=[],leadFixtures=[],leadRequests=[];let failDraftLoad=false;
globalThis.fetch=async(url,opts={})=>{calls.push(url);if(url.endsWith('/workspace'))return Response.json(fixture);
 if(url.endsWith('/earn'))return Response.json({checked_on:checkedOn,programs,opportunities,kit:{name:productKit.name,tagline:productKit.tagline,price_suggestion:productKit.priceSuggestion},saved:[],leads:leadFixtures});
 if(url.includes('/drafts?')){
  const query=new URL(url,'https://kniff.world').searchParams,offset=Number(query.get('offset')),limit=Number(query.get('limit')),state=query.get('state'),q=query.get('q').toLowerCase();
  draftReads.push({offset,limit,state,q});if(failDraftLoad){failDraftLoad=false;return Response.json({error:'Temporary draft error'},{status:503})}
  const rows=draftRows.filter(d=>(state==='all'||d.availability===state)&&(!q||JSON.stringify(d).toLowerCase().includes(q)));
  const counts={all:draftRows.length};for(const k of ['cloud','local','archived','missing'])counts[k]=draftRows.filter(d=>d.availability===k).length;
  return Response.json({items:rows.slice(offset,offset+limit),total:rows.length,offset,limit,next_offset:offset+limit<rows.length?offset+limit:null,counts,storage:fixture.me.storage,device:fixture.device})
 }
 if(url.includes('/drafts/')&&opts.method==='PUT'){
  const item=draftRows.find(d=>d.id===url.split('/').at(-1)),body=JSON.parse(opts.body);assert.ok(item);draftEdits.push(body);item.draft={title:body.title,description:body.description,paid:body.paid};return Response.json({draft:item.draft})
 }
 if(url.endsWith('/restore-clip')){
  const body=JSON.parse(opts.body);draftRestores.push({job:url.split('/').at(-2),...body});const item=draftRows.find(d=>d.id===body.id);assert.ok(item);item.restoring=true;item.stage='Restoring review copy';return Response.json({ok:true})
 }
 if(url.endsWith('/earn/lead')){
  const body=JSON.parse(opts.body);leadRequests.push(body);const lead={...body,name:'JoinBrands',updated:Date.now()};leadFixtures.splice(0,leadFixtures.length,lead);return Response.json({lead,created:true})
 }
 if(url.endsWith('/review-catalog'))return Response.json(catalog);
 if(url.endsWith('/upload-tracker'))return Response.json(trackFixture);
 if(url.endsWith('/upload-tracker/refresh')){
  trackerRefreshes++;assert.deepEqual(JSON.parse(opts.body).ids,['reviewed:fixture1']);
  trackFixture.receipts[0].observation={sync_status:'verified',checked_at:Date.now(),observed_at:Date.now(),privacy:'public',upload_status:'processed',processing_status:'succeeded',view_count:'12345',like_count:'0',comment_count:null};
  return Response.json(trackFixture)
 }
 if(url.endsWith('/reviewed-publish')){
  const account=url.split('/').at(-2),body=JSON.parse(opts.body),channel=fixture.links.find(x=>x.id===account).channel;
  published.push({account,...body});
  if(body.title==='Rejected text')return Response.json({error:'Metadata rejected before upload.'},{status:400});
  if(account==='account-a'&&body.asset_id==='clip-b'){
   catalog.submissions.push({asset_id:body.asset_id,channel,status:'Needs check',video_id:''});catalog.remaining--;
   return Response.json({error:'Provider response uncertain.'},{status:502});
  }
  const publication={title:body.title,asset_id:body.asset_id,channel,status:'Uploaded',video_id:'testreceipt',privacy:'private',requested_privacy:body.privacy,account,upload_status:'uploaded'};
  catalog.submissions.push(publication);catalog.remaining--;return Response.json({publication,existing:false});
 }
 if(url.endsWith('/url-clips')){
  const body=JSON.parse(opts.body);queueRequests.push(body);
  if(body.url.includes('invalid'))return Response.json({error:'Use an individual YouTube video.'},{status:400});
  const item={id:quickId,title:'Quick source',format:'clip',youtube_url:body.url,status:'Queued',stage:'Waiting for renderer',progress:0,created:3,updated:3,output_count:0,media_count:0};
  fixture.job=[item,...fixture.job.filter(j=>j.id!==quickId)];return Response.json({item,created:true})
 }
 if(url.endsWith('/jobs/'+quickId+'/retry-review')){
  restoreRequests.push(JSON.parse(opts.body));return Response.json({ok:true})
 }
 if(url.includes('/production?rev='))return Response.json(productionResponse||{unchanged:true,revision:'rev1'});
 if(url.includes('/records/job/'))return Response.json({id:'b'.repeat(64),title:'Rendered',export_folder:'safe/path',media:[]});
 throw Error('Unexpected request: '+url)};
try{
 runInThisContext(process.env.SLOP_UI_SOURCE==='1'?source:clientScript);await new Promise(setImmediate);
 assert.match(el.innerHTML,/Renderer online/);assert.doesNotMatch(el.innerHTML,/data-form="quick-url"/);assert.match(el.innerHTML,/SLOP_Update_20.cmd/);assert.match(el.innerHTML,/Encoding clip 1\/2/);assert.match(el.innerHTML,/51%/);assert.match(el.innerHTML,/&lt;script&gt;footage/);assert.doesNotMatch(el.innerHTML,/<script>footage/);
 const click=async(action,id,kind)=>handlers.click({target:{closest:()=>({dataset:{action,id,kind},disabled:false})}});
 await click('url-clips');assert.match(mc.innerHTML,/Clip a YouTube link/);assert.match(mc.innerHTML,/name="url"/);assert.match(mc.innerHTML,/Generate clips/);assert.match(mc.innerHTML,/name="clip_profile"/);assert.match(mc.innerHTML,/name="clip_strategy"/);assert.match(mc.innerHTML,/Best moments/);assert.match(mc.innerHTML,/Adaptive scene/);assert.match(mc.innerHTML,/Snapchat Spotlight/);const length={value:35},hint={textContent:''},style={value:'Bold'};handlers.change({target:{name:'clip_profile',value:'TikTok',closest:()=>({querySelector:k=>({'[name=clip_seconds]':length,'[data-profile-help]':hint,'[name=caption_style]':style}[k])})}});assert.equal(length.value,25);assert.equal(style.value,'Native');assert.match(hint.textContent,/Creator Rewards/);modal.close();
 await click('recut','b'.repeat(64));assert.match(mc.innerHTML,/Re-cut source/);assert.match(mc.innerHTML,/Generate new edit/);modal.close();
 await click('automation');assert.match(mc.innerHTML,/Automatic inbox clipping/);assert.match(mc.innerHTML,/Owned/);assert.match(mc.innerHTML,/name="audio_authorized"/);modal.close();
 await click('batch','all-local');assert.match(mc.innerHTML,/Select first 12/);assert.match(mc.innerHTML,/name="source"[^>]+checked/);modal.close();
 await click('review-publish','b'.repeat(64));assert.match(mc.innerHTML,/Review &amp; publish|Review & publish/);assert.match(mc.innerHTML,/No cloud review videos yet/);modal.close();
 await click('job-outputs','b'.repeat(64));assert.match(mc.innerHTML,/safe\/path/);modal.close();
 handlers.visibilitychange();await new Promise(setImmediate);
 assert.ok(calls.includes('/slop/api/production?rev=rev1'));
 await click('go','commerce');assert.match(el.innerHTML,/Approved fixture/);assert.match(el.innerHTML,/Scenario net/);
 await click('real-video','affiliate:o1');assert.match(mc.innerHTML,/Create real video/);assert.match(mc.innerHTML,/Approved fixture/);assert.match(mc.innerHTML,/Actual footage only/);assert.doesNotMatch(mc.innerHTML,/Carousel/);modal.close();
 await click('commerce-tab','products');assert.match(el.innerHTML,/Verified tray/);
 await click('go','ugc');assert.match(el.innerHTML,/Brand deal/);assert.match(el.innerHTML,/Invoice draft/);
 await click('deal-plan','u1');assert.match(mc.innerHTML,/Create deliverables/);modal.close();
 await click('go','ledger');assert.match(el.innerHTML,/Net settled cash/);assert.match(el.innerHTML,/\$7.00/);
 await click('ledger-import');assert.match(mc.innerHTML,/USD cents/);modal.close();
 assert.equal(calls.filter(x=>x.endsWith('/workspace')).length,2);
 await click('go','earn');assert.match(el.innerHTML,/Campaign leads/);assert.match(el.innerHTML,/Join \/ sign in/);assert.match(el.innerHTML,/Prepare research records/);assert.match(el.innerHTML,/SEGA/);assert.doesNotMatch(el.innerHTML,/Queue original portfolio samples/);await click('earn-tab','ugc');assert.match(el.innerHTML,/JoinBrands/);await click('earn-tab','affiliate');assert.match(el.innerHTML,/TikTok Shop affiliate/);await click('earn-tab','clipping');
 await click('earn-quote','sega-demo');assert.match(mc.innerHTML,/Model one approved clip/);assert.match(mc.innerHTML,/US viewer views only/);modal.close();
 // Review center integration: ready output catalog is refreshed, raw source
 // excluded by default, no multiple video loads, approved metadata survives
 // switching clips, prior asset/account pairs are excluded, and an uncertain
 // second response stops the third until a new explicit confirmation.
 const asset=(id,name)=>({id,name,mime:'video/mp4',size:1000000,state:'ready'});
 catalog.items=[
  {asset:asset('clip-a','a.mp4'),metadata:{title:'Clip <A>',post_caption:'Actual caption #fixture',duration:23,score:82,rendition:'Cloud review copy'},generated:true,job_id:'job-a'},
  {asset:asset('clip-b','b.mp4'),metadata:{title:'Clip B',description:'Original description',caption:'Raw transcript should not overwrite description',hashtags:'#fixture'},generated:true,job_id:'job-a'},
  {asset:asset('clip-c','c.mp4'),metadata:{title:'Clip C',post_caption:'Third description',disclosure:'Sponsored content'},generated:true,job_id:'job-b'},
  {asset:asset('raw','raw source.mp4'),metadata:null,generated:false,job_id:''}
 ];
 catalog.remaining=3;
 catalog.submissions=[{asset_id:'clip-a',channel:'channel-a',status:'Uploaded',video_id:'priorreceipt'}];
 fixture.links=[
  {id:'account-a',channel:'channel-a',provider:'youtube',title:'Channel A'},
  {id:'account-b',channel:'channel-b',provider:'youtube',title:'Channel B'}
 ];
 fixture.me.youtube=true;
 await click('review-publish');
 assert.match(mc.innerHTML,/3 rendered clips/);
 assert.match(mc.innerHTML,/1 other uploaded video/);
 assert.doesNotMatch(mc.innerHTML,/raw source.mp4/);
 assert.equal((mc.innerHTML.match(/<video /g)||[]).length,1);
 assert.match(mc.innerHTML,/Clip &lt;A&gt;/);assert.match(mc.innerHTML,/Actual caption #fixture/);
 assert.match(mc.innerHTML,/Previous account attempts/);
 assert.match(mc.innerHTML,/Channel A/);assert.match(mc.innerHTML,/Include other uploaded videos/);
 assert.match(mc.innerHTML,/review-submit[^>]+disabled/);
 await click('review-toggle-media');assert.match(mc.innerHTML,/raw source.mp4/);
 await click('review-toggle-media');assert.doesNotMatch(mc.innerHTML,/raw source.mp4/);
 handlers.input({target:{name:'review_title',value:'Edited A'}});
 await click('review-approve-next');
 assert.match(mc.innerHTML,/Clip 2 of 3/);assert.match(mc.innerHTML,/Original description\s+#fixture/);assert.doesNotMatch(mc.innerHTML,/Raw transcript should not overwrite description/);
 handlers.input({target:{name:'review_description',value:'Edited caption B #authorized'}});
 await click('review-approve-next');assert.match(mc.innerHTML,/Clip 3 of 3/);assert.match(mc.innerHTML,/Sponsored content\s+Third description/);assert.match(mc.innerHTML,/name="review_paid" checked/);
 await click('review-open','clip-b');assert.match(mc.innerHTML,/Edited caption B #authorized/);
 await click('review-open','clip-a');assert.match(mc.innerHTML,/value="Edited A"/);
 handlers.change({target:{name:'review_account',value:'account-a',checked:true}});
 handlers.change({target:{name:'review_account',value:'account-b',checked:true}});
 handlers.change({target:{name:'review_privacy',value:'public'}});
 handlers.change({target:{name:'review_audience',value:'no'}});
 handlers.change({target:{name:'review_confirm',checked:true}});
 await click('review-open','clip-b');
 assert.match(mc.innerHTML,/2 approved · 3 new submissions · 1 prior attempt excluded · 3 remaining/);
 handlers.change({target:{id:'review-queue-filter',value:'Unreviewed'}});
 assert.match(mc.innerHTML,/Clip 1 of 1/);assert.match(mc.innerHTML,/Clip C/);
 handlers.change({target:{id:'review-queue-filter',value:'All'}});await click('review-open','clip-b');
 assert.doesNotMatch(mc.innerHTML,/review-submit[^>]+disabled/);
 const testSubmit=async()=>{
  const original=globalThis.FormData;globalThis.FormData=class{};
  const button={disabled:false},error={textContent:''},progress={textContent:''};
  const f={dataset:{form:'review-publish'},querySelector:s=>s==='button[type=submit]'?button:s==='#form-error'?error:progress,querySelectorAll:()=>[button]};
  try{await handlers.submit({target:f,preventDefault(){}})}finally{globalThis.FormData=original}
  return error.textContent
 };
 assert.equal(await testSubmit(),'');
 assert.equal(published.length,2);
 assert.equal(published[0].account,'account-b');assert.equal(published[0].asset_id,'clip-a');assert.equal(published[0].title,'Edited A');
 assert.equal(published[1].account,'account-a');assert.equal(published[1].description,'Edited caption B #authorized');
 assert.match(mc.innerHTML,/1 confirmed; batch stopped/);assert.match(mc.innerHTML,/Needs check/);
 assert.match(mc.innerHTML,/1 new submission · 3 prior attempts excluded · 1 remaining/);
 assert.match(mc.innerHTML,/review-submit[^>]+disabled/);
 handlers.change({target:{name:'review_confirm',checked:true}});
 assert.equal(await testSubmit(),'');
 assert.equal(published.length,3);assert.equal(published[2].account,'account-b');assert.equal(published[2].asset_id,'clip-b');
 assert.match(mc.innerHTML,/2 confirmed upload receipts/);assert.match(mc.innerHTML,/private \(requested public\)/);
 assert.match(mc.innerHTML,/0 new submissions · 4 prior attempts excluded · 0 remaining/);
 await click('review-publish','raw','asset');assert.match(mc.innerHTML,/raw source.mp4/);assert.match(mc.innerHTML,/Manual upload/);modal.close();
 await click('go','post');
 assert.match(el.innerHTML,/YouTube upload tracker/);assert.match(el.innerHTML,/Manual post records/);
 assert.match(el.innerHTML,/&lt;script&gt;Receipt/);assert.doesNotMatch(el.innerHTML,/<script>Receipt/);
 assert.match(el.innerHTML,/Needs check/);assert.match(el.innerHTML,/private \(receipt\)/);
 assert.equal(trackerRefreshes,0);
 await click('tracker-refresh');assert.equal(trackerRefreshes,1);
 assert.match(el.innerHTML,/12,345 \/ 0 \/ —/);assert.match(el.innerHTML,/succeeded/);
 assert.match(el.innerHTML,/youtube.com\/watch\?v=abcdefghijk/);
 handlers.change({target:{id:'tracker-filter',value:'Needs check'}});
 assert.match(el.innerHTML,/Uncertain attempt/);assert.doesNotMatch(el.innerHTML,/12,345/);
 assert.equal(trackerRefreshes,1);
 // Owner-only focused link → auto-updating job → review → receipts.
 // The next URL draft is not replaced during background polling or table
 // filters. Previously published, archived copies remain distinct from
 // pending/unposted copies; restoration requires an explicit user action.
 fixture.me.role='owner';fixture.device.renderer_version=20;await click('go','job');await click('refresh');
 assert.match(el.innerHTML,/data-form="quick-url"/);assert.match(el.innerHTML,/Generate clips/);
 assert.match(el.innerHTML,/no unauthorized music/);assert.doesNotMatch(el.innerHTML,/V20 update required/);
 const quickSubmit=async(url)=>{
  const original=globalThis.FormData;globalThis.FormData=class{get(key){return key==='url'?url:null}};
  const button={disabled:false},error={textContent:''};
  const f={dataset:{form:'quick-url'},querySelector:s=>s==='button[type=submit]'?button:error};
  try{await handlers.submit({target:f,preventDefault(){}})}finally{globalThis.FormData=original}
  return error.textContent
 };
 assert.match(await quickSubmit('https://youtube.com/invalid'),/Use an individual YouTube video/);
 handlers.change({target:{id:'job-filter',value:'Queued'}});
 assert.match(el.innerHTML,/Use an individual YouTube video/);
 assert.equal(await quickSubmit('https://www.youtube.com/watch?v=abcdefghijk'),'');
 assert.deepEqual(queueRequests.at(-1),{url:'https://www.youtube.com/watch?v=abcdefghijk',settings:{clip_profile:'YouTube Shorts',clip_strategy:'Comedy first',clip_seconds:120,max_clips:5,crop:'Adaptive scene',caption_style:'Native',retain_audio:'Retain authorized audio',export_mode:'Cloud and local'}});
 assert.match(el.innerHTML,/Quick source/);assert.match(el.innerHTML,/Creating clips|Waiting for renderer/);
 assert.match(el.innerHTML,/id="quick-url"[^>]+value=""/);
 const next='https://youtu.be/lmnopqrstuv';handlers.input({target:{id:'quick-url',value:next}});
 handlers.change({target:{id:'job-filter',value:'Rendering'}});assert.ok(el.innerHTML.includes(next));
 const ready={...fixture.job[0],status:'Ready',output_count:1,local_count:1,media_count:1};
 fixture.job=[ready,...fixture.job.slice(1)];fixture.revision='rev2';
 productionResponse={job:fixture.job,device:fixture.device,preset:fixture.preset,local:fixture.local,revision:'rev2'};
 elements['flow-status']={innerHTML:''};handlers.visibilitychange();await new Promise(setImmediate);
 assert.match(elements['flow-status'].innerHTML,/1 clip ready for review/);
 assert.match(elements['flow-status'].innerHTML,/data-action="review-publish" data-id="quick-queued-job"/);
 assert.ok(el.innerHTML.includes(next));assert.equal(published.length,3,'Generating and polling cannot publish');
 catalog.items.push({asset:asset('clip-new','quick.mp4'),metadata:{title:'New clip',post_caption:'New #caption',editorial_version:20,score:95,boundary_confidence:95,duration:72,beat_timeline:[{kind:'comic',at:16},{kind:'content',at:29},{kind:'comic',at:50}]},job_id:quickId,generated:true});
 catalog.remaining=2;await click('review-publish',quickId);
 assert.match(mc.innerHTML,/New clip/);assert.match(mc.innerHTML,/2 comic cues · 1 content cues/);assert.doesNotMatch(mc.innerHTML,/Clip &lt;A&gt;/);
 assert.match(mc.innerHTML,/review-submit[^>]+disabled/);
 handlers.input({target:{name:'review_title',value:'Bad <title>'}});await click('review-approve-next');
 assert.match(notice.textContent,/single-line YouTube title/);assert.equal(published.length,3);
 handlers.input({target:{name:'review_title',value:'Rejected text'}});
 handlers.input({target:{name:'review_description',value:'😀'.repeat(1800)}});
 await click('review-approve-next');assert.match(notice.textContent,/5,000 UTF-8 bytes/);
 handlers.input({target:{name:'review_description',value:'Correct caption #Comedy'}});
 await click('review-approve-next');handlers.change({target:{name:'review_account',value:'account-a',checked:true}});
 handlers.change({target:{name:'review_privacy',value:'public'}});handlers.change({target:{name:'review_audience',value:'no'}});
 handlers.change({target:{name:'review_confirm',checked:true}});
 assert.equal(await testSubmit(),'');assert.match(mc.innerHTML,/Correct and reapprove this clip/);
 assert.doesNotMatch(mc.innerHTML,/Needs check/);assert.match(mc.innerHTML,/value="Rejected text"/);
 handlers.input({target:{name:'review_title',value:'Corrected text'}});await click('review-approve-next');
 handlers.change({target:{name:'review_confirm',checked:true}});assert.equal(await testSubmit(),'');
 assert.match(mc.innerHTML,/confirmed upload receipt/);assert.equal(published.at(-1).title,'Corrected text');modal.close();
 fixture.job=[{...ready,output_count:0,archived_count:1,waiting_count:0,export_folder:'saved/master'},...fixture.job.slice(1)];
 fixture.me.storage={...fixture.me.storage,available:100,reclaimable:3000000,policy:'published-review-copies'};
 await click('refresh');assert.match(el.innerHTML,/Previously uploaded clips/);assert.match(el.innerHTML,/receipts remain/);
 handlers.change({target:{id:'job-filter',value:'Ready'}});assert.match(el.innerHTML,/data-action="restore-archived"/);
 const originalConfirm=globalThis.confirm;globalThis.confirm=()=>false;
 await click('restore-archived',quickId);assert.equal(restoreRequests.length,0);
 globalThis.confirm=()=>true;await click('restore-archived',quickId);globalThis.confirm=originalConfirm;
 assert.deepEqual(restoreRequests,[{restore_archived:true}]);
 // Durable library includes cloud, local, archived and legacy unavailable
 // drafts, persists copy without publishing, restores only the chosen clip.
 const cloudId='d'.repeat(64),localId='e'.repeat(64),archId='f'.repeat(64),legacyId='1'.repeat(64);
 const cloudAsset=asset('clip-new','quick.mp4');
 const base={job_id:quickId,job_title:'Quick source',index:0,can_edit:true,can_restore:true,created:3,updated:5};
 const saved={title:'Saved cloud title',description:'Saved description #authorized',paid:false};
 draftRows.push(
  {...base,id:cloudId,availability:'cloud',asset:cloudAsset,thumbnail_url:'/slop/api/drafts/'+cloudId+'/thumbnail?job_id='+quickId+'&index=0',metadata:{title:'Generated clip',duration:30},draft:saved},
  {...base,id:localId,index:1,availability:'local',metadata:{title:'Local <master>',duration:40},thumbnail_url:'https://external.example/track.jpg',asset:null},
  {...base,id:archId,index:2,availability:'archived',metadata:{title:'Archived clip'},asset:null,receipts:[{status:'Uploaded',video_id:'abcdefghijk',channel:'Channel A',privacy:'private'}]},
  {...base,id:legacyId,index:3,availability:'missing',metadata:{title:'Legacy clip'},asset:null,can_edit:false,can_restore:false}
 );
 const quickItem=catalog.items.find(d=>d.asset.id==='clip-new');Object.assign(quickItem,{draft_id:cloudId,draft_index:0,draft:saved});
 for(let i=0;i<21;i++)draftRows.push({...base,id:'filler'+i,index:i+4,availability:'local',metadata:{title:'Filler '+i},asset:null});
 await click('go','drafts');
 assert.match(el.innerHTML,/<h1>Drafts/);assert.match(el.innerHTML,/Saved cloud title/);assert.match(el.innerHTML,/Local &lt;master&gt;/);assert.match(el.innerHTML,/Archived clip/);assert.match(el.innerHTML,/Legacy clip/);
 assert.match(el.innerHTML,/loading="lazy"/);assert.doesNotMatch(el.innerHTML,/<video |external.example/);assert.match(el.innerHTML,/1–24 of 25/);
 await click('draft-next');assert.match(el.innerHTML,/25–25 of 25/);assert.match(el.innerHTML,/Filler 20/);
 await click('draft-prev');assert.match(el.innerHTML,/Saved cloud title/);
 handlers.change({target:{id:'draft-filter',value:'local'}});await new Promise(setImmediate);
 assert.equal(draftReads.at(-1).state,'local');assert.match(el.innerHTML,/Local &lt;master&gt;/);assert.doesNotMatch(el.innerHTML,/Saved cloud title/);
 globalThis.setTimeout=(fn,ms)=>{if(ms===180)fn();return 0};
 handlers.input({target:{id:'draft-search',value:'Local <master>'}});globalThis.setTimeout=()=>0;await new Promise(setImmediate);
 assert.equal(draftReads.at(-1).q,'local <master>');assert.doesNotMatch(el.innerHTML,/Filler 0/);
 await click('draft-open',localId);assert.match(mc.innerHTML,/Restore this clip/);assert.match(mc.innerHTML,/Save draft/);assert.doesNotMatch(mc.innerHTML,/<video /);
 const submitForm=async(form,id,values)=>{
  const original=globalThis.FormData;globalThis.FormData=class{get(k){return values[k]??null}};
  const b={disabled:false},error={textContent:''};
  try{await handlers.submit({preventDefault(){},target:{dataset:{form,id},querySelector:s=>s==='button[type=submit]'?b:error}})}finally{globalThis.FormData=original}
  return error.textContent
 };
 const beforePublish=published.length;
 assert.equal(await submitForm('draft-edit',localId,{title:'Local saved',description:'Description #test'}),'');
 assert.deepEqual(draftEdits.at(-1),{job_id:quickId,index:1,title:'Local saved',description:'Description #test',paid:false});assert.equal(published.length,beforePublish);
 await click('draft-clear');await click('draft-open',localId);assert.match(mc.innerHTML,/value="Local saved"/);await click('draft-restore',localId);
 assert.deepEqual(draftRestores,[{job:quickId,index:1,id:localId}]);assert.match(el.innerHTML,/Restoring/);assert.equal(published.length,beforePublish);
 await click('draft-open',archId);assert.match(mc.innerHTML,/youtube.com\/watch\?v=abcdefghijk/);modal.close();
 await click('draft-open',legacyId);assert.match(mc.innerHTML,/readonly/);assert.doesNotMatch(mc.innerHTML,/Save draft|Restore this clip/);modal.close();
 await click('draft-review',cloudId);assert.equal((mc.innerHTML.match(/<video /g)||[]).length,1);assert.match(mc.innerHTML,/Saved cloud title/);assert.match(mc.innerHTML,/Save draft/);
 handlers.input({target:{name:'review_title',value:'Saved again'}});await click('review-persist-copy');assert.equal(draftEdits.at(-1).title,'Saved again');assert.equal(published.length,beforePublish);modal.close();
 failDraftLoad=true;await click('draft-refresh');assert.match(el.innerHTML,/Temporary draft error/);await click('draft-refresh');assert.doesNotMatch(el.innerHTML,/Temporary draft error/);

 // Earn leads are actual application tracking, not invented enrollment.
 await click('go','earn');await click('earn-tab','ugc');assert.match(el.innerHTML,/Remvi/);assert.match(el.innerHTML,/\$75\.00/);assert.match(el.innerHTML,/approved post/i);
 await click('lead-save','joinbrands');assert.deepEqual(leadRequests.at(-1),{key:'joinbrands',stage:'Saved'});await click('lead-status','joinbrands');
 assert.match(mc.innerHTML,/actual evidence/i);
 assert.match(await submitForm('lead-status','joinbrands',{stage:'Approved',evidence:''}),/actual evidence/);assert.equal(leadRequests.length,1);
 assert.equal(await submitForm('lead-status','joinbrands',{stage:'Applied',evidence:'Actual fixture receipt'}),'');assert.equal(leadRequests.at(-1).stage,'Applied');
 await click('earn-tab','work');assert.match(el.innerHTML,/JoinBrands/);assert.match(el.innerHTML,/Applied/);
 await click('earn-quote','remvi-ugc');assert.match(mc.innerHTML,/approved post|approved submission/i);modal.close();

 // Campaign preapproval is independent of editor approval: unknown and
 // inactive terms cannot approve; Required needs a real draft reference.
 const paidItem={asset:asset('campaign-test','paid.mp4'),generated:true,job_id:'paid-job',metadata:{title:'Campaign clip',post_caption:'Real clip #ad'},campaigns:[{id:'c1',name:'Test campaign',status:'Active',preapproval:'Unknown'}]};
 catalog.items.push(paidItem);catalog.remaining=3;
 await click('review-publish','paid-job');assert.match(mc.innerHTML,/Campaign publishing rules/);assert.match(mc.innerHTML,/before publication/);await click('review-approve-next');assert.match(notice.textContent,/Verify current campaign terms/);modal.close();
 paidItem.campaigns[0].preapproval='Required';await click('review-publish','paid-job');assert.match(mc.innerHTML,/name="review_campaign_ref"/);await click('review-approve-next');assert.match(notice.textContent,/actual campaign draft approval reference/);
 handlers.input({target:{name:'review_campaign_ref',value:'Actual draft approval receipt test'}});await click('review-approve-next');
 handlers.change({target:{name:'review_account',value:'account-a',checked:true}});handlers.change({target:{name:'review_privacy',value:'private'}});handlers.change({target:{name:'review_audience',value:'no'}});handlers.change({target:{name:'review_confirm',checked:true}});
 assert.equal(await testSubmit(),'');assert.equal(published.at(-1).campaign_preapproval_ref,'Actual draft approval receipt test');assert.equal(published.at(-1).asset_id,'campaign-test');modal.close();
 console.log('UI SMOKE PASS: production, automation, commerce, review navigation, draft editing, exact destination plan, quota, uncertain batch hold, explicit resume, provider receipts, focused owner link creation, ready transition and archive restoration.');
}finally{globalThis.setTimeout=savedTimeout}
