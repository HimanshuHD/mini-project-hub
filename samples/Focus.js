import { createApp, h, ref } from "vue";
document.head.appendChild(document.createElement("style")).textContent = `
body{display:grid;place-items:center;min-height:100dvh;background:radial-gradient(ellipse at 50% 120%,#95e2ac,transparent 70%),linear-gradient(145deg,#ccebd5,#8dc6a3);color:#153e34}
#app{text-align:center}
b {font-size:min(3.3vw,5.8vh);letter-spacing:.23em;font-weight:650}
section{display:flex;align-items:center;gap:.1em;font-size:min(18vw,31vh);font-weight:560;letter-spacing:-.06em;line-height:1.18;margin:.16em 0 .23em}
span{padding:0 .16em .06em .1em;background:linear-gradient(#193c33 49%,#0b2c24 49%,#0b2c24 51%,#20493d 51%);color:#e5ffe3;border-radius:.13em;box-shadow:0 .07em .09em #194e343b}
button{border:none;background:#154436;color:#edfff0;border-radius:9em;padding:.6em 1.4em;font-weight:bold;font-size:min(3.6vw,6vh);margin:0 .3em}button+button{background:#ffffff61;color:#153e34}
`;
createApp({
  setup() {
    const seconds = ref(1500),
      playing = ref(false);
    let until;
    function toggle() {
      if (!seconds.value) seconds.value = 1500;
      until = Date.now() + seconds.value * 1000;
      playing.value = !playing.value;
    }
    setInterval(() => {
      if (playing.value) {
        seconds.value = Math.max(0, Math.ceil((until - Date.now()) / 1000));
        if (!seconds.value) playing.value = false;
      }
    }, 100);
    const tile = (n) => h("span", String(n).padStart(2, "0"));
    return () => [
      h("b", seconds.value ? "FOCUS SESSION" : "TIME FOR A BREAK"),
      h("section", [
        tile(Math.floor(seconds.value / 60)),
        ":",
        tile(seconds.value % 60),
      ]),
      h("button", { onClick: toggle }, playing.value ? "Pause" : "Start"),
      h(
        "button",
        {
          onClick: () => {
            playing.value = false;
            seconds.value = 1500;
          },
        },
        "Reset",
      ),
    ];
  },
}).mount("#app");
