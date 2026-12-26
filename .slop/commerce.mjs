// Pure commerce calculations / safe creative templates. Amounts in integer USD cents.
export function commissionCents(offer){
 if(offer.commission_type==='Fixed')return offer.fixed_cents||0;
 return Math.round((offer.base_cents||0)*(offer.commission_bps||0)/10000)
}
export function scenario(offer){
 if(offer.estimate_mode!=='Scenario')return null;
 const perSale=commissionCents(offer),gross=Math.round(1000*(offer.ctr_bps||0)/10000*(offer.conversion_bps||0)/10000*perSale);
 return {perSale,gross,net:gross-(offer.cost_per_1k_cents||0)}
}
export function totals(ledger){
 let settledIncome=0,settledExpense=0,pendingIncome=0,pendingExpense=0,reversed=0;
 for(const x of ledger){
  const n=Number(x.amount_cents||0),expense=['Expense','Refund'].includes(x.direction);
  if(x.status==='Reversed'){reversed+=n;continue}
  if(x.status==='Settled'){if(expense)settledExpense+=n;else settledIncome+=n}
  if(x.status==='Pending'){if(expense)pendingExpense+=n;else pendingIncome+=n}
 }
 return {settledIncome,settledExpense,pendingIncome,pendingExpense,reversed,net:settledIncome-settledExpense}
}
export function promoCopy(product,offer,deal,angle='Feature overview'){
 const facts=String(product.facts||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 if(facts.length<2||facts.some(x=>x.length>160))throw new Error('Provide at least two verified facts, one per line (160 characters each).');
 if(new Set(facts).size<2)throw new Error('Provide two distinct verified facts.');
 if(!product.evidence||!product.rights)throw new Error('Document the source and commercial-use permission.');
 if(!['Feature overview','Quick explainer','Buying checklist'].includes(angle))throw new Error('Unsupported creative angle.');
 const unique=[...new Set(facts)].slice(0,3);
 const relation=offer?'Ad • I may earn a commission.':deal?(deal.relationship==='Gifted'?'Ad • Product provided by brand.':deal.relationship==='Other brand arrangement'?'Ad • Brand collaboration.':'Ad • Paid brand content.'):'';
 const heading=angle==='Buying checklist'?'What to check':angle==='Quick explainer'?'At a glance':'Product overview';
 const labels=angle==='Buying checklist'?['Check the details','Another detail','Also check']:angle==='Quick explainer'?['What it offers','Key detail','Another feature']:['Feature','Another feature','Product detail'];
 const clean=x=>String(x).replace(/[|\r\n]+/g,' ').trim();
 const slides=[[heading,clean(product.name+(product.brand?' · '+product.brand:''))],...unique.map((f,i)=>[labels[i],clean(f)]),['Learn more',offer?.destination==='Platform product tag'?'See the product details in the attached product tag.':'Check the listing for current details and availability.']].map(([a,b])=>a+' | '+b).join('\n');
 const link=offer?.destination==='Affiliate link'?offer.affiliate_url:'';
 const brief=[relation,product.name,unique.join('\n'),link].filter(Boolean).join('\n\n');
 return {slides,brief,disclosure:relation,affiliate_url:link}
}
// Strict RFC-style CSV reader; supports quoted commas, double quotes and multiline fields.
export function parseCSV(text){
 if(typeof text!=='string'||text.length>200000)throw new Error('CSV too large.');
 text=text.replace(/^\uFEFF/,'');const rows=[];let row=[],field='',quoted=false,closed=false;
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quoted){if(c==='"'){if(text[i+1]==='"'){field+='"';i++}else{quoted=false;closed=true}}else field+=c;continue}
  if(closed&&!['\r','\n',','].includes(c))throw new Error('Malformed CSV after a quoted field.');
  if(c==='"'){if(field)throw new Error('Unexpected quote in CSV.');quoted=true;closed=false}
  else if(c===','){row.push(field);field='';closed=false}
  else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(field);if(row.some(x=>x.trim()))rows.push(row);row=[];field='';closed=false}
  else field+=c;
 }
 if(quoted)throw new Error('Unclosed quoted CSV field.');row.push(field);if(row.some(x=>x.trim()))rows.push(row);
 if(rows.length<2||rows.length>101)throw new Error('CSV must contain a header and 1–100 rows.');
 const header=rows.shift().map(x=>x.trim());if(new Set(header).size!==header.length||header.some(x=>!x||!(/^[a-z_]+$/.test(x))))throw new Error('Invalid or duplicate CSV headers.');
 return {header,rows:rows.map((r,i)=>{if(r.length!==header.length)throw new Error('CSV row '+(i+2)+' has the wrong number of columns.');return Object.fromEntries(header.map((h,j)=>[h,r[j].trim()]))})}
}
