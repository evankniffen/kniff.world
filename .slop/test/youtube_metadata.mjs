import assert from 'node:assert/strict';
import test from 'node:test';
import {youtubeSnippet} from '../youtube-metadata.mjs';

test('structured tags derive only from reviewed visible hashtags; preserve disclosure',()=>{
 const desc='A chef explains the surprising mistake.\n#Ad #Shorts #Kitchen_Tips #kitchen_tips #KitchenTips #Cooking #FYP #viral https://example.com/#NotATag #Café #CoffeeMachine';
 const snippet=youtubeSnippet('The mistake in the kitchen',desc);
 assert.equal(snippet.description,desc);
 assert.deepEqual(snippet.tags,['Kitchen Tips','Cooking','Café','Coffee Machine']);
 assert.equal(snippet.categoryId,'22');
 assert.equal(snippet.title,'The mistake in the kitchen');
});
test('no guessed phrases, no generic-only tags, no keyword stuffing',()=>{
 assert.equal(youtubeSnippet('The mistake','Only #Shorts #ad #sponsored #trending and normal words.').tags,undefined);
 const tags=youtubeSnippet('Original clip',Array.from({length:40},(_,i)=>'#Topic'+i).join(' ')).tags;
 assert.equal(tags.length,6);
});
test('validation catches provider-rejected text before calling YouTube',()=>{
 for(const title of ['', 'x'.repeat(101), 'A < B','Two\nlines']) assert.throws(()=>youtubeSnippet(title,''),err=>err.status===400);
 for(const description of ['A > B','é'.repeat(2501)]) assert.throws(()=>youtubeSnippet('Valid',description),err=>err.status===400);
 assert.doesNotThrow(()=>youtubeSnippet('x'.repeat(100),'é'.repeat(2500)));
});
