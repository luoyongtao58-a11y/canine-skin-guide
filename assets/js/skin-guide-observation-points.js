function drawPhotoPoints(viewport, points, interactive = false) {
  const layer = viewport.querySelector('.photo-evidence-layer');
  layer.replaceChildren();
  layer.hidden = !points.length;
  if (!points.length) return;

  const svgNamespace = 'http://www.w3.org/2000/svg';
  const shapes = document.createElementNS(svgNamespace, 'svg');
  shapes.setAttribute('viewBox', '0 0 100 100');
  shapes.setAttribute('preserveAspectRatio', 'none');
  shapes.setAttribute('aria-hidden', 'true');
  layer.append(shapes);

  points.forEach((point, index) => {
    const [left, top, width, height] = point.bounds;
    const shape = document.createElementNS(svgNamespace, point.outline ? 'polygon' : 'ellipse');
    const geometry = point.outline
      ? {points: point.outline.map(pair => pair.join(',')).join(' ')}
      : {cx: left + width / 2, cy: top + height / 2, rx: width / 2, ry: height / 2};
    for (const [attribute, value] of Object.entries(geometry)) shape.setAttribute(attribute, value);
    shape.setAttribute('class', 'photo-evidence-outline');
    shape.setAttribute('vector-effect', 'non-scaling-stroke');
    shape.setAttribute('data-point-index', index);
    shapes.append(shape);

    const pin = document.createElement(interactive ? 'button' : 'span');
    pin.className = 'photo-evidence-pin';
    pin.dataset.pointIndex = String(index);
    pin.style.left = `${left}%`;
    pin.style.top = `${top}%`;
    pin.textContent = index + 1;
    if (interactive) {
      pin.type = 'button';
      pin.setAttribute('aria-label', `观察点 ${index + 1} · ${point.name}`);
    }
    layer.append(pin);
  });
}

function cropAroundPoint(point) {
  const [left, top, width, height] = point.bounds;
  const padX = Math.max(5, width * 0.28);
  const padY = Math.max(5, height * 0.28);
  const x = Math.max(left - padX, 0);
  const y = Math.max(top - padY, 0);
  return [x, y, Math.min(left + width + padX, 100) - x, Math.min(top + height + padY, 100) - y];
}
