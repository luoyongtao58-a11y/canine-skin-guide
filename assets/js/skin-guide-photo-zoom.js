function bindPhotoZoom(viewport, controls) {
  const mat = viewport.querySelector('.photo-mat');
  const zoomIn = controls.querySelector('[data-zoom-action="in"]');
  const zoomOut = controls.querySelector('[data-zoom-action="out"]');
  const resetButton = controls.querySelector('[data-zoom-action="reset"]');
  const label = controls.querySelector('.photo-zoom-value');
  const maxScale = 8;
  let scale = 1;
  let x = 0;
  let y = 0;
  let pan = null;

  const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

  function measure() {
    const view = viewport.getBoundingClientRect();
    const image = mat.getBoundingClientRect();
    return {
      view, image,
      baseX: image.left - view.left - x,
      baseY: image.top - view.top - y,
      width: image.width / scale,
      height: image.height / scale,
    };
  }

  function limit(position, base, contentSize, viewSize) {
    if (contentSize <= viewSize) return (viewSize - contentSize) / 2 - base;
    return clamp(position, viewSize - base - contentSize, -base);
  }

  function render() {
    mat.style.transform = scale === 1 ? '' : `translate(${x}px, ${y}px) scale(${scale})`;
    viewport.style.setProperty('--photo-zoom', scale);
    viewport.classList.toggle('is-zoomed', scale > 1);
    label.textContent = `${Math.round(scale * 100)}%`;
    zoomOut.disabled = resetButton.disabled = scale === 1;
    zoomIn.disabled = scale === maxScale;
  }

  function reset() {
    scale = 1;
    x = y = 0;
    pan = null;
    viewport.classList.remove('is-panning');
    render();
  }

  function setScale(next, clientX, clientY) {
    next = clamp(next, 1, maxScale);
    if (next === scale) return;
    if (next === 1) {
      reset();
      return;
    }
    const {view, image, baseX, baseY, width, height} = measure();
    if (!width || !height) return;
    const mouseX = clientX ?? view.left + view.width / 2;
    const mouseY = clientY ?? view.top + view.height / 2;
    const imageX = clamp((mouseX - image.left) / scale, 0, width);
    const imageY = clamp((mouseY - image.top) / scale, 0, height);
    x = limit(mouseX - view.left - baseX - imageX * next, baseX, width * next, view.width);
    y = limit(mouseY - view.top - baseY - imageY * next, baseY, height * next, view.height);
    scale = next;
    render();
  }

  viewport.addEventListener('wheel', event => {
    if (!event.deltaY) return;
    event.preventDefault();
    const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientHeight : 1;
    setScale(scale * Math.exp(-event.deltaY * units / 420), event.clientX, event.clientY);
  }, {passive: false});

  viewport.addEventListener('pointerdown', event => {
    if (event.defaultPrevented || event.target?.closest('button') || event.button !== 0 || scale === 1 || pan) return;
    const bounds = measure();
    viewport.setPointerCapture(event.pointerId);
    pan = {id: event.pointerId, clientX: event.clientX, clientY: event.clientY, x, y, bounds};
    viewport.classList.add('is-panning');
    event.preventDefault();
  });
  viewport.addEventListener('pointermove', event => {
    if (pan?.id !== event.pointerId) return;
    const {view, baseX, baseY, width, height} = pan.bounds;
    x = limit(pan.x + event.clientX - pan.clientX, baseX, width * scale, view.width);
    y = limit(pan.y + event.clientY - pan.clientY, baseY, height * scale, view.height);
    render();
  });
  viewport.addEventListener('lostpointercapture', event => {
    if (pan?.id !== event.pointerId) return;
    pan = null;
    viewport.classList.remove('is-panning');
  });

  zoomIn.addEventListener('click', () => setScale(scale * 1.35));
  zoomOut.addEventListener('click', () => setScale(scale / 1.35));
  resetButton.addEventListener('click', reset);
  return reset;
}
