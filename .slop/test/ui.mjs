// Browserless UI smoke: exercises the shipped browser program with controlled DOM/fetch stubs.
// This is not a visual/layout test or a replacement for a real browser.
import assert from 'node:assert/strict';
import {client} from '../ui.mjs';
import {clientScript} from '../client-bundle.mjs';
import {runInThisContext} from 'node:vm';
assert.equal(clientScript,'('+client.toString()+')();','Generated browser script must match source.');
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
globalThis.fetch=async url=>{calls.push(url);if(url.endsWith('/workspace'))return Response.json(fixture);
 if(url.includes('/production?rev='))return Response.json({unchanged:true,revision:'rev1'});
 if(url.includes('/records/job/'))return Response.json({id:'b'.repeat(64),title:'Rendered',export_folder:'safe/path',media:[]});
 throw Error('Unexpected request: '+url)};
try{
 runInThisContext(clientScript);await new Promise(setImmediate);
 assert.match(el.innerHTML,/Renderer online/);assert.match(el.innerHTML,/Encoding clip 1\/2/);assert.match(el.innerHTML,/51%/);assert.match(el.innerHTML,/&lt;script&gt;footage/);assert.doesNotMatch(el.innerHTML,/<script>footage/);
 const click=async(action,id,kind)=>handlers.click({target:{closest:()=>({dataset:{action,id,kind},disabled:false})}});
 await click('url-clips');assert.match(mc.innerHTML,/Clip a YouTube link/);assert.match(mc.innerHTML,/name="url"/);assert.match(mc.innerHTML,/Generate clips/);modal.close();
 await click('automation');assert.match(mc.innerHTML,/Automatic inbox clipping/);assert.match(mc.innerHTML,/Owned/);assert.match(mc.innerHTML,/name="audio_authorized"/);modal.close();
 await click('batch','all-local');assert.match(mc.innerHTML,/Select first 12/);assert.match(mc.innerHTML,/name="source"[^>]+checked/);modal.close();
 await click('review-publish','b'.repeat(64));assert.match(mc.innerHTML,/Review &amp; publish|Review & publish/);assert.match(mc.innerHTML,/No cloud review videos yet/);modal.close();
 await click('job-outputs','b'.repeat(64));assert.match(mc.innerHTML,/safe\/path/);modal.close();
 handlers.visibilitychange();await new Promise(setImmediate);
 assert.ok(calls.includes('/slop/api/production?rev=rev1'));
 await click('go','commerce');assert.match(el.innerHTML,/Approved fixture/);assert.match(el.innerHTML,/Scenario net/);
 await click('promo-batch');assert.match(mc.innerHTML,/Verified tray/);assert.match(mc.innerHTML,/verified the facts/);modal.close();
 await click('commerce-tab','products');assert.match(el.innerHTML,/Verified tray/);
 await click('go','ugc');assert.match(el.innerHTML,/Brand deal/);assert.match(el.innerHTML,/Invoice draft/);
 await click('deal-plan','u1');assert.match(mc.innerHTML,/Create deliverables/);modal.close();
 await click('go','ledger');assert.match(el.innerHTML,/Net settled cash/);assert.match(el.innerHTML,/\$7.00/);
 await click('ledger-import');assert.match(mc.innerHTML,/USD cents/);modal.close();
 assert.equal(calls.filter(x=>x.endsWith('/workspace')).length,1);
 console.log('UI SMOKE PASS: initial production, progress, escaped names, automation, batch selection, output dialog and revision polling.');
}finally{globalThis.setTimeout=savedTimeout}
