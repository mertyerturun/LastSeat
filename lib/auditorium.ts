import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { geometry, rows, width } from './sightlines';

import type { Film } from './films';
export function auditorium(canvas: HTMLCanvasElement, initial: string, movie: Film) {
  const classic = movie.id === 'afterlight';
  const night = movie.id === 'nightshift';
  const accent = new T.Color(movie.accent).getHex();
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'low-power',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.7));
  const scene = new T.Scene();
  scene.background = new T.Color(0x090710);
  const camera = new T.PerspectiveCamera(53, 1, 0.06, 50);
  let alive = true,
    frame = 0,
    yaw = 0,
    pitch = 0;
  const materials = new Set<T.Material>(),
    geos = new Set<T.BufferGeometry>();
  const textures: T.Texture[] = [];
  const matte = (color: number) => new T.MeshStandardMaterial({ color, roughness: 0.77 });
  const glow = (color: number) => new T.MeshBasicMaterial({ color });
  const velvet = matte(night ? 0x13506b : classic ? 0x9f1644 : 0xbd4722),
    trim = matte(night ? 0x47cfe1 : classic ? 0xea436a : 0xee8833),
    dark = matte(0x1d1526),
    cloth = matte(0x3b294b),
    carpet = matte(0x281725);
  const led = glow(0xffab68),
    violet = glow(classic ? 0xad84ff : accent),
    white = glow(0xffe2b9);
  const box = new T.BoxGeometry();
  const groups = new Map<T.Material, Map<T.BufferGeometry, T.Matrix4[]>>();
  // Instance repeated parts so all sixty chairs share a handful of draw calls.
  function part(
    mat: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    geo: T.BufferGeometry = box,
    rotation = 0,
  ) {
    const byShape = groups.get(mat) ?? new Map<T.BufferGeometry, T.Matrix4[]>();
    const matrices = byShape.get(geo) ?? [];
    matrices.push(
      new T.Matrix4()
        .makeRotationX(rotation)
        .scale(new T.Vector3(w, h, d))
        .setPosition(x, y, z),
    );
    byShape.set(geo, matrices);
    groups.set(mat, byShape);
  }
  const cushion = new RoundedBoxGeometry(1, 1, 1, 3, 0.19);
  const cup = new T.CylinderGeometry(0.058, 0.047, 0.025, 16);
  for (const row of rows) {
    const base = geometry(row + '1');
    part(carpet, 0, base.y - 0.26, base.z, 13.6, 0.52, 1.48);
    for (const side of [-1, 1]) {
      for (const x of [0.49, 5.25, 6.43]) {
        part(led, side * x, base.y + 0.012, base.z - 0.34, 0.023, 0.017, 0.53);
        part(led, side * x, base.y + 0.012, base.z + 0.36, 0.023, 0.017, 0.46);
      }
      part(led, side * 5.84, base.y + 0.016, base.z - 0.73, 1.12, 0.025, 0.017);
    }
    for (let i = 1; i <= 10; i++) {
      const { x, y, z } = geometry(row + i);
      part(dark, x, y + 0.27, z, 0.72, 0.53, 0.65, cushion);
      part(velvet, x, y + 0.48, z - 0.094, 0.75, 0.2, 0.72, cushion);
      part(velvet, x, y + 0.79, z + 0.29, 0.782, 0.91, 0.225, cushion, 0.105);
      part(trim, x, y + 1.107, z + 0.417, 0.704, 0.014, 0.026, cushion);
      part(velvet, x, y + 1.145, z + 0.298, 0.731, 0.22, 0.27, cushion);
      part(dark, x, y + 0.7, z + 0.428, 0.64, 0.53, 0.058, cushion, 0.105);
      for (const sign of [-1, 1]) {
        part(dark, x + sign * 0.404, y + 0.56, z - 0.04, 0.108, 0.39, 0.73, cushion);
        part(velvet, x + sign * 0.404, y + 0.76, z - 0.025, 0.118, 0.086, 0.68, cushion);
      }
      part(dark, x + 0.404, y + 0.811, z - 0.241, 1, 1, 1, cup);
    }
  }
  part(carpet, 0, -0.12, 5, 13.6, 0.22, 10);
  part(dark, 0, 3.7, -0.39, 13.6, 7.5, 0.35);
  part(cloth, 0, 7.15, 8, 13.7, 0.25, 17);
  for (let i = 0; i < 12; i++) {
    const z = i * 1.42;
    part(dark, 0, 6.98, z, 13.6, 0.13, 0.125);
    for (const side of [-1, 1]) {
      part(dark, side * 6.74, 3.5, z, 0.24, 7, 1.46);
      part(cloth, side * 6.59, 3.52, z, 0.13, 6.66, 1.32);
      part(violet, side * 6.515, 3.8, z - 0.645, 0.022, 4.5, 0.015);
      part(dark, side * 6.46, 3.46, z, 0.15, 0.94, 0.37);
      part(white, side * 6.37, 3.46, z, 0.04, 0.62, 0.099);
      part(led, side * 6.52, 0.64, z, 0.035, 0.03, 1.41);
      part(violet, side * 5.56, 6.947, z, 0.032, 0.011, 1.4);
      if (i % 2 === 1)
        for (const px of [1.1, 3.3, 5.36]) part(white, side * px, 6.903, z, 0.12, 0.024, 0.12);
    }
  }
  part(dark, 0, 3.48, -0.103, width + 0.32, 4.82, 0.14);
  part(violet, 0, 1.07, 0.04, width + 0.24, 0.026, 0.02);
  for (const side of [-1, 1])
    for (let j = 0; j < 9; j++) {
      part(
        j % 2 ? velvet : carpet,
        side * (5.58 + j * 0.13),
        3.14,
        0.12 + 0.03 * (j % 2),
        0.165,
        6.25,
        0.18,
        cushion,
      );
    }
  for (const [material, shapes] of groups)
    for (const [g, matrices] of shapes) {
      const mesh = new T.InstancedMesh(g, material, matrices.length);
      matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
      materials.add(material);
      geos.add(g);
      scene.add(mesh);
    }
  const surface = document.createElement('canvas');
  surface.width = 1536;
  surface.height = 648;
  const ctx = surface.getContext('2d')!;
  const texture = new T.CanvasTexture(surface);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  textures.push(texture);
  const film = new T.MeshBasicMaterial({ map: texture });
  const panel = new T.PlaneGeometry(width, 4.48);
  const screen = new T.Mesh(panel, film);
  screen.position.set(0, 3.48, 0.005);
  scene.add(screen);
  materials.add(film);
  geos.add(panel);
  const sky = new Image(),
    robot = new Image();
  function poster() {
    if (!alive) return;
    ctx.fillStyle = '#211349';
    ctx.fillRect(0, 0, 1536, 648);
    if (sky.naturalWidth) ctx.drawImage(sky, 0, 0, classic ? 2100 : 1536, classic ? 750 : 648);
    if (classic) {
      const light = ctx.createRadialGradient(1070, 320, 55, 1070, 320, 380);
      light.addColorStop(0, '#dbc5ff77');
      light.addColorStop(0.68, '#daa9ff38');
      light.addColorStop(0.71, '#ffffff');
      light.addColorStop(0.75, '#c18dff59');
      light.addColorStop(1, '#bc81ff00');
      ctx.fillStyle = light;
      ctx.fillRect(0, 0, 1536, 648);
      if (robot.naturalWidth) ctx.drawImage(robot, 532, -82, 1070, 866);
    } else {
      const shade = ctx.createLinearGradient(0, 0, 1050, 0);
      shade.addColorStop(0, '#080611fa');
      shade.addColorStop(1, '#09090e00');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, 1050, 648);
    }
    ctx.fillStyle = '#fff';
    ctx.font = '148px Anton, sans-serif';
    ctx.fillText(movie.title.toUpperCase(), 105, 381, 665);
    ctx.font = 'bold 21px sans-serif';
    ctx.fillStyle = movie.accent;
    ctx.fillText('A   L A S T S E A T   O R I G I N A L', 111, 215);
    texture.needsUpdate = true;
    render();
  }
  sky.onload = robot.onload = poster;
  sky.src = movie.art;
  if (classic) robot.src = '/android.png';
  const ambient = new T.HemisphereLight(0xffd1ee, 0x644360, 0.55);
  const rim = new T.DirectionalLight(classic ? 0xcfaeff : accent, 1.95);
  rim.position.set(-1, 4, -5);
  const top = new T.DirectionalLight(0xffc7a6, 0.43);
  top.position.set(3, 4, 1);
  scene.add(ambient, rim, top);
  // Soft light pools on the acoustic wall panels.
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 128;
  const c = sprite.getContext('2d')!,
    g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, '#ffcc98b0');
  g.addColorStop(0.35, '#ff935046');
  g.addColorStop(1, '#ff854a00');
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  const haloTex = new T.CanvasTexture(sprite);
  textures.push(haloTex);
  const halo = new T.SpriteMaterial({
    map: haloTex,
    blending: T.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
  materials.add(halo);
  for (const sign of [-1, 1])
    for (let i = 1; i <= 10; i++) {
      const s = new T.Sprite(halo);
      s.position.set(sign * 6.35, 3.46, i * 1.42);
      s.scale.set(1.23, 3.44, 1);
      scene.add(s);
    }
  const point = (seat: string) => {
    const p = geometry(seat);
    return new T.Vector3(p.x, p.y + 1.24, p.z);
  };
  camera.position.copy(point(initial));
  function render() {
    if (!alive) return;
    camera.lookAt(0, 3.04, 0);
    camera.rotateY(yaw);
    camera.rotateX(pitch);
    renderer.render(scene, camera);
  }
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = Math.max(49, Math.min(74, (2 * Math.atan(0.91 / camera.aspect) * 180) / Math.PI));
    camera.updateProjectionMatrix();
    render();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  poster();
  document.fonts.ready.then(poster);
  let pointer: { x: number; y: number; yaw: number; pitch: number } | null = null;
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointer = { x: e.clientX, y: e.clientY, yaw, pitch };
  };
  canvas.onpointermove = (e) => {
    if (!pointer) return;
    yaw = T.MathUtils.clamp(pointer.yaw + (e.clientX - pointer.x) * 0.0023, -0.68, 0.68);
    pitch = T.MathUtils.clamp(pointer.pitch + (e.clientY - pointer.y) * 0.0023, -0.32, 0.28);
    render();
  };
  canvas.onlostpointercapture = () => {
    pointer = null;
  };
  return {
    move(seat: string) {
      cancelAnimationFrame(frame);
      yaw = pitch = 0;
      const from = camera.position.clone(),
        to = point(seat),
        begin = performance.now();
      const animate = (now: number) => {
        const t = document.body.classList.contains('paused')
          ? 1
          : T.MathUtils.clamp((now - begin) / 680, 0, 1);
        camera.position.lerpVectors(from, to, t * t * (3 - 2 * t));
        render();
        if (t < 1) frame = requestAnimationFrame(animate);
      };
      animate(begin);
    },
    center() {
      yaw = pitch = 0;
      render();
    },
    lights(on: boolean) {
      ambient.intensity = on ? 1.6 : 0.22;
      top.intensity = on ? 1.1 : 0.13;
      render();
    },
    dispose() {
      alive = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.onpointerdown = canvas.onpointermove = canvas.onlostpointercapture = null;
      scene.traverse((obj) => {
        if (obj instanceof T.InstancedMesh) obj.dispose();
      });
      geos.forEach((g) => g.dispose());
      textures.forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
      renderer.dispose();
    },
  };
}
