'use strict';

const StanTechGovernance = (() => {
  const labels = { draft: '草案', pending: '待審', returned: '已退回', active: '現行', superseded: '已取代' };
  const categories = ['營運', '風控', '研究', '行政'];
  const maxLength = { title: 100, source: 160, content: 1800 };
  const editable = new Set(['draft', 'returned']);
  const open = new Set(['draft', 'pending', 'returned']);

  function demoState() {
    return {
      version: 1,
      nextId: 5,
      records: [
        { id: 1, lineage: 1, revision: 1, category: '行政', title: '設備借用規則', source: '設備借用手冊 §3.1（合成）',
          content: '設備最長可借用 7 天。歸還時由行政窗口確認設備及配件齊全。', status: 'active', replaces: null },
        { id: 2, lineage: 1, revision: 2, category: '行政', title: '設備借用規則', source: '設備管理修訂單 §2（合成）',
          content: '設備最長可借用 10 天。逾期前須向行政窗口提出延長申請。', status: 'draft', replaces: 1 },
        { id: 3, lineage: 3, revision: 1, category: '研究', title: '研究資料來源檢查',
          source: '研究作業手冊 §2（合成）', content: '資料須記錄來源、資料日期和適用範圍。', status: 'active', replaces: null },
        { id: 4, lineage: 4, revision: 1, category: '風控', title: '異常案件送審',
          source: '作業治理手冊 §5（合成）', content: '異常案件應列出經過、初步影響及下一位處理人。', status: 'active', replaces: null },
      ],
      audit: [],
    };
  }

  function fieldsFrom(input) {
    const fields = Object.fromEntries(Object.keys(maxLength).map((key) => [key, String(input[key] ?? '').trim()]));
    if (Object.keys(maxLength).some((key) => !fields[key] || fields[key].length > maxLength[key])) {
      throw Error('請填寫標題、來源與內容，並符合欄位長度。');
    }
    if (!categories.includes(input.category)) throw Error('請選擇有效的分類。');
    return { ...fields, category: input.category };
  }

  function search(records, { query = '', status = 'active', category = 'all' } = {}) {
    const phrase = query.toLocaleLowerCase().trim();
    const terms = [...new Set(phrase.split(/\s+/).filter(Boolean))];
    const matches = [];
    for (const record of records) {
      if (status !== 'all' && record.status !== status) continue;
      if (category !== 'all' && record.category !== category) continue;
      const [title, source, content] = [record.title, record.source, record.content]
        .map((field) => field.toLocaleLowerCase());
      if (!terms.every((term) => [title, source, content].some((field) => field.includes(term)))) continue;
      const termScore = terms.reduce((score, term) => score + (title.includes(term) ? 4
        : content.includes(term) ? 2 : 1), 0);
      const phraseScore = phrase && title.includes(phrase) ? 6 : 0;
      matches.push({ record, score: termScore + phraseScore });
    }
    return matches.sort((a, b) => b.score - a.score || b.record.id - a.record.id)
      .map(({ record }) => record);
  }

  function transition(previous, command, timestamp = new Date().toISOString()) {
    const { action, role, id, input, reason } = command;
    const reviewerActions = ['publish', 'return'];
    const expectedRole = reviewerActions.includes(action) ? 'reviewer' : 'editor';
    if (role !== expectedRole) throw Error('目前角色沒有這項操作權限。');

    const state = structuredClone(previous);
    const target = state.records.find((record) => record.id === id);
    let record = target;
    if (action !== 'create' && !target) throw Error('找不到這筆紀錄。');

    switch (action) {
      case 'create': {
        const newId = state.nextId++;
        record = { ...fieldsFrom(input), id: newId, lineage: newId, revision: 1, status: 'draft', replaces: null };
        state.records.push(record);
        break;
      }
      case 'revise': {
        if (target.status !== 'active') throw Error('只有現行紀錄可以建立新版。');
        if (state.records.some((item) => item.lineage === target.lineage && open.has(item.status))) {
          throw Error('這個規則已有未結案的版本。請先處理它。');
        }
        const newId = state.nextId++;
        record = { ...target, id: newId, revision: target.revision + 1, status: 'draft', replaces: target.id };
        state.records.push(record);
        break;
      }
      case 'update':
        if (!editable.has(target.status)) throw Error('只有草案或退回紀錄可以編輯。');
        Object.assign(target, fieldsFrom(input));
        break;
      case 'submit':
        if (!editable.has(target.status)) throw Error('只有草案或退回紀錄可以送審。');
        target.status = 'pending';
        break;
      case 'return':
        if (target.status !== 'pending') throw Error('只有待審紀錄可以退回。');
        if (!String(reason ?? '').trim()) throw Error('請填寫退回原因。');
        if (String(reason).length > 160) throw Error('退回原因最多 160 字。');
        target.status = 'returned';
        break;
      case 'publish': {
        if (target.status !== 'pending') throw Error('只有待審紀錄可以發布。');
        const current = state.records.find((item) => item.lineage === target.lineage && item.status === 'active');
        if ((current?.id ?? null) !== target.replaces) throw Error('現行版本已變更，請確認版本後重試。');
        if (current) current.status = 'superseded';
        target.status = 'active';
        break;
      }
      default:
        throw Error('無法辨識的操作。');
    }
    state.audit.push({ time: timestamp, role, action, id: record.id, title: record.title,
      detail: action === 'return' ? String(reason).trim() : '' });
    return { state, record };
  }

  function decode(text) {
    const state = JSON.parse(text);
    if (state?.version !== 1 || !Array.isArray(state.records) || !Array.isArray(state.audit) ||
      !Number.isSafeInteger(state.nextId) || state.nextId < 1) throw Error('無法辨識資料格式。');
    const ids = new Set();
    const active = new Set();
    const drafts = new Set();
    for (const record of state.records) {
      fieldsFrom(record);
      if (!Number.isSafeInteger(record.id) || record.id < 1 || record.id >= state.nextId ||
        ids.has(record.id) || !Object.hasOwn(labels, record.status) ||
        !Number.isSafeInteger(record.lineage) || !Number.isSafeInteger(record.revision) ||
        record.revision < 1) throw Error('版本資料不完整。');
      ids.add(record.id);
      const group = record.status === 'active' ? active : open.has(record.status) ? drafts : null;
      if (group?.has(record.lineage)) throw Error('同一條規則有重複的現行版或待處理版本。');
      group?.add(record.lineage);
    }
    for (const record of state.records) {
      const lineage = state.records.find((item) => item.id === record.lineage);
      const parent = state.records.find((item) => item.id === record.replaces);
      if (!lineage || lineage.revision !== 1 ||
        (record.revision === 1 && (record.lineage !== record.id || record.replaces !== null)) ||
        (record.revision > 1 && (!parent || parent.lineage !== record.lineage || parent.revision !== record.revision - 1))) {
        throw Error('版本關係不完整。');
      }
    }
    if (state.audit.some((entry) => !entry || !ids.has(entry.id) ||
      typeof entry.title !== 'string' || typeof entry.time !== 'string' ||
      !['reviewer', 'editor'].includes(entry.role) ||
      !['create', 'revise', 'update', 'submit', 'return', 'publish'].includes(entry.action) ||
      typeof entry.detail !== 'string')) throw Error('操作紀錄格式不完整。');
    return state;
  }

  return { labels, categories, demoState, search, transition, decode };
})();

if (typeof module === 'object') module.exports = StanTechGovernance;
