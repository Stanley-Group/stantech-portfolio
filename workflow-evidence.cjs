'use strict';

const assert = require('node:assert/strict');
const g = require('./governance.js');
let state = g.demoState();
const phases = [];
let tick = 0;
const query = { query: '設備借用' };

function verify(step, expectedStatus, expectedVersion) {
  const draft = state.records.find((record) => record.id === 2);
  const current = g.search(state.records, query);
  assert.equal(draft.status, expectedStatus);
  assert.deepEqual(current.map((record) => record.revision), [expectedVersion]);
  phases.push({ step, draftStatus: draft.status, activeRevision: expectedVersion });
}

function act(action, role, extra = {}) {
  const timestamp = new Date(Date.UTC(2026, 0, 12, 3, tick++)).toISOString();
  state = g.transition(state, { action, role, id: 2, ...extra }, timestamp).state;
}

verify('預載草案', 'draft', 1);
assert.throws(() => g.transition(state, { action: 'publish', role: 'editor', id: 2 }), /沒有這項操作權限/);
verify('整理人越權發布被拒絕', 'draft', 1);
act('submit', 'editor');
verify('送審新版', 'pending', 1);
act('return', 'reviewer', { reason: '請補充逾期延長時限。' });
verify('退回修訂', 'returned', 1);
const original = state.records.find((record) => record.id === 2);
act('update', 'editor', { input: { ...original, content: '設備最長可借用 10 天。延長申請須在到期前至少 1 天提出。' } });
act('submit', 'editor');
act('publish', 'reviewer');
verify('重新送審並發布新版', 'active', 2);
assert.equal(state.records.find((record) => record.id === 1).status, 'superseded');
assert.deepEqual(g.decode(JSON.stringify(state)), state);
const history = g.search(state.records, { ...query, status: 'all' })
  .map(({ revision, status, source, content }) => ({ revision, status, source, content }));
const mode = process.argv[2];
if ((mode && mode !== '--snapshot') || process.argv.length > 3) {
  console.error('Usage: node workflow-evidence.cjs [--snapshot]');
  process.exitCode = 2;
} else {
  const output = mode === '--snapshot' ? state : { scenario: '設備借用規則（合成）', phases, history, audit: state.audit };
  console.log(JSON.stringify(output, null, 2));
}
