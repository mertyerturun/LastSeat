// Piko is modeled in local coordinates. The head, ears, arms and feet rotate at their joints.
import {
  Scene,
  OrthographicCamera,
  WebGLRenderer,
  Mesh,
  Group,
  MeshStandardMaterial,
  MeshBasicMaterial,
  SphereGeometry,
  ConeGeometry,
  TorusGeometry,
  DirectionalLight,
  HemisphereLight,
} from './vendor/three.js';

export function orbit(button, motion) {
  const canvas = button.querySelector('canvas');
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!gl) return;
  const renderer = new WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true });
  renderer.setSize(420, 420, false);
  const scene = new Scene(),
    camera = new OrthographicCamera(-2.4, 2.4, 2.4, -2.4, 0.1, 30);
  camera.position.z = 10;
  scene.add(new HemisphereLight(0xfff5ef, 0x676cbe, 1.7));
  function light(color, power, x, y, z) {
    const l = new DirectionalLight(color, power);
    l.position.set(x, y, z);
    scene.add(l);
  }
  light(0xffead1, 2.6, 3, 5, 4);
  light(0xff9966, 4, 3, 1, -3);
  light(0xb1d5ff, 1.6, -4, 2, 0);
  const paint = (color, roughness = 0.42) => new MeshStandardMaterial({ color, roughness });
  const glow = (color) => new MeshBasicMaterial({ color });
  const white = paint(0xfff6de),
    navy = paint(0x233052),
    coral = paint(0xff4c19),
    ink = paint(0x071332, 0.19);
  const cyan = glow(0x78ffff),
    pink = glow(0xff9988),
    shine = glow(0xffeb9d);
  function add(parent, part, x, y, z) {
    part.position.set(x, y, z);
    parent.add(part);
    return part;
  }
  const joint = (parent, x, y, z) => add(parent, new Group(), x, y, z);
  const sphere = new SphereGeometry(1, 32, 22);
  function oval(parent, mat, x, y, z, w, h, d) {
    const m = add(parent, new Mesh(sphere, mat), x, y, z);
    m.scale.set(w, h, d);
    return m;
  }
  const body = joint(scene, 0, 0, 0);
  const head = joint(body, 0, 0.61, 0);
  oval(body, navy, 0, -0.45, -0.38, 0.79, 0.73, 0.36);
  oval(body, white, 0, -0.57, 0, 0.64, 0.77, 0.53);
  oval(body, coral, 0, -0.24, 0, 0.7, 0.29, 0.59);
  oval(body, navy, 0, -0.69, 0.46, 0.31, 0.225, 0.085);
  oval(body, cyan, -0.12, -0.66, 0.54, 0.055, 0.055, 0.035);
  oval(body, pink, 0.09, -0.66, 0.54, 0.09, 0.038, 0.025);
  oval(head, white, 0, 0, 0, 1.15, 0.95, 0.94);
  oval(head, navy, 0, -0.07, 0.54, 1.04, 0.752, 0.58);
  oval(head, ink, 0, -0.07, 0.625, 0.97, 0.69, 0.55);
  const eyes = [],
    arms = [],
    boots = [];
  for (const side of [-1, 1]) {
    const ear = joint(head, 0.69 * side, 0.72, 0);
    ear.rotation.z = -side * 0.35;
    add(ear, new Mesh(new ConeGeometry(0.35, 0.72, 24), white), 0, 0.085, 0);
    add(ear, new Mesh(new ConeGeometry(0.195, 0.41, 24), coral), 0, 0.08, 0.144);
    oval(head, navy, side * 1.04, -0.045, 0, 0.25, 0.47, 0.49);
    oval(head, coral, side * 1.12, -0.045, 0, 0.225, 0.375, 0.39);
    eyes.push(oval(head, cyan, side * 0.37, -0.04, 1.14, 0.081, 0.155, 0.05));
    oval(head, pink, side * 0.55, -0.235, 1.055, 0.102, 0.043, 0.034);
    const arm = joint(body, side * 0.52, -0.43, 0);
    arms.push(arm);
    oval(arm, white, 0, -0.335, 0, 0.23, 0.41, 0.245);
    oval(arm, navy, 0, -0.605, 0, 0.223, 0.12, 0.216);
    oval(arm, coral, 0, -0.825, 0, 0.227, 0.246, 0.225);
    oval(arm, coral, side * 0.165, -0.768, 0.07, 0.111, 0.135, 0.118);
    const leg = joint(body, side * 0.305, -1.05, 0);
    boots.push(leg);
    oval(leg, white, 0, -0.23, 0, 0.265, 0.39, 0.28);
    oval(leg, navy, 0, -0.46, 0.08, 0.29, 0.25, 0.38);
    oval(leg, coral, 0, -0.572, 0.08, 0.28, 0.165, 0.374);
  }
  const smile = add(
    head,
    new Mesh(new TorusGeometry(0.125, 0.026, 10, 24, Math.PI), cyan),
    0,
    -0.145,
    1.175,
  );
  smile.rotation.z = Math.PI;
  oval(head, glow(0x8797c4), -0.52, 0.348, 0.984, 0.148, 0.032, 0.027).rotation.z = 0.52;
  const stars = [];
  for (const [x, y, size] of [
    [-1.67, 0.95, 0.145],
    [1.89, 1, 0.11],
    [-1.87, -0.73, 0.09],
    [1.48, -1.32, 0.145],
  ]) {
    const star = joint(scene, x, y, 0);
    oval(star, shine, 0, 0, 0, 0.027, size, 0.025);
    oval(star, shine, 0, 0, 0, size, 0.026, 0.025);
    stars.push(star);
  }
  let turn = -10,
    t = 0,
    last = 0,
    dx = 0,
    dy = 0,
    frame = 0,
    visible = true;
  function tick(now) {
    frame = 0;
    if (!visible || document.hidden) return;
    if (now - last < 32 && motion()) {
      frame = requestAnimationFrame(tick);
      return;
    }
    if (motion()) t += Math.min((now - last) / 1000, 0.07);
    last = now;
    const spin = motion() ? Math.min(1, (t - turn) / 1.12) : 1;
    body.position.y = 0.018 + 0.12 * Math.sin(t * 1.8) + 0.21 * Math.sin(spin * Math.PI);
    body.rotation.z = 0.215 + 0.075 * Math.cos(t * 1.5);
    body.rotation.y = -0.22 + Math.PI * 2 * (spin * spin * (3 - 2 * spin));
    head.rotation.y += (dx * 0.42 - head.rotation.y) * 0.12;
    head.rotation.x += (dy * 0.35 - head.rotation.x) * 0.12;
    for (const eye of eyes)
      eye.scale.y = 0.15 * Math.min(1, 0.09 + Math.abs(((t + 1.4) % 4) - 2) * 10);
    arms[0].rotation.z = -0.8 + 0.19 * Math.sin(t * 2.6);
    arms[1].rotation.z = 1.94 + 0.27 * Math.cos(t * 5.2);
    boots[0].rotation.z = -0.48 + 0.17 * Math.cos(t * 2);
    boots[1].rotation.z = 0.37 + 0.16 * Math.sin(t * 2);
    stars.forEach((s, i) => s.scale.setScalar(0.84 + 0.28 * Math.sin(i + t * 3)));
    renderer.render(scene, camera);
    button.classList.add('ready');
    if (motion()) frame = requestAnimationFrame(tick);
  }
  function update() {
    if (!frame) frame = requestAnimationFrame(tick);
  }
  button.addEventListener('click', () => {
    turn = t;
    update();
  });
  document.addEventListener(
    'pointermove',
    (e) => {
      if (!motion() || !visible) return;
      const r = button.getBoundingClientRect();
      dx = Math.tanh((e.clientX - r.x - r.width / 2) / 290);
      dy = Math.tanh((e.clientY - r.y - r.height / 2) / 390);
    },
    { passive: true },
  );
  document.addEventListener('visibilitychange', update);
  window.addEventListener('motionchange', update);
  window.addEventListener('celebrate', () => {
    turn = t;
    update();
  });
  canvas.addEventListener('webglcontextlost', () => button.classList.remove('ready'));
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  }).observe(button);
  update();
}
