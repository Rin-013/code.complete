import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validate} from '../src/suggestions';
import {endpoint} from '../src/providers';
const issue={line:0,original:'x = 1',replacement:'x = 2',explanation:'example'};
test('validates exact original and deduplicates',()=>assert.deepEqual(validate([issue,issue],['x = 1']),[issue]));
test('rejects stale and multiline edits',()=>assert.deepEqual(validate([issue,{...issue,original:'x = 3',replacement:'x\ny'}],['x = 3']),[]));
test('blocks remote by default and insecure remote',()=>{assert.throws(()=>endpoint('https://example.com',false,'openai'));assert.throws(()=>endpoint('http://example.com',true,'openai'));});
test('accepts local and explicit remote HTTPS',()=>{assert.equal(endpoint('http://127.0.0.1:11434',false,'ollama').pathname,'/api/chat');assert.equal(endpoint('https://example.com/v1',true,'openai').pathname,'/v1/chat/completions');});
