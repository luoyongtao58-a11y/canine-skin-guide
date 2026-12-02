function createPhotoPointStore() {
  const cache = new Map();
  const prefix = 'canine-skin-photo-points:v1:';
  return {
    get(key, original) {
      if (!cache.has(key)) {
        let points = null;
        try {
          const stored = localStorage.getItem(prefix + key);
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed) && parsed.every(point => point && validPhotoBounds(point.bounds)
            && typeof point.name === 'string' && typeof point.hint === 'string'
            && (!point.outline || Array.isArray(point.outline) && point.outline.every(pair => Array.isArray(pair) && pair.length === 2 && pair.every(Number.isFinite))))) {
            points = parsed;
          }
          const legacyBox = JSON.parse(localStorage.getItem('canine-skin-photo-box:v1:' + key));
          if (validPhotoBounds(legacyBox)) {
            if (stored === null && !original.length) {
              points = [{name:'原观察框', hint:'', shape:'rectangle', bounds:legacyBox}];
            } else if (points?.some(point => point.outline || point.shape === 'ellipse')) {
              points = points.filter(point => !(point.shape === 'rectangle' && point.name === '原观察框'
                && !point.hint && point.bounds.every((value, i) => value === legacyBox[i])));
            }
          }
        } catch {
          // The built-in points remain available when local storage cannot be read.
        }
        cache.set(key, points);
      }
      return cache.get(key) ?? original;
    },
    save(key, points) {
      cache.set(key, points);
      try {
        localStorage.setItem(prefix + key, JSON.stringify(points));
        return true;
      } catch {
        return false;
      }
    },
  };
}

