(() => {
  const compare = document.querySelector('.body-compare');
  const status = document.querySelector('#compare-save');
  const loadStatus = document.querySelector('#comparison-load');
  const slots = new Map([...compare.querySelectorAll('[data-slot]')].map(slot => [slot.dataset.slot, slot]));
  const dialog = document.querySelector('#photo-dialog');
  const fullPhoto = document.querySelector('#photo-full');
  const fullViewport = dialog.querySelector('.photo-full-viewport');
  const pointLayer = fullViewport.querySelector('.photo-evidence-layer');
  const pointPanel = document.querySelector('#photo-points');
  const pointList = document.querySelector('#photo-point-list');
  const pointFocus = document.querySelector('#photo-point-focus');
  const pointCaption = document.querySelector('#photo-point-caption');
  const sourceCaption = document.querySelector('#photo-caption');
  const cropTitle = document.querySelector('#photo-crop-title');
  const toggleMarksButton = dialog.querySelector('#toggle-photo-marks');
  const editPointsButton = dialog.querySelector('#edit-photo-points');
  const markStatus = document.querySelector('#photo-mark-status');
  const cropPanel = document.querySelector('#photo-crop-panel');
  const cropPhoto = document.querySelector('#photo-crop');
  const resetFullZoom = bindPhotoZoom(fullViewport, dialog.querySelector('.photo-full-pane .photo-zoom-controls'));
  const resetCropZoom = bindPhotoZoom(cropPanel.querySelector('.crop-viewport'), cropPanel.querySelector('.photo-zoom-controls'));
  const previews = [...document.querySelectorAll('.photo-preview')];
  const suppliedPreviews = previews.filter(preview => preview.dataset.compareSlot);
  const media = new Map();
  const selected = new Map();
  const editedReasons = new Set();
  const pendingFiles = new WeakMap();
  const comparisonSize = 48;
  const pointStore = createPhotoPointStore();
  let activePhoto;
  let activePoint = 0;
  let marksVisible = true;
  let shownPoints = [];
  let supplied = {};

  function bindRegionTabs(tabList) {
    if (!tabList) return;
    const tabs = [...tabList.querySelectorAll('[role=tab]')];
    function selectRegion(target, moveFocus = false) {
      for (const tab of tabs) {
        const active = tab === target;
        tab.setAttribute('aria-selected', String(active));
        tab.tabIndex = active ? 0 : -1;
        document.getElementById(tab.getAttribute('aria-controls')).hidden = !active;
      }
      if (moveFocus) target.focus();
    }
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
    return selectRegion;
  }
  const selectReviewMode = bindRegionTabs(document.querySelector('#review-modes'));
  bindRegionTabs(compare.querySelector('[role=tablist]'));
  bindRegionTabs(document.querySelector('#grade-diff-tabs'));

  function showLinkedReference() {
    const hash = location.hash;
    if (!['#s1-s2-differences', '#s1-signs', '#shared-grade-signs', '#course-examples'].includes(hash)) return;
    selectReviewMode(document.querySelector(hash === '#course-examples' ? '#mode-reference' : '#show-grade-differences'));
    const target = document.querySelector(hash);
    if (target.matches('summary')) target.parentElement.open = true;
    target.scrollIntoView({block:'start'});
  }
  showLinkedReference();
  document.defaultView?.addEventListener('hashchange', showLinkedReference);

  async function loadLocalPhotos() {
    // A classic script can read the packaged catalog when file:// blocks fetch.
    const script = document.createElement('script');
    script.src = compare.dataset.photosLocalSrc;
    try {
      await new Promise((resolve, reject) => {
        script.onload = resolve;
        script.onerror = () => reject(new Error('Local photo catalog could not load'));
        document.head.append(script);
      });
      if (!script.comparisonPhotos) throw new Error('Local photo catalog is empty');
      return script.comparisonPhotos;
    } finally {
      script.remove();
    }
  }

  async function loadSuppliedPhotos() {
    const embeddedPhotos = document.querySelector('#comparison-photos');
    try {
      if (embeddedPhotos) {
        supplied = JSON.parse(embeddedPhotos.textContent);
      } else if (location.protocol === 'file:') {
        supplied = await loadLocalPhotos();
      } else {
        const response = await fetch(compare.dataset.photosSrc);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        supplied = await response.json();
      }
      loadStatus.textContent = '';
    } catch {
      loadStatus.textContent = '示例照片暂时无法加载。可以刷新重试，也可以先添加自己的照片。';
    }
  }

  function photoKey(id, photo) {
    return JSON.stringify([id, photo.name, photo.fileVersion || '']);
  }

  function renderPhoto(viewport, photo) {
    viewport.querySelector('.photo-mat').style.setProperty('--photo-ratio', photo.ratio || 1);
    viewport.querySelector('img').src = photo.src;
  }

  function renderDialogPoints() {
    const editing = pointEditor.active;
    const point = marksVisible || editing ? shownPoints[activePoint] : undefined;
    pointLayer.hidden = !point;
    toggleMarksButton.hidden = editing || !shownPoints.length;
    toggleMarksButton.textContent = marksVisible ? '看原图' : '显示标注';
    pointPanel.hidden = !shownPoints.length;
    pointFocus.hidden = !point || editing;
    pointCaption.hidden = !point?.hint || editing;
    if (point) {
      pointFocus.textContent = point.name;
      pointCaption.textContent = point.hint;
    }
    sourceCaption.hidden = Boolean(shownPoints.length);

    for (const element of [...pointLayer.querySelectorAll('[data-point-index]'), ...pointList.children]) {
      const selectedPoint = Boolean(point) && Number(element.dataset.pointIndex) === activePoint;
      element.classList.toggle('is-active', selectedPoint);
      if (element.tagName === 'BUTTON') element.setAttribute('aria-pressed', String(selectedPoint));
    }

    cropPanel.hidden = !point;
    resetCropZoom();
    if (!point) return;
    cropTitle.textContent = `观察点 ${activePoint + 1} · 局部放大`;
    const cropBounds = cropAroundPoint(point);
    const [left, top, width, height] = cropBounds;
    cropPanel.querySelector('.photo-mat').style.setProperty('--photo-ratio', activePhoto.photo.ratio * width / height);
    Object.assign(cropPhoto.style, {
      left: `${-100 * left / width}%`, top: `${-100 * top / height}%`,
      width: `${10000 / width}%`, height: `${10000 / height}%`,
      clipPath: photoPointClip(point, cropBounds),
    });
    if (cropPhoto.getAttribute('src') !== activePhoto.photo.src) cropPhoto.src = activePhoto.photo.src;
  }

  function drawPointChoices() {
    pointList.replaceChildren();
    shownPoints.forEach((point, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.pointIndex = String(index);
      const number = document.createElement('span');
      number.className = 'photo-point-number';
      number.textContent = index + 1;
      const name = document.createElement('span');
      name.className = 'photo-point-name';
      name.textContent = point.name || '未命名';
      button.title = name.textContent;
      button.append(number, name);
      pointList.append(button);
    });
  }

  function showPoints(points, index, rebuildChoices) {
    shownPoints = points;
    activePoint = Math.max(0, Math.min(index, points.length - 1));
    drawPhotoPoints(fullViewport, points, true);
    if (rebuildChoices) drawPointChoices();
    renderDialogPoints();
  }

  const pointEditor = bindPhotoPointEditor(dialog, fullViewport, showPoints, (changed, index) => {
    const {key, photo} = activePhoto;
    if (changed) {
      marksVisible = true;
      const persisted = pointStore.save(key, changed);
      for (const [id, slot] of slots) {
        const current = gallery(id)[selected.get(id) ?? 0];
        if (current && photoKey(id, current) === key) renderSlot(slot);
      }
      for (const preview of previews) {
        if (preview.dataset.photoKey === key) drawPhotoPoints(preview, changed);
      }
      markStatus.hidden = false;
      markStatus.textContent = persisted ? '标注已保存在当前浏览器。' : '标注已显示，刷新前有效。';
    }
    showPoints(pointStore.get(key, photo.points ?? []), index, true);
  });

  toggleMarksButton.addEventListener('click', () => {
    marksVisible = !marksVisible;
    renderDialogPoints();
  });
  editPointsButton.addEventListener('click', () => {
    markStatus.hidden = true;
    const {photo, key} = activePhoto;
    pointEditor.open(pointStore.get(key, photo.points ?? []), photo.points ?? [], activePoint);
  });

  function showImage(photo, alt, title, caption, key) {
    activePhoto = {photo, key};
    marksVisible = true;
    pointEditor.close();
    resetFullZoom();
    markStatus.hidden = true;
    renderPhoto(fullViewport, photo);
    fullPhoto.alt = alt;
    document.querySelector('#photo-title').textContent = title;
    sourceCaption.textContent = caption;
    showPoints(pointStore.get(key, photo.points ?? []), 0, true);
    dialog.showModal();
  }

  function selectPoint(event) {
    const button = event.target.closest('button[data-point-index]');
    if (!button) return;
    const index = Number(button.dataset.pointIndex);
    if (pointEditor.active) pointEditor.select(index);
    else {
      const wasSelected = marksVisible && activePoint === index;
      if (activePoint !== index) resetFullZoom();
      activePoint = index;
      marksVisible = !wasSelected;
      renderDialogPoints();
      if (wasSelected && event.currentTarget === pointLayer) pointList.children[index]?.focus({preventScroll:true});
    }
  }
  pointList.addEventListener('click', selectPoint);
  pointLayer.addEventListener('click', selectPoint);

  function bindPreview(preview, sample) {
    if (sample) {
      preview.dataset.photoKey = photoKey(preview.dataset.compareSlot, sample);
      renderPhoto(preview, sample);
    }
    const key = preview.dataset.photoKey;
    const points = sample ? sample.points ?? [] : JSON.parse(preview.dataset.points);
    drawPhotoPoints(preview, pointStore.get(key, points));
    preview.addEventListener('click', () => {
      const image = preview.querySelector('img');
      const photo = sample ?? {
        src: image.src,
        ratio: Number(preview.dataset.ratio),
        points,
      };
      showImage(photo, image.alt, preview.dataset.photo, sample?.hint ?? preview.dataset.caption, key);
    });
  }
  for (const preview of previews) {
    if (!preview.dataset.compareSlot) bindPreview(preview);
  }
  document.querySelector('#close-photo').addEventListener('click', () => dialog.close());
  document.defaultView?.addEventListener('resize', () => {
    if (!dialog.open) return;
    resetFullZoom();
    resetCropZoom();
  });
  dialog.addEventListener('close', () => {
    pointEditor.close();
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
    const points = pointStore.get(photoKey(id, photo), photo.points ?? []);
    renderPhoto(view, photo);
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

  async function initializeGallery() {
    await loadSuppliedPhotos();
    for (const preview of suppliedPreviews) {
      const {compareSlot, compareIndex} = preview.dataset;
      const sample = supplied[compareSlot]?.[Number(compareIndex)];
      const placeholder = preview.querySelector('.grade-pair-placeholder');
      if (!sample) {
        placeholder.textContent = '示例照片暂时无法加载';
        continue;
      }
      bindPreview(preview, sample);
      placeholder.hidden = true;
      preview.disabled = false;
    }
    for (const button of document.querySelectorAll('[data-sign-slot]')) {
      const id = button.dataset.signSlot;
      const photo = supplied[id]?.[Number(button.dataset.signIndex)];
      if (!photo) continue;
      button.addEventListener('click', () => {
        showImage(photo, photo.title, `${slots.get(id).dataset.label} · ${photo.title}`, photo.hint, photoKey(id, photo));
      });
      button.disabled = false;
    }
    for (const slot of slots.values()) renderSlot(slot);
    return restore();
  }

  const ready = initializeGallery().catch(() => null);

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
