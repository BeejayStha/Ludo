import test from 'node:test';
import assert from 'node:assert/strict';
import {reactionOk,emojis} from '../supabase/functions/_shared/reactions.js';
test('six allowed reactions, sender cooldown',()=>{
 for(const emoji of emojis){assert(reactionOk(emoji,0,null));assert(!reactionOk(emoji,1799,0));assert(reactionOk(emoji,1800,0));}
 assert(!reactionOk('invalid',3000,null));
});
