(async () => {
  const compare = document.querySelector('.body-compare');
  const status = document.querySelector('#compare-save');
  const tabs = [...compare.querySelectorAll('[role=tab]')];
  const slots = new Map([...compare.querySelectorAll('[data-slot]')].map(slot => [slot.dataset.slot, slot]));
  const dialog = document.querySelector('#photo-dialog');
  const fullPhoto = document.querySelector('#photo-full');
  const fullViewport = dialog.querySelector('.photo-full-viewport');
  const fullMat = fullViewport.querySelector('.photo-mat');
  const fullTarget = fullViewport.querySelector('.photo-target');
  const pointLayer = fullViewport.querySelector('.photo-evidence-layer');
  const pointPanel = document.querySelector('#photo-points');
  const pointList = document.querySelector('#photo-point-list');
  const pointFocus = document.querySelector('#photo-point-focus');
  const pointCaption = document.querySelector('#photo-point-caption');
  const sourceCaption = document.querySelector('#photo-caption');
  const cropTitle = document.querySelector('#photo-crop-title');
  const boxToggle = document.querySelector('#toggle-photo-box');
  const adjustButton = document.querySelector('#adjust-photo-box');
  const boxEditor = document.querySelector('#photo-box-editor');
  const resetButton = document.querySelector('#reset-photo-box');
  const saveBoxButton = document.querySelector('#save-photo-box');
  const boxStatus = document.querySelector('#photo-box-status');
  const cropPanel = document.querySelector('#photo-crop-panel');
  const cropPhoto = document.querySelector('#photo-crop');
  const resetFullZoom = bindPhotoZoom(fullViewport, dialog.querySelector('.photo-full-pane .photo-zoom-controls'));
  const resetCropZoom = bindPhotoZoom(cropPanel.querySelector('.crop-viewport'), cropPanel.querySelector('.photo-zoom-controls'));
  const previews = [...document.querySelectorAll('.photo-preview')];
  const media = new Map();
  const selected = new Map();
  const editedReasons = new Set();
  const pendingFiles = new WeakMap();
  const comparisonSize = 48;
  const boxStoragePrefix = 'canine-skin-photo-box:v1:';
  const boxOverrides = new Map();
  let activePhoto;
  let activePoint = 0;
  let showingOverview = false;
  let draftBox;
  let drag;

  function selectRegion(target, moveFocus = false) {
    for (const tab of tabs) {
      const active = tab === target;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !active;
    }
    if (moveFocus) target.focus();
  }

  const tabList = compare.querySelector('[role=tablist]');
  tabList.addEventListener('click', event => {
    const tab = event.target.closest('[role=tab]');
    if (tab) selectRegion(tab);
  });
  tabList.addEventListener('keydown', event => {
    const index = tabs.indexOf(event.target);
    if (index < 0) return;
    const target = {
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    selectRegion(tabs[target], true);
  });

  const embeddedPhotos = document.querySelector('#comparison-photos');
  let supplied;
  if (embeddedPhotos) {
    supplied = JSON.parse(embeddedPhotos.textContent);
  } else {
    status.textContent = '正在加载对照照片…';
    try {
      const response = await fetch(compare.dataset.photosSrc);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      supplied = await response.json();
      status.textContent = '';
    } catch {
      status.textContent = '对照照片暂时无法加载，请刷新页面重试。';
      return;
    }
  }

  function photoKey(id, photo) {
    return JSON.stringify([id, photo.name, photo.fileVersion || '']);
  }

  function savedBox(key, original) {
    if (!boxOverrides.has(key)) {
      try {
        const box = JSON.parse(localStorage.getItem(boxStoragePrefix + key));
        const valid = Array.isArray(box) && box.length === 4 && box.every(Number.isFinite)
          && box[0] >= 0 && box[1] >= 0 && box[2] > 0 && box[3] > 0
          && box[0] + box[2] <= 100.000001 && box[1] + box[3] <= 100.000001;
        boxOverrides.set(key, valid ? box : null);
      } catch {
        boxOverrides.set(key, null);
      }
    }
    return boxOverrides.get(key) ?? original;
  }

  function drawOutline(target, box) {
    target.hidden = !box;
    if (!box) return;
    const [left, top, width, height] = box;
    Object.assign(target.style, {
      left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%`,
    });
  }

  function renderPhoto(viewport, photo, box) {
    viewport.querySelector('.photo-mat').style.setProperty('--photo-ratio', photo.ratio || 1);
    viewport.querySelector('img').src = photo.src;
    drawOutline(viewport.querySelector('.photo-target'), box);
  }

  function renderDialogBox(box) {
    const points = activePhoto.photo.points ?? [];
    const editing = !boxEditor.hidden;
    const point = !editing && !showingOverview ? points[activePoint] : undefined;
    pointLayer.hidden = !point;
    pointPanel.hidden = editing || !points.length;
    pointFocus.hidden = !point;
    pointCaption.hidden = !point;
    if (point) {
      pointFocus.textContent = point.name;
      pointCaption.textContent = point.hint;
    }
    sourceCaption.hidden = Boolean(point);

    for (const element of [...pointLayer.querySelectorAll('[data-point-index]'), ...pointList.children]) {
      const selectedPoint = Boolean(point) && Number(element.dataset.pointIndex) === activePoint;
      element.classList.toggle('is-active', selectedPoint);
      if (element.tagName === 'BUTTON') element.setAttribute('aria-pressed', String(selectedPoint));
    }
    drawOutline(fullTarget, point ? undefined : box);
    boxToggle.hidden = !box || editing;
    boxToggle.setAttribute('aria-pressed', String(!fullTarget.hidden));

    const crop = point ? cropAroundPoint(point) : box;
    cropPanel.hidden = !crop;
    cropTitle.textContent = point ? `观察点 ${activePoint + 1} · 局部放大` : '框内放大';
    resetCropZoom();
    if (!crop) return;
    const [left, top, width, height] = crop;
    const cropMat = cropPanel.querySelector('.photo-mat');
    cropMat.style.setProperty('--photo-ratio', activePhoto.photo.ratio * width / height);
    Object.assign(cropPhoto.style, {
      left: `${-100 * left / width}%`, top: `${-100 * top / height}%`,
      width: `${10000 / width}%`, height: `${10000 / height}%`,
    });
    if (cropPhoto.getAttribute('src') !== activePhoto.photo.src) cropPhoto.src = activePhoto.photo.src;
  }

  function showImage(photo, alt, title, caption, key) {
    activePhoto = {photo, key};
    activePoint = 0;
    showingOverview = false;
    const box = savedBox(key, photo.box);
    setBoxEditor(false);
    resetFullZoom();
    boxStatus.hidden = true;
    renderPhoto(fullViewport, photo, box);
    drawPhotoPoints(fullViewport, photo.points ?? [], true);
    pointList.replaceChildren();
    (photo.points ?? []).forEach((point, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.pointIndex = String(index);
      const number = document.createElement('span');
      number.className = 'photo-point-number';
      number.textContent = index + 1;
      const name = document.createElement('span');
      name.className = 'photo-point-name';
      name.textContent = point.name;
      button.title = point.name;
      button.append(number, name);
      pointList.append(button);
    });
    renderDialogBox(box);
    fullPhoto.alt = alt;
    document.querySelector('#photo-title').textContent = title;
    sourceCaption.textContent = caption;
    adjustButton.textContent = box ? '调整观察框' : '添加观察框';
    dialog.showModal();
  }

  function selectPoint(event) {
    const button = event.target.closest('button[data-point-index]');
    if (!button) return;
    activePoint = Number(button.dataset.pointIndex);
    showingOverview = false;
    resetFullZoom();
    renderDialogBox(savedBox(activePhoto.key, activePhoto.photo.box));
  }
  pointList.addEventListener('click', selectPoint);
  pointLayer.addEventListener('click', selectPoint);

  function setBoxEditor(enabled) {
    boxEditor.hidden = !enabled;
    adjustButton.hidden = enabled;
    dialog.classList.toggle('is-editing', enabled);
    fullTarget.tabIndex = enabled ? 0 : -1;
    fullTarget.setAttribute('aria-hidden', String(!enabled));
    drag = null;
  }

  function restoreViewingMode() {
    const box = savedBox(activePhoto.key, activePhoto.photo.box);
    setBoxEditor(false);
    renderDialogBox(box);
    adjustButton.textContent = box ? '调整观察框' : '添加观察框';
    adjustButton.focus();
  }

  adjustButton.addEventListener('click', () => {
    const {photo, key} = activePhoto;
    draftBox = (savedBox(key, photo.box) || [25, 25, 50, 50]).slice();
    resetButton.textContent = photo.box ? '恢复原框' : '清除观察框';
    boxStatus.hidden = true;
    setBoxEditor(true);
    renderDialogBox(draftBox);
    fullTarget.focus();
  });
  resetButton.addEventListener('click', () => {
    draftBox = activePhoto.photo.box?.slice() ?? null;
    renderDialogBox(draftBox);
    if (!draftBox) saveBoxButton.focus();
  });
  document.querySelector('#cancel-photo-box').addEventListener('click', restoreViewingMode);
  saveBoxButton.addEventListener('click', () => {
    const {photo, key} = activePhoto;
    const override = draftBox && !draftBox.every((value, index) => value === photo.box?.[index]) ? draftBox : null;
    boxOverrides.set(key, override);
    let persisted = true;
    try {
      if (override) localStorage.setItem(boxStoragePrefix + key, JSON.stringify(override));
      else localStorage.removeItem(boxStoragePrefix + key);
    } catch {
      persisted = false;
    }
    for (const [id, slot] of slots) {
      const current = gallery(id)[selected.get(id) ?? 0];
      if (current && photoKey(id, current) === key) renderSlot(slot);
    }
    for (const preview of previews) {
      if (preview.dataset.photoKey === key) drawOutline(preview.querySelector('.photo-target'), override);
    }
    showingOverview = Boolean(draftBox);
    restoreViewingMode();
    boxStatus.hidden = false;
    boxStatus.textContent = persisted ? '已保存在当前浏览器。' : '已显示调整，刷新前有效。';
  });

  const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
  function moveBox(box, dx, dy, corner) {
    const [x, y, width, height] = box;
    if (!corner) return [clamp(x + dx, 0, 100 - width), clamp(y + dy, 0, 100 - height), width, height];
    const right = x + width;
    const bottom = y + height;
    const minSize = 4;
    const left = corner.includes('w') ? clamp(x + dx, 0, right - minSize) : x;
    const top = corner.includes('n') ? clamp(y + dy, 0, bottom - minSize) : y;
    const nextRight = corner.includes('e') ? clamp(right + dx, left + minSize, 100) : right;
    const nextBottom = corner.includes('s') ? clamp(bottom + dy, top + minSize, 100) : bottom;
    return [left, top, nextRight - left, nextBottom - top];
  }

  fullTarget.addEventListener('pointerdown', event => {
    if (boxEditor.hidden || !draftBox || drag || event.button !== 0) return;
    const {width, height} = fullMat.getBoundingClientRect();
    if (!width || !height) return;
    event.preventDefault();
    fullTarget.focus();
    fullTarget.setPointerCapture(event.pointerId);
    drag = {id: event.pointerId, x: event.clientX, y: event.clientY, width, height, box: draftBox, corner: event.target.dataset.corner};
  });
  fullTarget.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const dx = (event.clientX - drag.x) * 100 / drag.width;
    const dy = (event.clientY - drag.y) * 100 / drag.height;
    draftBox = moveBox(drag.box, dx, dy, drag.corner);
    renderDialogBox(draftBox);
  });
  fullTarget.addEventListener('lostpointercapture', event => {
    if (drag?.id === event.pointerId) drag = null;
  });
  fullTarget.addEventListener('keydown', event => {
    if (boxEditor.hidden || !draftBox) return;
    const delta = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[event.key];
    if (!delta) return;
    event.preventDefault();
    draftBox = moveBox(draftBox, ...delta, event.shiftKey ? 'se' : '');
    renderDialogBox(draftBox);
  });

  for (const preview of previews) {
    const key = preview.dataset.photoKey;
    const original = preview.dataset.box.split(',').map(Number);
    const points = JSON.parse(preview.dataset.points);
    const currentBox = savedBox(key, original);
    drawOutline(preview.querySelector('.photo-target'), currentBox === original ? undefined : currentBox);
    drawPhotoPoints(preview, points);
    preview.addEventListener('click', () => {
      const image = preview.querySelector('img');
      const photo = {
        src: image.src,
        ratio: Number(preview.dataset.ratio),
        box: original,
        points,
      };
      showImage(photo, image.alt, preview.dataset.photo, preview.dataset.caption, key);
    });
  }
  document.querySelector('#show-s1-signs').addEventListener('click', () => {
    document.querySelector('#s1-signs').focus();
  });
  for (const button of document.querySelectorAll('[data-sign-slot]')) {
    button.addEventListener('click', () => {
      const slot = slots.get(button.dataset.signSlot);
      const photo = supplied[slot.dataset.slot][Number(button.dataset.signIndex)];
      showImage(photo, photo.title, `${slot.dataset.label} · ${photo.title}`, photo.hint, photoKey(slot.dataset.slot, photo));
    });
  }
  boxToggle.addEventListener('click', () => {
    if (activePhoto.photo.points?.length) {
      showingOverview = !showingOverview;
      renderDialogBox(savedBox(activePhoto.key, activePhoto.photo.box));
      return;
    }
    fullTarget.hidden = !fullTarget.hidden;
    boxToggle.setAttribute('aria-pressed', String(!fullTarget.hidden));
  });
  document.querySelector('#close-photo').addEventListener('click', () => dialog.close());
  document.defaultView?.addEventListener('resize', () => {
    if (!dialog.open) return;
    resetFullZoom();
    resetCropZoom();
  });
  dialog.addEventListener('close', () => {
    setBoxEditor(false);
    activePhoto = null;
    fullPhoto.removeAttribute('src');
    cropPhoto.removeAttribute('src');
  });

  function gallery(id) {
    const imported = supplied[id] || [];
    const custom = media.get(id);
    return custom ? [...imported, custom] : imported;
  }

  function renderSlot(slot) {
    const id = slot.dataset.slot;
    const items = gallery(id);
    if (!items.length) return;
    const index = selected.get(id) ?? 0;
    const photo = items[index];
    const view = slot.querySelector('.slot-view');
    const points = photo.points ?? [];
    const box = savedBox(photoKey(id, photo), photo.box);
    renderPhoto(view, photo, points.length && box === photo.box ? undefined : box);
    drawPhotoPoints(view, points);
    view.querySelector('img').alt = photo.title ? `${slot.dataset.label}，${photo.title}` : `${slot.dataset.label}自选图`;
    view.hidden = false;
    slot.querySelector('.slot-empty').hidden = true;
    slot.querySelector('.slot-controls').hidden = false;
    slot.querySelector('.slot-gallery').hidden = items.length < 2;
    slot.querySelector('.slot-position').textContent = `${index + 1} / ${items.length}`;
    const pick = slot.querySelector('.slot-replace');
    pick.textContent = media.has(id) ? '更换自选图' : '添加自选图';
    pick.setAttribute('aria-label', `${media.has(id) ? '更换' : '添加'}${slot.dataset.label}自选图`);
    slot.querySelector('.slot-cue').textContent = photo.title || (photo === media.get(id) ? '自选图' : '待补判读');
    slot.querySelector('.slot-caption').textContent = points.length
      ? `1 · ${points[0].name}。 ${points[0].hint}`
      : photo.hint || '请在下方写下观察到的位置和变化。';
    slot.querySelector('.slot-evidence').hidden = false;
  }

  for (const slot of slots.values()) renderSlot(slot);

  async function findSuppliedPhoto(id, image) {
    const imported = supplied[id];
    if (!imported?.length) return -1;

    // The bundled picture is recompressed, so compare decoded pixels instead of bytes.
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = comparisonSize;
    const context = canvas.getContext('2d', {willReadFrequently: true});
    if (!context) return -1;
    const sample = picture => {
      context.clearRect(0, 0, comparisonSize, comparisonSize);
      context.drawImage(picture, 0, 0, comparisonSize, comparisonSize);
      return context.getImageData(0, 0, comparisonSize, comparisonSize).data;
    };
    const pixels = sample(image);
    const ratio = image.naturalWidth / image.naturalHeight;
    const area = comparisonSize ** 2;
    for (const [index, entry] of imported.entries()) {
      const reference = new Image();
      reference.src = entry.src;
      await reference.decode();
      const referenceRatio = reference.naturalWidth / reference.naturalHeight;
      if (Math.abs(ratio / referenceRatio - 1) > 0.015) continue;

      const referencePixels = sample(reference);
      let sum = 0;
      let changed = 0;
      for (let offset = 0; offset < pixels.length; offset += 4) {
        const difference = Math.max(
          Math.abs(pixels[offset] - referencePixels[offset]),
          Math.abs(pixels[offset + 1] - referencePixels[offset + 1]),
          Math.abs(pixels[offset + 2] - referencePixels[offset + 2]),
        );
        sum += difference;
        if (difference > 12) changed++;
      }
      if (sum <= area * 3 && changed <= area * 0.01) return index;
    }
    return -1;
  }

  async function preparePhoto(id, file) {
    const src = URL.createObjectURL(file);
    const probe = new Image();
    probe.src = src;
    try {
      await probe.decode();
    } catch {
      URL.revokeObjectURL(src);
      return null;
    }
    const duplicate = await findSuppliedPhoto(id, probe).catch(() => -1);
    return {src, name: file.name, fileVersion: `${file.size}:${file.lastModified}`, ratio: probe.naturalWidth / probe.naturalHeight, duplicate};
  }

  function showSlotPhoto(slot, photo) {
    const id = slot.dataset.slot;
    const previous = media.get(id);
    if (previous) URL.revokeObjectURL(previous.src);
    media.set(id, photo);
    selected.set(id, (supplied[id] || []).length);
    renderSlot(slot);
  }

  function openStore() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('canine-skin-comparison', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('entries', {keyPath: 'id'});
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function restore() {
    const database = await openStore();
    const entries = await new Promise((resolve, reject) => {
      const request = database.transaction('entries').objectStore('entries').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    for (const entry of entries) {
      const slot = slots.get(entry.slot);
      if (!slot) continue;
      if (entry.kind === 'photo') {
        const photo = await preparePhoto(entry.slot, entry.value);
        if (!photo) continue;
        if (photo.duplicate === -1) showSlotPhoto(slot, photo);
        else URL.revokeObjectURL(photo.src);
      }
      if (entry.kind === 'reason' && !editedReasons.has(entry.slot)) slot.querySelector('textarea').value = entry.value;
    }
    return database;
  }

  const ready = restore().catch(() => null);

  async function save(slot, kind, value) {
    const database = await ready;
    if (!database) return false;
    return new Promise(resolve => {
      const transaction = database.transaction('entries', 'readwrite');
      transaction.objectStore('entries').put({ id: `${slot}:${kind}`, slot, kind, value });
      transaction.oncomplete = () => resolve(true);
      transaction.onabort = () => resolve(false);
    }).catch(() => false);
  }

  compare.addEventListener('click', event => {
    const button = event.target.closest('button');
    const slot = button?.closest('[data-slot]');
    if (!slot) return;
    if (button.hasAttribute('data-pick')) slot.querySelector('input[type=file]').click();
    const id = slot.dataset.slot;
    if (button.hasAttribute('data-shift')) {
      const count = gallery(id).length;
      selected.set(id, ((selected.get(id) ?? 0) + Number(button.dataset.shift) + count) % count);
      renderSlot(slot);
    }
    if (button.classList.contains('slot-view')) {
      const record = gallery(id)[selected.get(id) ?? 0];
      if (record) {
        const title = record.title ? `${slot.dataset.label} · ${record.title}` : slot.dataset.label;
        showImage(record, button.querySelector('img').alt, title, record.hint || record.name, photoKey(id, record));
      }
    }
  });

  compare.addEventListener('change', async event => {
    const input = event.target;
    if (!input.matches('input[type=file]')) return;
    const [file] = input.files;
    input.value = '';
    if (!file) return;
    pendingFiles.set(input, file);
    await ready;
    const slot = input.closest('[data-slot]');
    const id = slot.dataset.slot;
    const photo = await preparePhoto(id, file);
    if (pendingFiles.get(input) !== file) {
      if (photo) URL.revokeObjectURL(photo.src);
      return;
    }
    if (!photo) {
      status.textContent = '这张图片打不开。请试试 JPG、PNG 或 WebP。';
      return;
    }
    if (photo.duplicate !== -1) {
      URL.revokeObjectURL(photo.src);
      selected.set(id, photo.duplicate);
      renderSlot(slot);
      slot.querySelector('.slot-view').focus();
      status.textContent = '这张图已在对照里，已跳到该图。';
      return;
    }
    const existed = media.has(id);
    showSlotPhoto(slot, photo);
    slot.querySelector('.slot-view').focus();
    const saved = await save(id, 'photo', file);
    if (pendingFiles.get(input) !== file) return;
    status.textContent = saved
      ? existed ? '已换图，请核对判级理由。' : '图片已保存在当前浏览器。'
      : '图片已显示，刷新前有效。';
  });

  compare.addEventListener('input', async event => {
    const field = event.target;
    if (!field.matches('textarea')) return;
    const value = field.value;
    const id = field.closest('[data-slot]').dataset.slot;
    editedReasons.add(id);
    const saved = await save(id, 'reason', value);
    status.textContent = saved ? '判级理由已保存。' : '判级理由已记录，刷新前有效。';
  });
})();
