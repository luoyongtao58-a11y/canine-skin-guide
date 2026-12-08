(function (root) {
  'use strict';
  const taxonomy = {
    '抓挠': ['头颈', '肩胸', '躯干'],
    '舔': ['前肢', '后肢', '躯干', '会阴臀尾'],
    '啃': ['前肢', '后肢', '躯干', '会阴臀尾', '头脸颈'],
    '蹭': ['头脸颈', '背侧', '躯干侧腹', '臀尾会阴'],
    '甩头/抖身': ['甩头', '抖身'],
    '进食': ['不细分'], '饮水': ['不细分'], '嗅闻': ['不细分'],
    '疑似如厕': ['排尿', '排便'], '活动': ['不细分', '行走', '奔跑', '跳跃', '游泳', '上下楼'],
    '吠叫': ['不细分'], '静止/休息': ['不细分', '睡眠'],
    '坐':['不细分'], '卧':['不细分','侧卧','趴卧','仰卧'], '站立':['不细分'], '姿态转换':['不细分']
  };
  function time(s) {
    const m = String(s).trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{2}(?:\.\d+)?)$/);
    if (!m) return null;
    const h = Number(m[1] || 0), min = Number(m[2]), sec = Number(m[3]);
    if (min >= 60 || sec >= 60) return null;
    return h * 3600 + min * 60 + sec;
  }
  function times(s) {
    return (String(s).match(/\b(?:\d{1,3}:)?\d{2}:\d{2}(?:\.\d+)?\b/g) || []).map(time).filter(x => x !== null);
  }
  function key(x) { return JSON.stringify([x.kind, x.track || '', x.start, x.end, x.label || '']); }
  function merge(intervals, a, b, start, end) {
    a = Math.max(a, start); b = Math.min(b, end);
    if (!(b > a)) return intervals;
    const list = [...intervals, [a, b]].sort((x, y) => x[0] - y[0]);
    const out = [];
    for (const part of list) {
      const prev = out[out.length - 1];
      if (prev && part[0] <= prev[1] + 0.03) prev[1] = Math.max(prev[1], part[1]);
      else out.push([...part]);
    }
    return out;
  }
  function coverage(intervals, start, end) {
    if (!(end > start)) return 0;
    return Math.min(1, intervals.reduce((sum, [a, b]) => sum + Math.max(0, Math.min(b, end) - Math.max(a, start)), 0) / (end - start));
  }
  function canApprove(state) {
    const checks = {action:state.actionChecked, region:state.regionChecked, boundary:state.boundaryChecked};
    const required = state.requiredChecks || ['action','region','boundary'];
    return Array.isArray(required) && required.includes('action') && required.every(name => Object.hasOwn(checks,name) && checks[name]) &&
      state.coverage >= (state.minimumCoverage ?? 0.95) &&
      !!state.primary && !!state.secondary && !['待判定', '无法判断'].includes(state.secondary);
  }
  function canNext(record) { return record?.status === 'passed'; }
  function bulkActivityCandidate(item, record) {
    if (!item || item.kind !== '疑似' || String(item.pageStatus || '').replace(/\s/g,'') !== '待确认') return false;
    if (/人工|手工|已确认|已纠正|已通过|已排除/.test(item.source || '')) return false;
    const assigned = String(item.assignedLabel || '').trim();
    if (assigned && !['未提供标签','未标注','未给予标签','待标注','无标签','—','-'].includes(assigned)) return false;
    if (record && (record.status !== 'draft' || record.disposition === 'exclude' ||
        (record.primary && record.primary !== '活动') || (record.secondary && record.secondary !== '不细分'))) return false;
    return true;
  }
  function normLabel(text) { return String(text || '').normalize('NFKC').replace(/[舐]/g, '舔').replace(/(?:\(少见\)|\(后躯附近\))/g, '').replace(/[\s_\-‐‑–—·・【】（）()/:：]/g, ''); }
  const descendants = {
    '抓挠': {'头颈':['耳/耳后','耳','眼周/颊','眼周','脸/下颌','脸','颈侧/颈下','颈侧'], '肩胸':['鬐甲/肩','鬐甲','肩','前胸/胸侧','前胸','上臂/腋','上臂'], '躯干':['腹前/腹侧','腹前','腹侧','侧腹/肋','侧腹','腰']},
    '舔': {'前肢':['前爪','前臂','上臂/肩/腋','上臂'], '后肢':['后爪','小腿','大腿','腹股沟'], '躯干':['胸','腹','侧腹/肋','侧腹'], '会阴臀尾':['肛周','生殖器','臀','尾/尾根','尾']},
    '啃': {'前肢':['前爪','前臂','上臂/肩/腋','上臂'], '后肢':['后爪','小腿','大腿','腹股沟'], '躯干':['侧腹','腹','腰'], '会阴臀尾':['尾根','臀','肛周','生殖器'], '头脸颈':['耳缘']},
    '蹭': {'头脸颈':['脸/口鼻','脸','耳/耳后','耳','眼周','颈/喉','颈'], '背侧':['鬐甲/肩背','鬐甲','背','腰'], '躯干侧腹':['胸/前胸','胸','腹','侧腹/肋','侧腹'], '臀尾会阴':['臀','肛周/肛门','肛周','尾']}
  };
  function labelMatches(primary, secondary, label) {
    const expected = normLabel(primary) + (secondary === '不细分' ? '' : normLabel(secondary));
    const actual = normLabel(label);
    if (primary === '甩头/抖身' && ['甩头','抖身'].includes(secondary) && actual === normLabel(secondary)) return true;
    if (primary === '疑似如厕' && ['排尿','排便'].includes(secondary) && actual === normLabel(secondary)) return true;
    if (primary === '活动' && secondary !== '不细分' && taxonomy['活动'].includes(secondary) && actual === normLabel(secondary)) return true;
    if (primary === '卧' && ['侧卧','趴卧','仰卧'].includes(secondary) && actual === normLabel(secondary)) return true;
    if (primary === '静止/休息' && secondary === '不细分' && actual === normLabel('休息')) return true;
    if (primary === '挖掘/掩埋' && secondary === '刨挖' && actual === normLabel(secondary)) return true;
    if (!!expected && actual.startsWith(expected)) return true;
    const action = normLabel(primary);
    if (!actual.startsWith(action)) return false;
    const part = actual.slice(action.length).replace(/[左右]/g, '');
    return (descendants[primary]?.[secondary] || []).some(x => part.startsWith(normLabel(x)));
  }
  function outcome(item) {
    if (!item) return {ready:false, status:'原行未找到，不能据此推断已通过', label:''};
    const status = String(item.pageStatus || '').trim(), source = String(item.source || '').trim();
    const combined = status + ' ' + source;
    if (/待确认|待定|待处理|未通过|未确认/.test(combined)) return {ready:false, status:status || source, label:''};
    if (/已排除|^排除$/.test(status)) return {ready:false, excluded:true, status, label:''};
    if (/^已改成/.test(status)) return {ready:true, status, label:status.replace(/^已改成\s*[:：]?\s*/, '').replace(/^[【（(「『《“]|[】）)」』》”]$/g, '').trim()};
    if (/已(?:确认|纠正|通过|接受)|审核通过/.test(combined)) return {ready:true, status:status || source, label:item.label || ''};
    return {ready:false, status:status || source || '未识别到明确的处理结果', label:''};
  }
  const api = { taxonomy, time, times, key, merge, coverage, canApprove, canNext, bulkActivityCandidate, normLabel, labelMatches, outcome };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DogReviewCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