function bindPhotoPointEditor(dialog, viewport, onChange, onExit) {
  const find = id => dialog.querySelector(`#${id}`);
  const toolbar = find('photo-points-editor');
  const openButton = find('edit-photo-points');
  const addButton = find('add-photo-point');
  const redrawButton = find('redraw-photo-point');
  const finishPolygon = find('finish-photo-polygon');
  const deleteButton = find('delete-photo-point');
  const saveButton = find('save-photo-points');
  const help = find('photo-edit-point-help');
  const shape = find('photo-point-shape');
  const fields = find('photo-point-fields');
  const name = find('photo-point-name');
  const note = find('photo-point-note');
  const preview = viewport.querySelector('.photo-mark-draft');
  const mat = viewport.querySelector('.photo-mat');
  let draft = null;
  let original = [];
  let startIndex = 0;
  let selected = 0;
  let mode = '';
  let vertices = [];
  let gesture = null;

  function updateControls() {
    const polygon = mode && shape.value === 'polygon';
    toolbar.hidden = draft === null;
    openButton.hidden = draft !== null;
    dialog.classList.toggle('is-point-editing', draft !== null);
    dialog.classList.toggle('is-adding-point', Boolean(mode));
    addButton.setAttribute('aria-pressed', String(mode === 'add'));
    redrawButton.setAttribute('aria-pressed', String(mode === 'redraw'));
    finishPolygon.hidden = !polygon;
    finishPolygon.disabled = vertices.length < 3;
    deleteButton.disabled = redrawButton.disabled = !draft?.[selected];
    saveButton.disabled = Boolean(mode);
    fields.hidden = !draft?.[selected];
    help.textContent = !mode ? '拖动编号或轮廓移动观察点。'
      : polygon ? '在图上依次点轮廓顶点，再点「完成多边形」。'
      : shape.value === 'point' ? '在照片上点一下，放置点位。'
      : '在照片上按住拖动，松开完成形状。';
  }

  function loadFields() {
    const point = draft?.[selected];
    name.value = point?.name ?? '';
    note.value = point?.hint ?? '';
    shape.value = point?.shape ?? (point?.outline ? 'polygon' : 'ellipse');
  }

  function clearDrawing() {
    mode = '';
    vertices = [];
    gesture = null;
    drawPhotoDraft(preview, null, []);
  }

  function select(index) {
    if (!draft?.[index]) return;
    clearDrawing();
    selected = index;
    loadFields();
    updateControls();
    onChange(draft, selected, false);
  }

  function open(points, authored, index) {
    draft = points.slice();
    original = authored;
    startIndex = selected = index;
    clearDrawing();
    loadFields();
    updateControls();
    onChange(draft, selected, true);
    addButton.focus();
  }

  function close() {
    draft = null;
    clearDrawing();
    updateControls();
  }

  function commitShape(mark) {
    if (mode === 'add') {
      selected = draft.length;
      draft.push({...mark, name:`观察点 ${selected + 1}`, hint:''});
    } else {
      const {name, hint} = draft[selected];
      draft[selected] = {...mark, name, hint};
    }
    clearDrawing();
    loadFields();
    updateControls();
    onChange(draft, selected, true);
    name.focus();
  }

  function chooseDrawing(action) {
    const previous = mode;
    clearDrawing();
    if (previous !== action) mode = action;
    else loadFields();
    updateControls();
  }

  addButton.addEventListener('click', () => chooseDrawing('add'));
  redrawButton.addEventListener('click', () => chooseDrawing('redraw'));
  shape.addEventListener('change', () => {
    if (!mode && draft?.[selected]) {
      chooseDrawing('redraw');
      return;
    }
    vertices = [];
    drawPhotoDraft(preview, null, []);
    updateControls();
  });
  finishPolygon.addEventListener('click', () => {
    const polygon = polygonPhotoPoint(vertices);
    if (polygon) commitShape(polygon);
    else help.textContent = '轮廓需要至少三个不在同一直线上的点。';
  });
  deleteButton.addEventListener('click', () => {
    clearDrawing();
    draft.splice(selected, 1);
    selected = Math.max(0, Math.min(selected, draft.length - 1));
    loadFields();
    updateControls();
    onChange(draft, selected, true);
  });
  find('restore-photo-points').addEventListener('click', () => {
    clearDrawing();
    draft = original.slice();
    selected = 0;
    loadFields();
    updateControls();
    onChange(draft, selected, true);
  });
  find('cancel-photo-points').addEventListener('click', () => {
    close();
    onExit(null, startIndex);
    openButton.focus();
  });
  saveButton.addEventListener('click', () => {
    const saved = draft.map((point, index) => ({...point, name: point.name.trim() || `观察点 ${index + 1}`, hint:point.hint.trim()}));
    close();
    onExit(saved, selected);
    openButton.focus();
  });
  const updateText = () => {
    draft[selected] = {...draft[selected], name:name.value, hint:note.value};
    onChange(draft, selected, true);
  };
  name.addEventListener('input', updateText);
  note.addEventListener('input', updateText);

  function position(event, bounds) {
    const percent = (value, origin, dimension) => Math.min(Math.max((value - origin) * 100 / dimension, 0), 100);
    return [percent(event.clientX, bounds.left, bounds.width), percent(event.clientY, bounds.top, bounds.height)];
  }

  viewport.addEventListener('pointerdown', event => {
    if (draft === null || gesture || event.button !== 0) return;
    const mark = event.target.closest('[data-point-index]');
    if (!mode && !mark) return;
    const bounds = mat.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    if (mode && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom)) return;
    event.preventDefault();
    const start = position(event, bounds);
    if (mode && shape.value === 'polygon') {
      vertices.push(start);
      drawPhotoDraft(preview, null, vertices);
      updateControls();
      return;
    }
    if (mode && shape.value === 'point') {
      const [x, y] = start;
      commitShape({shape:'point', bounds:[Math.min(Math.max(x - 2, 0), 96), Math.min(Math.max(y - 2, 0), 96), 4, 4]});
      return;
    }
    const drawing = Boolean(mode);
    if (!drawing) select(Number(mark.dataset.pointIndex));
    viewport.setPointerCapture(event.pointerId);
    gesture = {id:event.pointerId, bounds, start, drawing, original:draft[selected], shape:shape.value};
    if (drawing) drawPhotoDraft(preview, {shape:gesture.shape, bounds:drawPointBounds(start, start)}, []);
  }, true);
  viewport.addEventListener('pointermove', event => {
    if (gesture?.id !== event.pointerId) return;
    const end = position(event, gesture.bounds);
    if (gesture.drawing) {
      drawPhotoDraft(preview, {shape:gesture.shape, bounds:drawPointBounds(gesture.start, end)}, []);
    } else {
      draft[selected] = movePhotoPoint(gesture.original, end[0] - gesture.start[0], end[1] - gesture.start[1]);
      onChange(draft, selected, false);
    }
  });
  viewport.addEventListener('pointerup', event => {
    if (gesture?.id !== event.pointerId) return;
    const finished = gesture;
    gesture = null;
    if (finished.drawing) commitShape({shape:finished.shape, bounds:drawPointBounds(finished.start, position(event, finished.bounds))});
  });
  viewport.addEventListener('lostpointercapture', event => {
    if (gesture?.id !== event.pointerId) return;
    if (!gesture.drawing) {
      draft[selected] = gesture.original;
      onChange(draft, selected, false);
    }
    gesture = null;
    drawPhotoDraft(preview, null, vertices);
  });

  return {open, close, select, get active() { return draft !== null; }};
}
