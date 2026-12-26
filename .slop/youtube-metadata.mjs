// YouTube metadata comes solely from the reviewed copy, not trend lists.
// Keep the visible description/disclosures intact; tags are optional search aids.
const utf8 = new TextEncoder();
const generic = new Set(['shorts','ytshorts','viral','fyp','trending','ad','advertisement','sponsored','paidpromotion','affiliate','reels','tiktok']);
const invalid = message => Object.assign(new Error(message), {status:400});

export function youtubeSnippet(title, description) {
  if(typeof title !== 'string' || !title.trim() || title.length > 100 || /[<>\r\n]/u.test(title))
    throw invalid('YouTube titles must be a single line of 1–100 characters without angle brackets.');
  if(typeof description !== 'string' || utf8.encode(description).length > 5000 || /[<>]/u.test(description))
    throw invalid('YouTube descriptions must be at most 5,000 UTF-8 bytes, without angle brackets.');
  const tags = [], seen = new Set();
  let used = 0;
  // Do not parse URLs/fragments or turn random description words into keyword spam.
  for(const match of description.matchAll(/(?:^|\s)#([\p{L}\p{N}\p{M}_]{2,63})(?=$|[\s.,!?;:])/gu)) {
    const tag = match[1].replace(/_+/g,' ').replace(/([\p{Ll}\p{N}])(\p{Lu})/gu,'$1 $2').replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu,'$1 $2').trim();
    const key = tag.toLowerCase().normalize('NFKC').replace(/\s/g,'');
    if(!tag || !/[\p{L}\p{N}]/u.test(tag) || generic.has(key.replace(/\s/g,'')) || seen.has(key)) continue;
    const cost = utf8.encode(tag).length + (tags.length ? 1 : 0) + (tag.includes(' ') ? 2 : 0);
    if(used + cost > 400) continue;
    tags.push(tag); seen.add(key); used += cost;
    if(tags.length === 6) break;
  }
  return {title,description,categoryId:'22',...(tags.length ? {tags} : {})};
}
