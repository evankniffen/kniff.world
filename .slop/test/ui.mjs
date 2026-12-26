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
let trackerRefreshes=0;
globalThis.fetch=async(url,opts={})=>{calls.push(url);if(url.endsWith('/workspace'))return Response.json(fixture);
 if(url.endsWith('/earn'))return Response.json({checked_on:checkedOn,programs,opportunities,kit:{name:productKit.name,tagline:productKit.tagline,price_suggestion:productKit.priceSuggestion},saved:[]});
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
  if(account==='account-a'&&body.asset_id==='clip-b'){
   catalog.submissions.push({asset_id:body.asset_id,channel,status:'Needs check',video_id:''});catalog.remaining--;
   return Response.json({error:'Provider response uncertain.'},{status:502});
  }
  const publication={title:body.title,asset_id:body.asset_id,channel,status:'Uploaded',video_id:'testreceipt',privacy:'private',requested_privacy:body.privacy,account,upload_status:'uploaded'};
  catalog.submissions.push(publication);catalog.remaining--;return Response.json({publication,existing:false});
 }
 if(url.includes('/production?rev='))return Response.json({unchanged:true,revision:'rev1'});
 if(url.includes('/records/job/'))return Response.json({id:'b'.repeat(64),title:'Rendered',export_folder:'safe/path',media:[]});
 throw Error('Unexpected request: '+url)};
try{
 runInThisContext(process.env.SLOP_UI_SOURCE==='1'?source:clientScript);await new Promise(setImmediate);
 assert.match(el.innerHTML,/Renderer online/);assert.match(el.innerHTML,/Encoding clip 1\/2/);assert.match(el.innerHTML,/51%/);assert.match(el.innerHTML,/&lt;script&gt;footage/);assert.doesNotMatch(el.innerHTML,/<script>footage/);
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
  {asset:asset('clip-b','b.mp4'),metadata:{title:'Clip B',caption:'Original description',hashtags:'#fixture'},generated:true,job_id:'job-a'},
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
 assert.match(mc.innerHTML,/Clip 2 of 3/);assert.match(mc.innerHTML,/Original description\s+#fixture/);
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
 console.log('UI SMOKE PASS: production, automation, commerce, review navigation, draft editing, exact destination plan, quota, uncertain batch hold, explicit resume and provider receipts.');
}finally{globalThis.setTimeout=savedTimeout}
