function initDesktopPreviewNavigation({ panel, canvas, zoom, setZoom, canPan, canRotate, rotate, onPan }){
  const desktop = window.matchMedia('(min-width: 769px) and (hover: hover) and (pointer: fine)');
  const pan = { x: 0, y: 0 };
  let drag = null, suppressClick = false;
  let preciseZoom = +zoom.value, lastZoom = zoom.value;
  const tools = document.createElement('div');
  tools.className = 'desktop-preview-tools';
  const hint = document.createElement('span');
  hint.textContent = 'Drag: rotate 3D · Shift + drag: move';
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'btn95';
  reset.textContent = 'Reset view';
  tools.append(hint, reset);
  panel.append(tools);

  const paintPan = () => {
    if(onPan) onPan(pan);
    else canvas.style.translate = pan.x + 'px ' + pan.y + 'px';
  };
  const resetPan = () => { pan.x = pan.y = 0; paintPan(); };
  const applyZoom = value => {
    preciseZoom = Math.max(+zoom.min, Math.min(+zoom.max, value));
    zoom.value = Math.round(preciseZoom);
    lastZoom = zoom.value;
    setZoom(+zoom.value);
  };
  zoom.addEventListener('input', () => { preciseZoom = +zoom.value; lastZoom = zoom.value; });
  const inPreview = e => e.target === canvas || e.target === panel;
  const endDrag = () => {
    if(!drag) return;
    const id = drag.id;
    drag = null;
    panel.classList.remove('preview-grabbing');
    if(panel.hasPointerCapture(id)) panel.releasePointerCapture(id);
  };
  const syncTools = () => { tools.hidden = !desktop.matches || !canRotate(); };
  const syncDesktop = () => {
    endDrag();
    panel.classList.toggle('desktop-preview-navigation', desktop.matches);
    syncTools();
    if(!desktop.matches) resetPan();
  };
  desktop.addEventListener('change', syncDesktop);
  syncDesktop();
  reset.addEventListener('click', () => { resetPan(); applyZoom(+zoom.defaultValue); });

  panel.addEventListener('wheel', e => {
    if(!desktop.matches || !inPreview(e)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const pixels = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? panel.clientHeight : 1);
    if(zoom.value !== lastZoom) preciseZoom = +zoom.value;
    applyZoom(preciseZoom * Math.exp(pixels * (e.ctrlKey ? -0.01 : 0.002)));
  }, { capture: true, passive: false });
  panel.addEventListener('pointerdown', e => {
    suppressClick = false;
    if(!desktop.matches || e.pointerType !== 'mouse' || e.button !== 0 || !inPreview(e) || !canPan(e)) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, rotationX: 0, rotationY: 0 };
    panel.classList.add('preview-grabbing');
    e.stopImmediatePropagation();
  }, true);
  panel.addEventListener('pointermove', e => {
    if(!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if(!drag.moved && Math.hypot(dx, dy) < 3) return;
    if(!drag.moved) panel.setPointerCapture(e.pointerId);
    drag.moved = true;
    suppressClick = true;
    drag.x = e.clientX; drag.y = e.clientY;
    if(!e.shiftKey && canRotate()){
      // Keep sub-step motion instead of losing it to the integer rotation sliders.
      drag.rotationX += dx; drag.rotationY += dy;
      const h = Math.trunc(drag.rotationX / 3), v = Math.trunc(drag.rotationY / 3);
      drag.rotationX -= h * 3; drag.rotationY -= v * 3;
      if(h || v){
        rotate(h, -v);
        hint.hidden = true;
      }
    } else { pan.x += dx; pan.y += dy; paintPan(); }
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  const finish = e => {
    if(!drag || drag.id !== e.pointerId) return;
    endDrag();
    e.stopImmediatePropagation();
  };
  panel.addEventListener('pointerup', finish, true);
  panel.addEventListener('pointercancel', finish, true);
  panel.addEventListener('lostpointercapture', endDrag);
  panel.addEventListener('pointerleave', () => { if(drag && !drag.moved) endDrag(); });
  window.addEventListener('blur', endDrag);
  panel.addEventListener('click', e => {
    if(!suppressClick || !inPreview(e)) return;
    suppressClick = false;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  return { pan, reset: resetPan, syncTools };
}
