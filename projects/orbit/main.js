const canvas = document.body.appendChild(document.createElement("canvas"));
const ctx = canvas.getContext("2d");
canvas.setAttribute("aria-label", "Click to change the orbit pattern");
let pattern = 0,
  phase = 0.3;
function draw() {
  const w = canvas.width,
    h = canvas.height;
  ctx.fillStyle = "#0b0824";
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  const size = Math.min(w * 0.28, h * 0.4);
  ctx.scale(size, size);
  ctx.rotate(-0.34);
  ctx.globalCompositeOperation = "lighter";
  const colors = ctx.createLinearGradient(-1, -0.5, 1, 0.5);
  colors.addColorStop(0, "#2365fe");
  colors.addColorStop(0.33, "#805bff");
  colors.addColorStop(0.72, "#b541fc");
  colors.addColorStop(1, "#fa68c7");
  ctx.strokeStyle = colors;
  for (let i = 0; i < 136; i++) {
    let a = (i * Math.PI) / 68,
      p = a * (3 + pattern) + phase;
    ctx.beginPath();
    ctx.ellipse(
      Math.cos(a) * 0.82,
      Math.sin(a) * 0.54,
      0.53 + 0.11 * Math.cos(p),
      0.25 + 0.16 * Math.sin(p),
      p * 0.64 + a,
      0,
      Math.PI * 2,
    );
    ctx.lineWidth = 0.006;
    ctx.globalAlpha = 0.55;
    ctx.stroke();
    ctx.lineWidth = 0.06;
    ctx.globalAlpha = 0.038;
    ctx.stroke();
  }
  ctx.restore();
}
onresize = () => {
  canvas.width = innerWidth * 1.6;
  canvas.height = innerHeight * 1.6;
  draw();
};
onresize();
canvas.onclick = () => {
  pattern = (pattern + 1) % 4;
  draw();
};
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
  let last = 0;
  function frame(t) {
    if (t - last > 50) {
      phase += 0.012;
      draw();
      last = t;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
