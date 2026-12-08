'use strict';

const $ = (id) => document.getElementById(id);
const roles = { editor: '資料整理人', reviewer: '審核人' };
const versions = [
  { id: 'v1', days: 7, source: '設備借用手冊 §3.1（合成）' },
  { id: 'v2', days: 10, source: '設備管理修訂單 §2（合成）' },
];
const labels = { draft: '草案', pending: '審核中', active: '現行', superseded: '已取代' };
let phase = 'draft';
let filter = 'active';

function statuses(state) {
  if (state === 'published') return ['superseded', 'active'];
  return ['active', state];
}

function decide(state, role, action) {
  if (action === 'submit') {
    if (role !== 'editor') return { reason: '請由資料整理人送審。' };
    if (state !== 'draft') return { reason: '這個版本已送審或發布。' };
    return { next: 'pending', reason: '草案已送審。現行版仍是 v1。' };
  }

  if (action !== 'publish' || role !== 'reviewer') return { reason: '只有審核人可以核准發布。' };
  if (state !== 'pending') return { reason: '只有正在審核的草案可以發布。' };
  return { next: 'published', reason: 'v2 已發布為現行版本，v1 標為已取代。' };
}

function render() {
  $('state-label').textContent = { draft: '等待送審', pending: '審核中', published: '已發布' }[phase];
  $('results').replaceChildren();
  statuses(phase).forEach((status, index) => {
    if (filter === 'active' && status !== 'active') return;
    const version = versions[index];
    const card = document.createElement('article');
    const title = document.createElement('h4');
    const content = document.createElement('p');
    const source = document.createElement('small');
    title.textContent = `${version.id} · ${labels[status]}`;
    content.textContent = `設備最長可借用 ${version.days} 天。`;
    source.textContent = `來源：${version.source}`;
    card.append(title, content, source);
    $('results').append(card);
  });
}

function record(action) {
  const role = $('role').value;
  const result = decide(phase, role, action);
  if (result.next) phase = result.next;
  const row = document.createElement('li');
  const heading = document.createElement('strong');
  const note = document.createElement('p');
  const actionText = action === 'submit' ? '送審' : '核准發布';
  heading.textContent = `${roles[role]} · ${actionText} · ${result.next ? '已執行' : '已攔截'}`;
  note.textContent = result.reason;
  row.className = result.next ? 'record-ok' : 'record-stop';
  row.append(heading, note);
  $('audit-log').append(row);
  $('empty-log').hidden = true;
  $('feedback').textContent = result.reason;
  render();
}

const filterButtons = document.querySelectorAll('[data-filter]');
function selectFilter(next) {
  filter = next;
  filterButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.filter === filter)));
  render();
}

filterButtons.forEach((button) => button.addEventListener('click', () => selectFilter(button.dataset.filter)));
document.querySelectorAll('[data-action]').forEach((button) => button.addEventListener('click', () => record(button.dataset.action)));
$('reset').addEventListener('click', () => {
  phase = 'draft';
  $('role').value = 'editor';
  $('audit-log').replaceChildren();
  $('empty-log').hidden = false;
  $('feedback').textContent = '已重置案例。';
  selectFilter('active');
});

render();
$('interactive').hidden = false;
