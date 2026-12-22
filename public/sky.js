// Draw an original panoramic landscape at the banner's actual aspect ratio.
export function landscape(canvas) {
  const ctx = canvas.getContext('2d');
  function paint() {
    const w = (canvas.width = Math.round(canvas.clientWidth * 2)),
      h = (canvas.height = canvas.clientHeight * 2);
    if (!w || !h) return;
    let seed = 37;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const x = w * (w / h < 2.4 ? 0.77 : 0.705),
      y = h * 0.54;
    const rect = (fill) => {
      ctx.fillStyle = fill;
      ctx.fillRect(0, 0, w, h);
    };
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    ['#13284c', '#535887', '#d87c79', '#ffb16a', '#422f55'].forEach((c, i) =>
      sky.addColorStop(i / 4, c),
    );
    rect(sky);
    let glow = ctx.createRadialGradient(x, y, 0, x, y, h * 0.93);
    glow.addColorStop(0, '#ffe094');
    glow.addColorStop(0.32, '#ff8b45b0');
    glow.addColorStop(1, '#ff717100');
    rect(glow);
    for (let i = 0; i < w / 6; i++) {
      ctx.fillStyle = 'rgba(255,255,255,' + random() * 0.65 + ')';
      ctx.fillRect(random() * w, random() * h * 0.5, random() * 2 + 1, 1.6);
    }
    ctx.beginPath();
    ctx.arc(x, y, h * 0.305, 0, Math.PI * 2);
    const sun = ctx.createLinearGradient(0, y - h * 0.31, 0, y + h * 0.25);
    sun.addColorStop(0, '#fff5c0');
    sun.addColorStop(1, '#ff9c5f');
    ctx.fillStyle = sun;
    ctx.fill();
    for (let i = 0; i < 65; i++) {
      ctx.fillStyle = random() < 0.6 ? '#ffd7aa35' : '#f387743d';
      ctx.fillRect(random() * w, (0.32 + random() * 0.34) * h, random() * h * 0.76, random() * 4);
    }
    function ridge(layer, c) {
      let rough = 0;
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let i = 0; i <= w + 2; i += 2) {
        rough = 0.94 * rough + (random() - 0.5) * h * 0.013;
        const d = (i - x) / h;
        const top =
          h *
            (0.64 +
              layer * 0.111 -
              Math.min(Math.abs(d), 1.6) * 0.28 +
              0.055 * Math.sin(d * 8 + layer * 3) +
              0.028 * Math.cos(d * 21 + layer) +
              0.018 * Math.sin(d * 46 + layer)) +
          rough;
        ctx.lineTo(i, top);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    }
    ridge(0, '#a65862');
    ridge(1, '#713e59');
    ridge(2, '#3d304f');
    // A strip of water catches the sunset between the near cliffs.
    ctx.fillStyle = '#7b5168';
    ctx.fillRect(0, h * 0.78, w, h * 0.22);
    for (let i = 0; i < 600; i++) {
      let px = (random() - 0.5) * h * 1.55;
      ctx.fillStyle = Math.abs(px) < random() * h * 0.24 ? '#ffbe7fa0' : '#ed919447';
      ctx.fillRect(x + px, h * (0.78 + random() * 0.22), random() * h * 0.16, 2);
    }
    ridge(3, '#23233f');
    ridge(4, '#101628');
    // Tiny spacecraft and its contrails.
    ctx.save();
    ctx.translate(x + 0.035 * h, y - 0.08 * h);
    ctx.rotate(-0.36);
    ctx.fillStyle = '#372945';
    ctx.beginPath();
    ctx.moveTo(0.08 * h, 0);
    ctx.lineTo(-0.055 * h, -0.018 * h);
    ctx.lineTo(-0.023 * h, 0);
    ctx.lineTo(-0.055 * h, 0.027 * h);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff4d5a6';
    ctx.fillRect(-0.61 * h, 0, 0.55 * h, 2);
    ctx.fillRect(-0.38 * h, 5, 0.32 * h, 1);
    ctx.restore();
    const pixels = ctx.getImageData(0, 0, w, h);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const v = (random() - 0.5) * 20;
      for (let j = 0; j < 3; j++) pixels.data[i + j] += v;
    }
    ctx.putImageData(pixels, 0, 0);
  }
  new ResizeObserver(paint).observe(canvas);
}
