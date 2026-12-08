'use strict';

const $ = (id) => document.getElementById(id);
const g = StanTechGovernance;
const storageKey = 'stantech-governance-v1';
const roleNames = { editor: '資料整理人', reviewer: '審核人' };
const actionNames = { create: '新增', revise: '建立新版', update: '儲存', submit: '送審', return: '退回', publish: '發布' };
const feedback = $('feedback');
const form = $('record-form');
let state;
let selectedId = null;
let editorMode = null;
let storageMode = 'persistent';

function notify(message, error = false) {
  feedback.textContent = message;
  feedback.classList.toggle('error', error);
}

function readInitialState() {
  let stored;
  try {
    stored = localStorage.getItem(storageKey);
  } catch {
    storageMode = 'session';
    notify('無法使用瀏覽器儲存，本次工作只保留到關閉頁面。');
    return g.demoState();
  }

  if (stored === null) return g.demoState();
  try {
    return g.decode(stored);
  } catch {
    storageMode = 'recovery';
    notify('先前資料無法讀取，目前顯示示範資料。請重置後再開始編輯。', true);
    return g.demoState();
  }
}

function persist(next) {
  if (storageMode === 'recovery') throw Error('請先重置資料，再進行寫入操作。');
  if (storageMode === 'persistent') localStorage.setItem(storageKey, JSON.stringify(next));
  state = next;
}

function change(action, extra = {}) {
  try {
    if (storageMode === 'persistent') {
      const stored = localStorage.getItem(storageKey);
      state = stored === null ? g.demoState() : g.decode(stored);
    }
    const result = g.transition(state, { id: selectedId, role: $('role').value, action, ...extra });
    persist(result.state);
    selectedId = result.record.id;
    editorMode = null;
    $('return-form').hidden = true;
    if (action === 'create' || action === 'revise') {
      $('status-filter').value = 'all';
      $('category-filter').value = 'all';
      $('query').value = '';
    }
    const suffix = storageMode === 'session' ? ' 目前只在這次開啟的頁面保存。' : '';
    notify(`已${actionNames[action]}「${result.record.title}」v${result.record.revision}。${suffix}`);
  } catch (error) {
    notify(error.name === 'QuotaExceededError' ? '瀏覽器儲存空間不足，這次變更未寫入。' : error.message, true);
  }
  render();
}

function addOption(select, value, label = value) {
  select.add(new Option(label, value));
}

function button(label, handler) {
  const control = document.createElement('button');
  control.type = 'button';
  control.textContent = label;
  control.addEventListener('click', handler);
  return control;
}

function selectRecord(id) {
  selectedId = id;
  editorMode = null;
  $('return-form').hidden = true;
  render();
}

function listRecords() {
  const records = g.search(state.records, {
    query: $('query').value,
    status: $('status-filter').value,
    category: $('category-filter').value,
  });
  $('result-count').textContent = records.length ? `找到 ${records.length} 筆` : '沒有符合的紀錄。';
  $('results').replaceChildren();
  for (const record of records) {
    const item = document.createElement('li');
    const pick = button(record.title, () => selectRecord(record.id));
    pick.setAttribute('aria-pressed', String(record.id === selectedId));
    const note = document.createElement('small');
    note.textContent = `${record.category} · v${record.revision} · ${g.labels[record.status]}`;
    pick.append(note);
    item.append(pick);
    $('results').append(item);
  }
}

function edit(mode, record = {}) {
  editorMode = mode;
  $('return-form').hidden = true;
  for (const key of ['title', 'source', 'content']) form.elements[key].value = record[key] ?? '';
  form.elements.category.value = record.category ?? g.categories[0];
  render();
  form.elements.title.focus();
}

