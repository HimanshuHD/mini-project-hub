// Seeded layers of mountains reflected on a lake. Move the sun with the pointer.
const canvas = document.body.appendChild(document.createElement("canvas"));
canvas.setAttribute("aria-label", "Move the pointer to change the sunset");
const ctx = canvas.getContext("2d");
let x = 0.62,
  y = 0.4;
function draw() {
  let seed = 22;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const w = (canvas.width = Math.min(2200, innerWidth * 2)),
    h = (canvas.height = Math.round((w * innerHeight) / innerWidth));
  const horizon = h * 0.72;
  const gradient = ctx.createLinearGradient(0, 0, 0, h);
  ["#7e384e", "#f26948", "#ffac54", "#ffdb8a", "#ef7445", "#321e36"].forEach(
    (c, i) => gradient.addColorStop([0, 0.32, 0.54, 0.72, 0.82, 1][i], c),
  );
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);
  ctx.shadowBlur = w * 0.085;
  ctx.shadowColor = "#ffeb8c";
  ctx.fillStyle = "#fff3b3";
  ctx.beginPath();
  ctx.arc(w * x, h * y, Math.min(w * 0.167, h * 0.236), 0, 7);
  ctx.fill();
  ctx.shadowBlur = 0;
  for (let i = 0; i < 35; i++) {
    ctx.fillStyle = "rgba(255,220,166,.13)";
    ctx.fillRect(
      random() * w,
      random() * h * 0.6,
      random() * w * 0.3,
      0.4 + random() * h * 0.004,
    );
  }
  const colors = [
    "#e88349",
    "#d05d39",
    "#a9423c",
    "#783245",
    "#4e273c",
    "#291d35",
    "#19192d",
  ];
  colors.forEach((color, i) => {
    ctx.beginPath();
    let n = 0;
    for (let j = 0; j <= w; j++) {
      let t = j / w;
      n = n * 0.976 + (random() - 0.5) * 0.009;
      let z =
        0.49 +
        i * 0.055 -
        Math.abs(t - 0.57) * 0.45 +
        Math.sin(t * 11 + i * 1.7) * 0.075 +
        Math.sin(t * 24 + i * 2) * 0.03 +
        Math.sin(t * 57 + i) * 0.009 +
        n;
      if (i > 3) z -= Math.pow(Math.abs(t - 0.56) * 1.7, 3) * 0.22;
      ctx.lineTo(j, Math.min(horizon, z * h));
    }
    ctx.lineTo(w, horizon);
    ctx.lineTo(0, horizon);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  });
  const img = ctx.getImageData(0, 0, w, horizon);
  const strip = document.createElement("canvas");
  strip.width = w;
  strip.height = horizon;
  strip.getContext("2d").putImageData(img, 0, 0);
  for (let j = 0; j < h - horizon; j++) {
    const amt = j / (h - horizon);
    ctx.globalAlpha = 0.83 - random() * 0.16;
    ctx.drawImage(
      strip,
      0,
      Math.max(0, horizon - 2 - j * 1.6),
      w,
      1,
      (random() - 0.5) * w * (0.01 + 0.06 * amt),
      horizon + j,
      w,
      1.6,
    );
    ctx.fillStyle = random() > 0.5 ? "#ffe49b" : "#ffb767";
    ctx.fillRect(
      w * x + (random() - 0.5) * w * 0.24,
      horizon + j,
      random() * w * 0.07,
      1,
    );
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 6; i++) {
    let a = w * (0.24 + random() * 0.19),
      b = h * (0.2 + random() * 0.12),
      s = w * (0.006 + random() * 0.006);
    ctx.strokeStyle = "#412439";
    ctx.lineWidth = w * 0.002;
    ctx.beginPath();
    ctx.moveTo(a - s, b - s * 0.45);
    ctx.quadraticCurveTo(a - s * 0.3, b - s * 0.4, a, b);
    ctx.quadraticCurveTo(a + s * 0.3, b - s * 0.66, a + s, b - s * 0.7);
    ctx.stroke();
  }
  const pixels = ctx.getImageData(0, 0, w, h);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const delta = (random() - 0.5) * 17;
    for (let j = 0; j < 3; j++) pixels.data[i + j] += delta;
  }
  ctx.putImageData(pixels, 0, 0);
}
let raf;
onpointermove = (e) => {
  x = e.clientX / innerWidth;
  y = Math.min(0.68, e.clientY / innerHeight);
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(draw);
};
onresize = draw;
draw();
