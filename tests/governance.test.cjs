const assert = require('node:assert/strict');
const test = require('node:test');
const g = require('../governance.js');

const sample = { title: '請購附件規則', source: '合成採購手冊 §1', content: '每筆請購都須附報價單。', category: '營運' };
const apply = (state, action, role, id, extra = {}) => g.transition(state, { action, role, id, ...extra });

test('搜尋預設只找現行版，可依狀態、分類和關鍵字查找', () => {
  const state = g.demoState();
  assert.deepEqual(g.search(state.records, { query: '設備' }).map(r => r.id), [1]);
  assert.deepEqual(g.search(state.records, { query: '設備 10 天', status: 'all', category: '行政' }).map(r => r.id), [2]);
  assert.equal(g.search(state.records, { query: '設備', status: 'all', category: '研究' }).length, 0);
});

test('搜尋先篩選可見版本，再依標題、內容、來源排序', () => {
  const records = [
    { id: 1, title: '設備借用', source: '設備手冊', content: '申請表', status: 'active' },
    { id: 2, title: '表單', source: '設備借用', content: '操作方式', status: 'active' },
    { id: 3, title: '指引', source: '管理手冊', content: '設備借用', status: 'active' },
    { id: 4, title: '設備借用', source: '新手冊', content: '未核准', status: 'draft' },
  ];
  assert.deepEqual(g.search(records, { query: '設備借用' }).map(r => r.id), [1, 3, 2]);
  assert.deepEqual(g.search(records, { query: '設備借用', status: 'all' }).map(r => r.id), [4, 1, 3, 2]);
  assert.deepEqual(g.search(records).map(r => r.id), [3, 2, 1]);
});

test('新增規則經過送審、退回修改、再送審和首次發布', () => {
  const base = g.demoState();
  const draft = apply(base, 'create', 'editor', null, { input: sample });
  const id = draft.record.id;
  assert.equal(base.records.length, 4);
  const pending = apply(draft.state, 'submit', 'editor', id).state;
  assert.throws(() => apply(pending, 'publish', 'editor', id), /沒有這項操作權限/);
  assert.throws(() => apply(pending, 'return', 'reviewer', id, { reason: ' ' }), /退回原因/);
  const returned = apply(pending, 'return', 'reviewer', id, { reason: '補上報價單數量' }).state;
  assert.equal(returned.audit.at(-1).detail, '補上報價單數量');
  const edited = apply(returned, 'update', 'editor', id, { input: { ...sample, content: '每筆請購須附 2 份報價單。' } }).state;
  const reviewed = apply(edited, 'submit', 'editor', id).state;
  const published = apply(reviewed, 'publish', 'reviewer', id);
  assert.equal(published.record.status, 'active');
  assert.deepEqual(g.decode(JSON.stringify(published.state)), published.state);
});

test('發布新版將前一版標成已取代，且禁止同一條規則開兩個草案', () => {
  const base = g.demoState();
  assert.throws(() => apply(base, 'revise', 'editor', 1), /已有未結案/);
  const pending = apply(base, 'submit', 'editor', 2).state;
  const published = apply(pending, 'publish', 'reviewer', 2).state;
  assert.equal(published.records.find(r => r.id === 1).status, 'superseded');
  assert.deepEqual(g.search(published.records, { query: '設備' }).map(r => r.id), [2]);
  assert.deepEqual(g.search(published.records, { query: '設備', status: 'all' }).map(r => r.id), [2, 1]);
  const newDraft = apply(published, 'revise', 'editor', 2);
  assert.equal(newDraft.record.revision, 3);
  assert.equal(newDraft.record.replaces, 2);
  assert.throws(() => apply(newDraft.state, 'revise', 'editor', 2), /已有未結案/);
});

test('拒絕不完整資料、異常版本關係及重複的現行版本', () => {
  const base = g.demoState();
  assert.throws(() => apply(base, 'create', 'editor', null, { input: { ...sample, source: ' ' } }), /請填寫/);
  const broken = g.demoState();
  broken.records[1].replaces = 4;
  assert.throws(() => g.decode(JSON.stringify(broken)), /版本關係不完整/);
  broken.records[1].status = 'active';
  assert.throws(() => g.decode(JSON.stringify(broken)), /重複/);
});