function showDetail() {
  const record = state.records.find((item) => item.id === selectedId);
  $('record-heading').textContent = editorMode === 'create' ? '新增規則' : editorMode ? '編輯草案' : '規則詳情';
  $('detail').hidden = Boolean(editorMode) || !record;
  $('empty-detail').hidden = Boolean(editorMode) || Boolean(record);
  form.hidden = !editorMode;
  if (editorMode || !record) return;

  $('record-title').textContent = record.title;
  $('state-label').textContent = `v${record.revision} · ${g.labels[record.status]}`;
  $('record-content').textContent = record.content;
  $('record-source').textContent = `來源：${record.source}`;

  const actions = $('record-actions');
  actions.replaceChildren();
  if ($('role').value === 'editor') {
    if (record.status === 'active') actions.append(button('建立新版', () => change('revise')));
    if (record.status === 'draft' || record.status === 'returned') {
      actions.append(button('編輯', () => edit('update', record)), button('送審', () => change('submit')));
    }
  } else if (record.status === 'pending') {
    actions.append(button('核准發布', () => change('publish')), button('退回', () => {
      $('return-form').reset();
      $('return-form').hidden = false;
      $('return-reason').focus();
    }));
  }

  const lineage = $('lineage');
  lineage.replaceChildren();
  const versions = state.records.filter((item) => item.lineage === record.lineage).sort((a, b) => b.revision - a.revision);
  for (const item of versions) {
    const row = document.createElement('li');
    const link = button(`v${item.revision} · ${g.labels[item.status]}`, () => selectRecord(item.id));
    if (item.id === selectedId) link.setAttribute('aria-current', 'true');
    row.append(link);
    lineage.append(row);
  }
}

function showAudit() {
  const log = $('audit-log');
  log.replaceChildren();
  $('empty-log').hidden = state.audit.length > 0;
  for (const entry of state.audit.slice().reverse()) {
    const row = document.createElement('li');
    const heading = document.createElement('strong');
    const detail = document.createElement('p');
    const date = new Date(entry.time);
    heading.textContent = `${roleNames[entry.role]} · ${actionNames[entry.action]} · ${entry.title}`;
    detail.textContent = date.toLocaleString('zh-TW') + (entry.detail ? ` · 退回原因：${entry.detail}` : '');
    row.append(heading, detail);
    log.append(row);
  }
}

function render() {
  $('new-record').disabled = $('role').value !== 'editor';
  listRecords();
  showDetail();
  showAudit();
}

g.categories.forEach((category) => {
  addOption($('category-filter'), category);
  addOption(form.elements.category, category);
});
$('new-record').addEventListener('click', () => edit('create'));
$('cancel-edit').addEventListener('click', () => { editorMode = null; render(); });
$('role').addEventListener('change', () => {
  editorMode = null;
  $('return-form').hidden = true;
  render();
});
$('query').addEventListener('input', listRecords);
for (const id of ['status-filter', 'category-filter']) $(id).addEventListener('change', listRecords);
form.addEventListener('submit', (event) => {
  event.preventDefault();
  change(editorMode === 'create' ? 'create' : 'update', { input: Object.fromEntries(new FormData(form)) });
});
$('return-form').addEventListener('submit', (event) => {
  event.preventDefault();
  change('return', { reason: $('return-reason').value });
});
$('reset').addEventListener('click', () => {
  if (!confirm('重置會移除本瀏覽器新增的規則和操作紀錄。是否繼續？')) return;
  try {
    if (storageMode !== 'session') {
      localStorage.removeItem(storageKey);
      storageMode = 'persistent';
    }
    state = g.demoState();
    editorMode = null;
    selectedId = null;
    $('role').value = 'editor';
    $('status-filter').value = 'active';
    $('category-filter').value = 'all';
    $('query').value = '';
    $('return-form').hidden = true;
    notify('已重置示範資料。');
    render();
  } catch {
    notify('瀏覽器未允許重置儲存資料。', true);
  }
});
$('export').addEventListener('click', () => {
  const json = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(json);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'stantech-records.json';
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
window.addEventListener('storage', (event) => {
  if (event.key !== storageKey) return;
  state = readInitialState();
  if (!state.records.some((record) => record.id === selectedId)) selectedId = null;
  if (storageMode !== 'recovery') notify('同一瀏覽器的其他分頁更新了資料。');
  render();
});

state = readInitialState();
selectedId = state.records.find((record) => record.status === 'active')?.id ?? null;
render();
$('interactive').hidden = false;
