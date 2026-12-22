import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const pi = Math.PI,
  tau = pi * 2;
type Point = [number, number, number];
const paint = (color: number, metalness = 0, roughness = 0.55) =>
  new T.MeshStandardMaterial({ color, metalness, roughness, side: T.DoubleSide });
const lit = (color: number) => new T.MeshBasicMaterial({ color, side: T.DoubleSide });

// Batch the static pieces by finish. Surface coordinates are in model space.
function workshop(root: T.Group) {
  const batches = new Map<T.Material, T.BufferGeometry[]>();
  function piece(g: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0) {
    g.translate(x, y, z);
    const list = batches.get(m) ?? [];
    list.push(g.index ? g.toNonIndexed() : g);
    batches.set(m, list);
  }
  function block(
    m: T.Material,
    x: number,
    y: number,
    z: number,
    l: number,
    h: number,
    w: number,
    r = 0.01,
  ) {
    piece(new RoundedBoxGeometry(l, h, w, 1, r), m, x, y, z);
  }
  function cable(m: T.Material, r: number, ...points: Point[]) {
    const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    piece(new T.TubeGeometry(path, points.length === 2 ? 1 : points.length * 3, r, 6, false), m);
  }
  function sheet(m: T.Material, a: number, b: number, point: (u: number, v: number) => Point) {
    const g = new T.PlaneGeometry(1, 1, a, b);
    for (let i = 0; i <= a; i++)
      for (let j = 0; j <= b; j++)
        g.attributes.position.setXYZ(j * (a + 1) + i, ...point(i / a, j / b));
    g.computeVertexNormals();
    piece(g, m);
  }
  function finish() {
    for (const [m, gs] of batches) {
      const mesh = new T.Mesh(mergeGeometries(gs), m);
      root.add(mesh);
      for (const g of gs) g.dispose();
    }
  }
  return { piece, block, cable, sheet, finish };
}
function glowMap() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const p = c.getContext('2d')!,
    g = p.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'white');
  g.addColorStop(0.32, '#ffffff80');
  g.addColorStop(1, '#ffffff00');
  p.fillStyle = g;
  p.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(c);
}
function coupe(root: T.Group, glow: T.Texture) {
  const { piece, block, sheet, cable, finish } = workshop(root);
  const body = paint(0x49798d, 0.91, 0.123),
    glass = paint(0x1f4355, 0.77, 0.08),
    rubber = paint(0x090912, 0.11, 0.59),
    trim = paint(0x191827, 0.6, 0.26),
    chrome = paint(0xc5d6dc, 0.92, 0.19),
    red = lit(0xff1338),
    ice = lit(0xadffff);
  const shadow = new T.Mesh(
    new T.PlaneGeometry(7.1, 3.8),
    new T.MeshBasicMaterial({
      color: 0x010413,
      map: glow,
      transparent: true,
      opacity: 0.99,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -pi / 2;
  root.add(shadow);
  for (const x of [-1.42, 0, 1.42]) {
    const contact = shadow.clone();
    contact.position.set(x, 0.002, 0);
    contact.scale.set(0.51, 1.19, 1);
    root.add(contact);
    for (const sign of [-1, 1]) {
      const patch = shadow.clone();
      patch.position.set(x, 0.004, sign * 0.94);
      patch.scale.set(0.225, 0.27, 1);
      root.add(patch);
    }
  }
  block(trim, 0, 0.32, 0, 4.36, 0.36, 1.73, 0.1);
  // Swept wedge with flared quarter panels and recesses for the four wheels.
  const profile = (u: number) => {
    const x = u * 4.58 - 2.29,
      arch = Math.abs(x) - 1.42;
    const w = 0.986 + 0.056 * Math.cos(arch * 3) - 0.12 * Math.pow(Math.abs(x / 2.29), 9);
    const y =
      0.56 + 0.33 * u + 0.13 * Math.exp(-((x + 1.36) ** 2) / 0.32) + 0.035 * Math.cos(arch * 4);
    const s = Math.abs(arch) < 0.456 ? 0.395 + Math.sqrt(0.456 ** 2 - arch ** 2) : 0.155;
    return { x, w, y: Math.max(y, s + 0.045), s };
  };
  for (const sign of [-1, 1]) {
    sheet(body, 160, 8, (u, v) => {
      const { x, w, y } = profile(u);
      return [x, y + 0.04 - 0.055 * v ** 6, sign * w * v];
    });
    sheet(body, 160, 12, (u, v) => {
      const { x, w, y, s } = profile(u);
      return [x, y - 0.015 - (y - 0.015 - s) * v, sign * (w + 0.036 * Math.sin(v * 5) - v * 0.026)];
    });
    block(trim, 0, 0.155, sign * 0.99, 1.93, 0.086, 0.115);
    block(chrome, 0, 0.193, sign * 1.047, 1.86, 0.018, 0.016);
    block(ice, -2.28, 0.5, sign * 0.62, 0.042, 0.045, 0.465);
    block(trim, 0.61, 0.695, sign * 0.997, 0.23, 0.033, 0.039);
    cable(trim, 0.024, [-0.89, 0.83, sign * 0.83], [-0.86, 0.91, sign * 1.09]);
    block(body, -0.86, 0.955, sign * 1.11, 0.203, 0.117, 0.22, 0.045);
    for (const end of [-1, 1]) {
      const x = end * 1.42,
        z = sign * 0.933;
      const cylinder = (m: T.Material, r: number, d: number, offset: number) =>
        piece(new T.CylinderGeometry(r, r, d, 48).rotateX(pi / 2), m, x, 0.404, z + sign * offset);
      const ring = (m: T.Material, r: number, d: number, offset: number) =>
        piece(new T.TorusGeometry(r, d, 8, 56), m, x, 0.404, z + sign * offset);
      cylinder(rubber, 0.393, 0.279, 0);
      ring(rubber, 0.35, 0.053, 0.095);
      cylinder(trim, 0.316, 0.026, 0.145);
      ring(chrome, 0.303, 0.014, 0.168);
      ring(body, 0.271, 0.011, 0.168);
      cylinder(chrome, 0.078, 0.04, 0.17);
      for (let j = 0; j < 10; j++) {
        const angle = (j * tau) / 10;
        piece(
          new T.BoxGeometry(0.045, 0.24, 0.025).translate(0, 0.176, 0).rotateZ(angle),
          chrome,
          x,
          0.404,
          z + sign * 0.17,
        );
      }
      cylinder(trim, 0.051, 0.025, 0.201);
    }
  }
  // Tinted wraparound canopy, pillars and louvered rear glass.
  const canopy: Point[] = [
    [-1.32, 0.828, 0.864],
    [-0.42, 1.297, 0.715],
    [0.48, 1.31, 0.71],
    [1.72, 0.957, 0.855],
  ];
  for (let i = 0; i < 3; i++) {
    const [x, y, z] = canopy[i],
      [x2, y2, z2] = canopy[i + 1];
    sheet(i === 1 ? body : glass, 6, 18, (u, v) => [
      x + (x2 - x) * u,
      y + (y2 - y) * u + 0.049 * Math.sin(v * pi),
      (z + (z2 - z) * u) * (2 * v - 1),
    ]);
    for (const sign of [-1, 1]) {
      sheet(glass, 8, 6, (u, v) => [
        x + (x2 - x) * u,
        (y + (y2 - y) * u) * (1 - v) + (0.704 + (0.13 * (i + u)) / 3) * v,
        sign * ((z + (z2 - z) * u) * (1 - v) + v * 0.89),
      ]);
      cable(body, 0.032, [x, y, z * sign], [x2, y2, z2 * sign]);
      if (i) cable(body, 0.041, [x, y, z * sign], [x + 0.06, 0.765, 0.9 * sign]);
    }
  }
  for (let i = 0; i < 8; i++)
    block(trim, 0.64 + i * 0.138, 1.309 - i * 0.039, 0, 0.11, 0.035, 1.45 + i * 0.029);
  for (const s of [-1, 1]) {
    cable(body, 0.049, [0.48, 1.31, s * 0.71], [1.72, 0.957, s * 0.855]);
    cable(
      chrome,
      0.009,
      [-1.24, 0.855, s * 0.861],
      [-0.42, 1.317, s * 0.727],
      [0.48, 1.33, s * 0.71],
      [1.72, 0.98, s * 0.855],
    );
    for (let j = 0; j < 5; j++) block(trim, 0.71 + j * 0.044, 0.53, s * 1.022, 0.025, 0.163, 0.039);
  }
  block(body, 2.23, 0.568, 0, 0.17, 0.705, 1.89, 0.077);
  block(trim, 2.318, 0.69, 0, 0.04, 0.24, 1.84);
  block(red, 2.35, 0.702, 0, 0.035, 0.077, 1.85);
  block(lit(0xffdfd6), 2.37, 0.704, 0, 0.01, 0.022, 1.81);
  block(trim, 2.236, 0.932, 0, 0.15, 0.044, 1.97);
  block(trim, 2.317, 0.278, 0, 0.078, 0.22, 1.72);
  block(rubber, 2.323, 0.44, 0, 0.044, 0.157, 0.51);
  for (let i = -3; i <= 3; i++) block(chrome, 2.349, 0.44, i * 0.049, 0.01, 0.055, 0.017);
  for (let i = -3; i <= 3; i++) block(rubber, 2.35, 0.205, i * 0.153, 0.18, 0.174, 0.027);
  for (const sign of [-1, 1])
    for (const z of [0.59, 0.775]) {
      piece(
        new T.CylinderGeometry(0.079, 0.079, 0.175, 24).rotateZ(pi / 2),
        chrome,
        2.34,
        0.31,
        z * sign,
      );
      piece(new T.CircleGeometry(0.066, 24).rotateY(pi / 2), rubber, 2.429, 0.31, z * sign);
    }
  const halo = new T.Mesh(
    new T.PlaneGeometry(3.2, 0.6),
    new T.MeshBasicMaterial({
      color: 0xff001b,
      map: glow,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  halo.rotation.y = pi / 2;
  halo.position.set(2.39, 0.7, 0);
  root.add(halo);
  block(body, -2.249, 0.365, 0, 0.1, 0.4, 1.78, 0.04);
  finish();
}

function airship(root: T.Group) {
  const { piece, block, sheet, cable, finish } = workshop(root);
  const gold = paint(0xe19935, 0.48, 0.33),
    wood = paint(0x78371d),
    oak = paint(0xb55c25),
    rope = paint(0x40222a),
    silk = paint(0xffe6af),
    scarlet = paint(0xd42e16),
    windowLight = lit(0xffdb77);
  // Inflated gores with stitched seams, tapered toward the suspension ring.
  const envelope = (angle: number, v: number): Point => {
    const t = 0.03 + v * 2.87;
    const r = Math.sin(t) * (1.32 + 0.176 * Math.cos(t)) * (1 + 0.028 * Math.sin(10 * angle) ** 2);
    return [Math.cos(angle) * r, 1.07 + Math.cos(t) * 1.39, Math.sin(angle) * r];
  };
  for (let i = 0; i < 20; i++) {
    const a = (i * tau) / 20;
    sheet(i % 2 ? silk : scarlet, 8, 28, (u, v) => envelope(a + (u * tau) / 20, v));
    cable(rope, 0.007, ...Array.from({ length: 17 }, (_, j) => envelope(a, j / 16)));
    if (i % 2 === 0) {
      const bottom: Point = [Math.cos(a) * 1.43, -1.31, 0.49 * Math.sin(a)];
      cable(rope, 0.011, envelope(a, 0.77), bottom);
      cable(gold, 0.01, envelope(a, 0.93), bottom);
    }
  }
  for (const v of [0.12, 0.64, 0.88, 1]) {
    const [r, y] = envelope(0, v);
    piece(new T.TorusGeometry(r * 1.02, 0.021, 6, 80).rotateX(pi / 2), gold, 0, y);
  }
  const hull = (u: number, v: number, s: number): Point => {
    const x = u * 2 - 1;
    return [
      x * (1.92 - 0.55 * v),
      -1.39 + 0.26 * x ** 4 - 0.78 * v,
      s * 0.596 * Math.pow(1 - x * x, 0.62) * (1 - 0.86 * v ** 2),
    ];
  };
  for (const sign of [-1, 1]) {
    for (let j = 0; j < 8; j++)
      sheet(j % 2 ? wood : oak, 42, 3, (u, v) => hull(u, (j + v) / 8, sign));
    for (const v of [0, 0.16, 0.47, 0.84])
      cable(gold, 0.025, ...Array.from({ length: 27 }, (_, i) => hull(i / 26, v, sign)));
    for (let j = 2; j < 19; j++) {
      const [x, y, z] = hull(j / 20, 0, sign);
      cable(wood, 0.015, [x, y, z], [x, y + 0.145, z]);
      if (j % 2 === 0) {
        const [a, b, c] = hull(j / 20, 0.31, sign);
        piece(new T.TorusGeometry(0.061, 0.015, 6, 16), gold, a, b, c + sign * 0.012);
        piece(new T.CircleGeometry(0.053, 18), windowLight, a, b, c + sign * 0.02);
      }
    }
    cable(
      wood,
      0.022,
      ...Array.from({ length: 23 }, (_, i): Point => {
        const [x, y, z] = hull(i / 22, 0, sign);
        return [x, y + 0.145, z];
      }),
    );
  }
  sheet(wood, 36, 2, (u, v) => hull(u, 0, v * 2 - 1));
  block(wood, 1.09, -1.085, 0, 0.67, 0.43, 0.73);
  block(gold, 1.09, -0.858, 0, 0.75, 0.06, 0.82);
  for (let j = 0; j < 5; j++)
    for (const s of [-1, 1])
      block(windowLight, 0.84 + j * 0.125, -1.03, s * 0.372, 0.072, 0.137, 0.01);
  cable(wood, 0.04, [-1.45, -1.25, 0], [-2.41, -0.88, 0]);
  for (const x of [-1.39, 0, 1.36]) {
    const top = x === 0 ? -0.21 : 0.15;
    cable(wood, 0.036, [x, -1.4, 0], [x, top, 0]);
    cable(gold, 0.027, [x, top - 0.16, -0.78], [x, top - 0.16, 0.78]);
    sheet(silk, 18, 16, (u, v) => [
      x - 0.37 * Math.sin(v * pi) * (0.77 + 0.23 * Math.sin(pi * u)),
      top - 0.17 - v * (1.02 + 0.1 * Math.sin(pi * u)),
      (u - 0.5) * (1.52 - 0.37 * v),
    ]);
    for (const s of [-1, 1])
      cable(rope, 0.009, [x, top - 0.16, s * 0.76], [x + 0.25, -1.34, s * 0.42]);
  }
  cable(gold, 0.019, [0, 2.43, 0], [0, 2.82, 0]);
  for (const [x, y] of [
    [0, 2.81],
    [-1.39, 0.15],
    [1.36, 0.15],
    [-2.4, -0.88],
  ]) {
    sheet(scarlet, 18, 3, (u, v) => [
      x + u * 0.83,
      y - 0.16 * v * (1 - 0.55 * u) + 0.053 * Math.sin(u * 7),
      Math.sin(u * 8) * 0.088,
    ]);
  }
  finish();
}

export function vehicle(canvas: HTMLCanvasElement, car: boolean) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  });
  renderer.setPixelRatio(Math.min(1.6, devicePixelRatio));
  const scene = new T.Scene(),
    root = new T.Group(),
    camera = new T.PerspectiveCamera(28, 1, 0.1, 70);
  const glow = glowMap();
  const env = document.createElement('canvas');
  env.width = 1024;
  env.height = 512;
  const ctx = env.getContext('2d')!;
  ctx.fillStyle = car ? '#0e233d' : '#ffdfab';
  ctx.fillRect(0, 0, 1024, 512);
  if (car)
    for (let i = 0; i < 41; i++) {
      ctx.fillStyle = ['#1ccfff', '#f52651', '#78efff', '#e6f9ff'][i % 4];
      ctx.fillRect((i * 373) % 1024, 60 + ((i * 23) % 140), 4 + (i % 13), 125);
    }
  const map = new T.CanvasTexture(env);
  map.mapping = T.EquirectangularReflectionMapping;
  map.colorSpace = T.SRGBColorSpace;
  scene.environment = map;
  scene.environmentIntensity = car ? 1.65 : 0.28;
  const light = (color: number, power: number, x: number, y: number, z: number) => {
    const lamp = new T.DirectionalLight(color, power);
    lamp.position.set(x, y, z);
    scene.add(lamp);
  };
  light(car ? 0x52e8ff : 0xffefc9, car ? 4 : 1.15, -4, 6, 2);
  light(car ? 0xff244c : 0xffb542, car ? 3 : 4, 4, 2, -4);
  scene.add(root, new T.HemisphereLight(car ? 0x87dfff : 0xffefcd, car ? 0xbb1547 : 0xff9148, 0.7));
  if (car) coupe(root, glow);
  else airship(root);
  let width = 0,
    height = 0;
  function render(dx: number, dy: number, time: number) {
    if (width !== canvas.clientWidth || height !== canvas.clientHeight) {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }
    const distance = car
      ? Math.max(6.15, 12.7 / camera.aspect)
      : Math.max(12.75, 11.6 / camera.aspect);
    const pitch = (car ? 0.128 : -0.06) - dy * (car ? 0.12 : 0.23);
    const yaw = (car ? 0.84 : 0.37) + dx * (car ? 0.69 : 0.91);
    camera.position
      .set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
      .multiplyScalar(distance);
    camera.position.y += car ? 0.62 : 0.23;
    camera.lookAt(0, car ? 0.62 : 0.23, 0);
    if (!car) {
      root.position.y = 0.074 * Math.sin(time * 1.42);
      root.rotation.z = 0.037 * Math.sin(time * 1.12) + dx * 0.064;
    }
    renderer.render(scene, camera);
  }
  return {
    render,
    dispose() {
      root.traverse((obj) => {
        if (obj instanceof T.Mesh) {
          obj.geometry.dispose();
          obj.material.dispose();
        }
      });
      map.dispose();
      glow.dispose();
      renderer.dispose();
    },
  };
}
