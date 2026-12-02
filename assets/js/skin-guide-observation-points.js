const photoSvgNamespace = 'http://www.w3.org/2000/svg';

function photoShape(tag, geometry) {
  const shape = document.createElementNS(photoSvgNamespace, tag);
  for (const [attribute, value] of Object.entries(geometry)) shape.setAttribute(attribute, value);
  shape.setAttribute('vector-effect', 'non-scaling-stroke');
  return shape;
}

function photoPointShape(point) {
  const [left, top, width, height] = point.bounds;
  if (point.outline) return photoShape('polygon', {points: point.outline.map(pair => pair.join(',')).join(' ')});
  if (point.shape === 'rectangle') return photoShape('rect', {x:left, y:top, width, height});
  return photoShape('ellipse', {cx:left + width / 2, cy:top + height / 2, rx:width / 2, ry:height / 2});
}

function drawPhotoPoints(viewport, points, interactive = false) {
  const layer = viewport.querySelector('.photo-evidence-layer');
  layer.replaceChildren();
  layer.hidden = !points.length;
  if (!points.length) return;

  const shapes = document.createElementNS(photoSvgNamespace, 'svg');
  shapes.setAttribute('viewBox', '0 0 100 100');
  shapes.setAttribute('preserveAspectRatio', 'none');
  shapes.setAttribute('aria-hidden', 'true');
  layer.append(shapes);

  points.forEach((point, index) => {
    const [left, top] = point.bounds;
    let [pinX, pinY] = [left, top];
    if (point.outline?.length) {
      const distance = ([x, y]) => Math.hypot(x - left, y - top);
      const nearestEdge = point.outline.reduce((nearest, vertex) => distance(vertex) < distance(nearest) ? vertex : nearest);
      if (distance(nearestEdge) > 12) [pinX, pinY] = nearestEdge;
    }
    const shape = photoPointShape(point);
    shape.setAttribute('class', 'photo-evidence-outline');
    shape.setAttribute('data-point-index', index);
    shapes.append(shape);

    const pin = document.createElement(interactive ? 'button' : 'span');
    pin.className = 'photo-evidence-pin';
    pin.dataset.pointIndex = String(index);
    pin.style.left = `${pinX}%`;
    pin.style.top = `${pinY}%`;
    pin.textContent = index + 1;
    if (interactive) {
      pin.type = 'button';
      pin.setAttribute('aria-label', `观察点 ${index + 1} · ${point.name || '未命名'}`);
    }
    layer.append(pin);
  });
}

function drawPhotoDraft(layer, point, vertices) {
  layer.replaceChildren();
  if (point) layer.append(photoPointShape(point));
  if (!vertices.length) return;
  layer.append(photoShape('polyline', {points: vertices.map(pair => pair.join(',')).join(' ')}));
  for (const [x, y] of vertices) layer.append(photoShape('circle', {cx:x, cy:y, r:.7}));
}

function polygonPhotoPoint(vertices) {
  if (vertices.length < 3) return null;
  const xs = vertices.map(vertex => vertex[0]);
  const ys = vertices.map(vertex => vertex[1]);
  const area = vertices.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = vertices[(i + 1) % vertices.length];
    return sum + x * nextY - y * nextX;
  }, 0);
  if (Math.abs(area) < 4) return null;
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  return {shape:'polygon', bounds:[left, top, Math.max(...xs) - left, Math.max(...ys) - top], outline:vertices.slice()};
}

function validPhotoBounds(bounds) {
  return Array.isArray(bounds) && bounds.length === 4 && bounds.every(Number.isFinite)
    && bounds[0] >= 0 && bounds[1] >= 0 && bounds[2] > 0 && bounds[3] > 0
    && bounds[0] + bounds[2] <= 100.000001 && bounds[1] + bounds[3] <= 100.000001;
}

function cropAroundPoint(point) {
  const [left, top, width, height] = point.bounds;
  const pin = point.shape === 'point';
  const padX = pin ? Math.max(5, width * 0.28) : width * 0.06;
  const padY = pin ? Math.max(5, height * 0.28) : height * 0.06;
  const x = Math.max(left - padX, 0);
  const y = Math.max(top - padY, 0);
  return [x, y, Math.min(left + width + padX, 100) - x, Math.min(top + height + padY, 100) - y];
}

function photoPointClip(point, cropBounds) {
  if (point.outline) return `polygon(${point.outline.map(([x, y]) => `${x}% ${y}%`).join(', ')})`;
  const [left, top, width, height] = point.shape === 'point' ? cropBounds : point.bounds;
  if (point.shape === 'rectangle') return `inset(${top}% ${100 - left - width}% ${100 - top - height}% ${left}%)`;
  return `ellipse(${width / 2}% ${height / 2}% at ${left + width / 2}% ${top + height / 2}%)`;
}

function movePhotoPoint(point, dx, dy) {
  const [left, top, width, height] = point.bounds;
  dx = Math.min(Math.max(dx, -left), 100 - left - width);
  dy = Math.min(Math.max(dy, -top), 100 - top - height);
  const moved = {...point, bounds: [left + dx, top + dy, width, height]};
  if (point.outline) moved.outline = point.outline.map(([x, y]) => [x + dx, y + dy]);
  return moved;
}

function drawPointBounds(start, end) {
  const [x, y] = start;
  const [nextX, nextY] = end;
  const width = Math.abs(x - nextX);
  const height = Math.abs(y - nextY);
  if (width < 1 && height < 1) return [Math.min(Math.max(x - 5, 0), 90), Math.min(Math.max(y - 5, 0), 90), 10, 10];
  const left = Math.min(Math.min(x, nextX), 96);
  const top = Math.min(Math.min(y, nextY), 96);
  return [left, top, Math.max(4, width), Math.max(4, height)];
}
