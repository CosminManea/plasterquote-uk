import assert from 'node:assert/strict'
import {access} from './supabase/functions/pro/access.mjs'
import {readFileSync} from 'node:fs'
const start='2027-03-26T11:25:00Z',end=Date.parse('2027-04-02T11:25:00Z')
assert.equal(access(start,end-1).remaining,1)
assert.equal(access(start,end-1).mode,'trial')
assert.equal(access(start,end).mode,'expired')
assert.equal(access(start,end+1).mode,'expired')
assert.equal(access(start,end+1,true).mode,'subscriber')
assert.equal(access(start,end+1,false,true).mode,'owner')
const [trial,owner]=readFileSync('supabase/functions/pro/studio.ts','utf8').trim().split('\n').map(line=>JSON.parse(line.slice(line.indexOf('=')+1)))
for(const html of [trial,owner])new Function(html.split('\n<script>\n')[1].split('\n</script>')[0])
assert(!trial.includes('id="download"')&&!trial.includes('createObjectURL'))
assert(owner.includes('id="download"')&&owner.includes('createObjectURL'))
console.log('Trial, expiry, plan access and export checks passed')
