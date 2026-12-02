
    (() => {
      const storageKey = 'canine-skin-test-guide:issues:v1';
      const fields = {question:'问题',photo:'图片编号',answer:'答复或决定',owner:'负责人'};
      const tbody = document.querySelector('#issues');
      const status = document.querySelector('#save-status');
      const questionScroll = document.querySelector('.issue-wrap');
      const addButton = document.querySelector('#add-issue');
      const exportButton = document.querySelector('#export-issues');
      document.querySelector('.question-tools').hidden = false;

      function getIssues() {
        return [...tbody.rows].map(row => ({id:row.dataset.issue, preset:row.dataset.preset, ...Object.fromEntries([...row.querySelectorAll('textarea')].map(field => [field.dataset.field, field.value]))}));
      }

      function resize(field) {
        field.style.height = 'auto';
        field.style.height = `${Math.max(42, field.scrollHeight + 2)}px`;
      }

      function appendIssue(issue) {
        const row = tbody.insertRow();
        row.dataset.issue = issue.id;
        if (issue.preset) row.dataset.preset = issue.preset;
        const th = document.createElement('th');
        th.scope = 'row';
        th.textContent = issue.id;
        row.append(th);
        for (const [field, label] of Object.entries(fields)) {
          const input = document.createElement('textarea');
          input.rows = 1;
          input.dataset.field = field;
          input.setAttribute('aria-label', `${issue.id} ${label}`);
          input.placeholder = label;
          input.value = issue[field] || '';
          row.insertCell().append(input);
        }
        return row;
      }

      function nextNumber(issues) {
        return Math.max(0, ...issues.map(issue => Number(issue.id.slice(1)))) + 1;
      }

      function mergeNewQuestions(saved, defaults) {
        const merged = [...saved];
        let next = nextNumber([...saved, ...defaults]);
        for (const question of defaults.filter(row => row.preset)) {
          if (merged.some(row => row.preset === question.preset)) continue;
          const existing = merged.find(row => row.question === question.question);
          if (existing) {
            existing.preset = question.preset;
            continue;
          }
          const index = merged.findIndex(row => row.id === question.id);
          if (index === -1) merged.push(question);
          else if (Object.keys(fields).every(field => !merged[index][field]?.trim())) merged[index] = question;
          else merged.push({...question, id:`Q${String(next++).padStart(2, '0')}`});
        }
        return merged.sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)));
      }

      function save() {
        try {
          localStorage.setItem(storageKey, JSON.stringify(getIssues()));
          status.textContent = '已保存在本机';
        } catch {
          status.textContent = '浏览器无法保存，请下载问题表。';
        }
      }

      try {
        const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
        if (Array.isArray(saved)) {
          const issues = mergeNewQuestions(saved, getIssues());
          tbody.replaceChildren();
          issues.forEach(appendIssue);
          status.textContent = '已载入本机记录';
        } else {
          status.textContent = '填写后自动保存在本机';
        }
      } catch {
        status.textContent = '可下载问题表保存';
      }

      for (const input of tbody.querySelectorAll('textarea')) resize(input);
      // Reflow fields only when their table width changes, avoiding resize loops on edits.
      let liveWidth = questionScroll.offsetWidth;
      const scrollObserver = new ResizeObserver(() => {
        const width = questionScroll.offsetWidth;
        if (width === liveWidth) return;
        liveWidth = width;
        for (const input of tbody.querySelectorAll('textarea')) resize(input);
      });
      scrollObserver.observe(questionScroll);

      tbody.addEventListener('input', event => {
        if (!(event.target instanceof HTMLTextAreaElement)) return;
        resize(event.target);
        save();
      });
      addButton.addEventListener('click', () => {
        const next = nextNumber(getIssues());
        const row = appendIssue({id:`Q${String(next).padStart(2, '0')}`});
        save();
        row.querySelector('textarea').focus();
      });
      exportButton.addEventListener('click', () => {
        function csvField(value) {
          const text = /^[\s]*[=+@-]/.test(value) ? `'${value}` : value;
          return `"${text.replaceAll('"', '""')}"`;
        }
        const base = [['编号', ...Object.values(fields)], ...getIssues().map(row => [row.id, ...Object.keys(fields).map(field => row[field])])];
        const csv = '\uFEFF' + base.map(row => row.map(csvField).join(',')).join('\r\n');
        const url = URL.createObjectURL(new Blob([csv], {type:'text/csv;charset=utf-8'}));
        const anchor = Object.assign(document.createElement('a'), {href:url, download:'犬只皮肤评估_问题表.csv'});
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      });
    })();
