// Hiệu ứng bong bóng bay lên mỗi khi bấm chuột hoặc chạm màn hình
export function initBubbles() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const layer = document.createElement('div');
  layer.className = 'bubble-layer';
  layer.setAttribute('aria-hidden', 'true');
  document.body.appendChild(layer);

  document.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const count = 9;
    for (let i = 0; i < count; i++) {
      const b = document.createElement('span');
      const size = 8 + ((i * 9) % 20);
      const angle = i * (360 / count) + (Math.random() * 16 - 8);
      b.className = 'bubble';
      b.style.left = e.clientX + 'px';
      b.style.top = e.clientY + 'px';
      b.style.setProperty('--size', size + 'px');
      b.style.setProperty('--angle', angle + 'deg');
      b.addEventListener('animationend', () => b.remove(), { once: true });
      layer.appendChild(b);
    }
  }, { passive: true });
}
