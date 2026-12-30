import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, rm, symlink, realpath} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {evaluationRoot} from '../../../scripts/magazine/evaluations.ts';

test('manual tools share a canonical evaluation directory and never follow a redirected owner', async t => {
 const data=await realpath(await mkdtemp(path.join(tmpdir(),'desk-test-')));
 t.after(()=>rm(data,{recursive:true,force:true}));
 const legacy=path.join(data,'ai-editorial','evaluations');
 await mkdir(legacy,{recursive:true});
 await assert.rejects(evaluationRoot(data));
 const expected=path.join(data,'research-desk','evaluations');
 assert.equal(await evaluationRoot(data,true),expected);
 assert.equal(await evaluationRoot(data),expected);
 await rm(expected,{recursive:true});
 await symlink(legacy,expected,'junction');
 await assert.rejects(evaluationRoot(data,true),/redirect/);
 await rm(path.dirname(expected),{recursive:true});
 await symlink(path.dirname(legacy),path.dirname(expected),'junction');
 await assert.rejects(evaluationRoot(data),/redirect/);
});
