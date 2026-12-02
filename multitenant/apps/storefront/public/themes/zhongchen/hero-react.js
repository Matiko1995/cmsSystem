/* =============================================================================
 * ZCUHMWPE · 首页首个 Banner —— 背景动画脚本（hero-banner.js）
 * -----------------------------------------------------------------------------
 * 由 `banner_back.html`（体素工地沙盘 Demo）改造而来，改造成"背景动画"的要点：
 *   1. 移除 Demo 外框与交互：HUD 面板、操作提示、拖拽环视、滚轮缩放、空格暴雨；
 *      滚轮/拖拽事件必须移除，否则会抢页面滚动（原 Demo 里 wheel 绑了 preventDefault）。
 *   2. 镜头：改为极慢的自动左右摆动 + 鼠标视差（page scroll 不受影响），
 *      并按容器宽高自适应取景距离，保证沙盘在超宽/超窄 Banner 里都不被切坏。
 *   3. 节奏放慢：昼夜循环约 50s 一个相位（约 200s 一轮），设备作业 0.72 倍速，
 *      作为背景"存在但不抢戏"。
 *   4. 性能与稳健：容器级尺寸监听（ResizeObserver）、离屏/切后台自动停渲染、
 *      帧率与 DPR 上限、无 WebGL / 上下文丢失时降级为 CSS 兜底底图。
 *      —— 主循环每帧自检可见性，不依赖任何"暂停标志"，因此不会出现卡死不动。
 *   5. 工地标牌由中文改为英文短标（面向英文 B2B 站点）。
 *   6. 动效策略：**默认动画优先**（`respectReducedMotion: true`）。理由：首屏背景动画
 *      本身就是交付目标，若跟随系统"减少动效"偏好直接冻结，会被误判成"没有动画"。
 *      需要无障碍静止时把该项设为 true；也可用 URL 参数临时切换：
 *        ?motion=off  → 只渲染一帧静态画面
 *        ?motion=on   → 强制动画（覆盖 respectReducedMotion）
 *        ?debug=1     → 右下角实时显示 fps / 动画时间 / 昼夜相位
 *
 * 所有可调参数集中在下面的 CONFIG，改完即生效（无需重跑构建脚本）。
 * 重新从 banner_back.html 抽取场景代码：见 build/build.py。
 * ========================================================================== */
window.mountZhongchenHero = function () {
  'use strict';
  var disposed = false;
  var pendingFrames = new Set();
  var activeObservers = new Set();
  var eventController = new AbortController();
  function requestAnimationFrame(callback) {
    var handle = window.requestAnimationFrame(function (time) {
      pendingFrames.delete(handle);
      if (!disposed) callback(time);
    });
    pendingFrames.add(handle);
    return handle;
  }
  function listen(target, name, callback, options) {
    target.addEventListener(name, callback, Object.assign({}, options || {}, { signal: eventController.signal }));
  }


  var CONFIG = {
    sectionId: 'zc-hero',            // Banner 区块 id
    stageId: 'zc-hero-stage',        // 承载 canvas 的容器 id

    // —— 镜头 ——
    baseYaw: 0.62,                   // 基准水平角（弧度）
    basePitch: 0.53,                 // 基准俯仰角（弧度）
    orbitSway: 0.86,                 // 自动摆动幅度（弧度）
    orbitSpeed: 0.042,               // 摆动速度（弧度/秒）→ 约 150s 一个来回
    parallax: 0.06,                  // 鼠标视差强度（弧度），0 = 关闭

    // —— 场景节奏 ——
    machineSpeed: 0.72,              // 设备作业速度倍率
    dustLevel: 0.5,                  // 尘土浓度 0-1
    dayCycle: true,                  // 是否循环昼夜
    cycleRate: 0.02,                 // 每相位进度/秒 → 约 50s 一个相位
    startPeriod: 1,                  // 起始相位：0 黎明 / 1 正午 / 2 黄昏 / 3 夜晚

    // —— 取景 ——
    // 取景基准（世界单位）：沙盘托盘 27.2 宽 × 15.2 深，模型最高到塔吊约 9.5，最低到桌沿约 -3。
    // fitHeight 22 / fitWidth 35 得到的机位约 31.7，与原 Demo 的默认机位（31）一致：
    // 沙盘作为一件完整"微缩模型"摆在中景，近景桌沿自然出画（摄影式裁切）。
    fitWidth: 35,
    fitHeight: 22,
    minDistance: 23,
    maxDistance: 34,
    portraitAspect: 1.05,            // 容器宽高比低于此值按竖版取景（允许艺术化裁切）

    // —— 动效策略 ——
    respectReducedMotion: false,     // true = 跟随系统"减少动效"偏好冻结为静态帧（默认 false：动画优先）
    debug: false,                    // true 或 URL 加 ?debug=1 → 右下角显示 fps / 时间 / 相位读数

    // —— 性能 ——
    dprMax: 1.5,                     // 设备像素比上限
    // 帧率上限：60 = 跟随屏幕刷新（60Hz 屏跑满、120Hz 屏减半到 60）。
    // 注意 45 这类中间值在 60Hz 屏上会直接掉到 30fps，只适合刻意省电的场景。
    maxFps: 60
  };

  var section = document.getElementById(CONFIG.sectionId);
  var stage = document.getElementById(CONFIG.stageId);
  if (!section || !stage) return;

  function clamp(value, min, max) { return value < min ? min : (value > max ? max : value); }

  // 是否只渲染静态帧：默认**不**采纳系统"减少动效"偏好（见文件头第 6 条），可用 URL 参数临时覆盖
  var prefersReduced = false;
  try { prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (err) { prefersReduced = false; }

  var query = null;
  try { query = new URLSearchParams(window.location.search); } catch (err) { query = null; }
  var motionParam = query ? (query.get('motion') || '') : '';

  var staticMode = motionParam === 'off' || motionParam === 'pause'
    ? true
    : (motionParam === 'on' ? false : (CONFIG.respectReducedMotion && prefersReduced));

  var debug = !!CONFIG.debug;
  if (query && query.get('debug') === '1') debug = true;

  function webglAvailable() {
    try {
      var probe = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (probe.getContext('webgl') || probe.getContext('experimental-webgl')));
    } catch (err) { return false; }
  }

  if (!webglAvailable()) { section.classList.add('is-no-webgl'); return; }

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x6d8396);
  scene.fog = new THREE.Fog(0x6d8396, 42, 68);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch (err) {
    section.classList.add('is-no-webgl');
    return;
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  stage.appendChild(renderer.domElement);

  const camera = new THREE.PerspectiveCamera(39, 16 / 9, 0.1, 100);
  const cameraTarget = new THREE.Vector3(0, 2.1, 0);
  let cameraYaw = CONFIG.baseYaw;
  let cameraPitch = CONFIG.basePitch;
  let cameraDistance = 31;
  const tempObject = new THREE.Object3D();

  let pointerX = 0, pointerY = 0, pointerXT = 0, pointerYT = 0;
  let visible = true, resizePending = false;   // 可见性由 IntersectionObserver 维护，不用暂停标志
  let animTime = 0, prevTime = 0, lastFrameAt = 0;
  const frameInterval = CONFIG.maxFps > 0 ? 1000 / CONFIG.maxFps : 0;

  const COLORS = {
    wood: 0x3b2119,
    woodEdge: 0x6b3a25,
    tray: 0x4d3022,
    soil: 0x7a4d2b,
    soilDark: 0x56351f,
    sand: 0xb98a52,
    concrete: 0xa9ada7,
    concreteDark: 0x686f70,
    road: 0x343b3e,
    roadMark: 0xd4b85b,
    safety: 0xf2b63e,
    safetyRed: 0xd74e36,
    cyan: 0x42c6c8,
    steel: 0x7d8990,
    steelDark: 0x3f4d57,
    glass: 0x68b8cb,
    office: 0x87939a,
    green: 0x47795c,
    workerBlue: 0x2d7596,
    workerOrange: 0xd98138,
    workerYellow: 0xe1b63d,
    white: 0xe7e4d4,
    black: 0x161a1b
  };

  function material(color, roughness, metalness, emissive, emissiveIntensity) {
    return new THREE.MeshStandardMaterial({
      color: color,
      roughness: roughness === undefined ? 0.78 : roughness,
      metalness: metalness === undefined ? 0.04 : metalness,
      emissive: emissive || 0x000000,
      emissiveIntensity: emissiveIntensity || 0
    });
  }

  const mats = {
    wood: material(COLORS.wood, 0.86),
    woodEdge: material(COLORS.woodEdge, 0.9),
    tray: material(COLORS.tray, 0.94),
    soil: material(COLORS.soil, 1),
    soilDark: material(COLORS.soilDark, 1),
    sand: material(COLORS.sand, 1),
    concrete: material(COLORS.concrete, 0.93),
    concreteDark: material(COLORS.concreteDark, 0.82),
    road: material(COLORS.road, 0.96),
    roadMark: material(COLORS.roadMark, 0.83),
    safety: material(COLORS.safety, 0.7),
    safetyRed: material(COLORS.safetyRed, 0.7),
    cyan: material(COLORS.cyan, 0.35, 0.16),
    steel: material(COLORS.steel, 0.44, 0.66),
    steelDark: material(COLORS.steelDark, 0.52, 0.7),
    glass: material(COLORS.glass, 0.2, 0.1, 0x0b3441, 0.16),
    office: material(COLORS.office, 0.82),
    green: material(COLORS.green, 0.98),
    workerBlue: material(COLORS.workerBlue, 0.86),
    workerOrange: material(COLORS.workerOrange, 0.86),
    workerYellow: material(COLORS.workerYellow, 0.86),
    white: material(COLORS.white, 0.9),
    black: material(COLORS.black, 0.7),
    lightWarm: material(0xffc36b, 0.28, 0.05, 0xff7b25, 0.78),
    lightCool: material(0x9cd7ff, 0.24, 0.05, 0x4fa6ff, 0.5),
    yellowMetal: material(0xc28b2e, 0.48, 0.65)
  };

  const groundMat = material(0x806342, 0.97);
  const wetGroundMat = material(0x39474d, 0.29, 0.12);

  function box(parent, x, y, z, sx, sy, sz, mat, cast, receive) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast !== false;
    mesh.receiveShadow = receive !== false;
    (parent || scene).add(mesh);
    return mesh;
  }

  function cylinder(parent, x, y, z, radius, height, mat, radialSegments, rotationX) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, radialSegments || 8), mat);
    mesh.position.set(x, y, z);
    if (rotationX) mesh.rotation.x = rotationX;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    (parent || scene).add(mesh);
    return mesh;
  }

  function voxelBox(parent, x, y, z, sx, sy, sz, mat) {
    return box(parent, x, y, z, sx, sy, sz, mat, true, true);
  }

  function instancedBoxes(list, size, mat, name) {
    if (!list.length) return null;
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(size[0], size[1], size[2]), mat, list.length);
    mesh.name = name || 'instancedVoxelBlocks';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    list.forEach(function (p, i) {
      tempObject.position.set(p[0], p[1], p[2]);
      tempObject.rotation.set(p[3] || 0, p[4] || 0, p[5] || 0);
      tempObject.scale.set(p[6] || 1, p[7] || 1, p[8] || 1);
      tempObject.updateMatrix();
      mesh.setMatrixAt(i, tempObject.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    scene.add(mesh);
    return mesh;
  }

  function addTextTexture(text, foreground, background) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = background || '#16232a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = 'rgba(255,255,255,.3)';
    ctx.strokeRect(1, 1, canvas.width - 2, canvas.height - 2);
    ctx.font = 'bold 25px Microsoft YaHei, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = foreground || '#f4c866';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 1);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 2;
    return tex;
  }

  function sign(text, x, y, z, w, h, rotY) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: addTextTexture(text), transparent: true, side: THREE.DoubleSide }));
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY || 0;
    mesh.castShadow = false;
    scene.add(mesh);
    return mesh;
  }

  function makeBeam(parent, start, end, thickness, mat) {
    const dx = end[0] - start[0];
    const dy = end[1] - start[1];
    const dz = end[2] - start[2];
    const length = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(thickness, length, thickness), mat);
    mesh.position.set((start[0] + end[0]) / 2, (start[1] + end[1]) / 2, (start[2] + end[2]) / 2);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize());
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    (parent || scene).add(mesh);
    return mesh;
  }

  // Lighting and a compact studio table.
  const hemi = new THREE.HemisphereLight(0xb4d5e7, 0x231817, 1.35);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe5b7, 2.15);
  sun.position.set(-16, 28, 18);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -28;
  sun.shadow.camera.right = 28;
  sun.shadow.camera.top = 26;
  sun.shadow.camera.bottom = -24;
  sun.shadow.bias = -0.0004;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0x77a1ba, 0.42);
  fill.position.set(18, 11, -20);
  scene.add(fill);

  box(scene, 0, -1.25, 0, 39, 1.35, 27, mats.wood, false, true);
  box(scene, 0, -2.15, -10.6, 34, 1.8, 1.35, mats.woodEdge, true, true);
  box(scene, 0, -2.15, 10.6, 34, 1.8, 1.35, mats.woodEdge, true, true);
  box(scene, -17.2, -2.15, 0, 1.35, 1.8, 20, mats.woodEdge, true, true);
  box(scene, 17.2, -2.15, 0, 1.35, 1.8, 20, mats.woodEdge, true, true);
  const tabletopGrain = [];
  for (let i = 0; i < 33; i++) {
    const x = -15.5 + i * 0.97;
    tabletopGrain.push([x, -0.55, 0, 0.022, 0.018, 24.5, 0.35, 0.75, 1]);
  }
  instancedBoxes(tabletopGrain, [1, 0.02, 0.035], mats.woodEdge, 'tableWoodGrain');

  // The contained worksite tray: every zone stays inside this 26 x 14 footprint.
  box(scene, 0, -0.02, 0, 27.2, 0.34, 15.2, mats.tray, false, true);
  box(scene, 0, 0.19, 0, 26, 0.22, 14, groundMat, false, true);
  box(scene, 0, 0.55, -7.05, 26.8, 0.7, 0.35, mats.concreteDark, true, true);
  box(scene, 0, 0.55, 7.05, 26.8, 0.7, 0.35, mats.concreteDark, true, true);
  box(scene, -13.05, 0.55, 0, 0.35, 0.7, 14, mats.concreteDark, true, true);
  box(scene, 13.05, 0.55, 0, 0.35, 0.7, 14, mats.concreteDark, true, true);
  const boundaryPosts = [];
  for (let x = -12.5; x <= 12.5; x += 2.5) {
    boundaryPosts.push([x, 1.05, -6.82], [x, 1.05, 6.82]);
  }
  for (let z = -5; z <= 5; z += 2.5) boundaryPosts.push([-12.82, 1.05, z], [12.82, 1.05, z]);
  instancedBoxes(boundaryPosts, [0.13, 1.1, 0.13], mats.safetyRed, 'boundaryPosts');

  // Roads and marked crossing lanes.
  box(scene, 0, 0.34, 4.75, 24.8, 0.12, 1.8, mats.road, false, true);
  box(scene, -0.7, 0.35, -0.1, 2.1, 0.12, 12.8, mats.road, false, true);
  box(scene, 8.2, 0.35, 0.1, 5.8, 0.12, 1.35, mats.road, false, true);
  const roadMarks = [];
  for (let x = -11; x < 11; x += 2.2) roadMarks.push([x, 0.43, 4.75]);
  for (let z = -5.5; z < 5.5; z += 2.2) roadMarks.push([-0.7, 0.44, z, 0, Math.PI / 2]);
  instancedBoxes(roadMarks, [0.95, 0.035, 0.11], mats.roadMark, 'roadMarkings');

  // Pit excavation with visible stepped soil walls.
  box(scene, -5.2, 0.28, 0.6, 5.7, 0.15, 3.8, mats.soilDark, false, true);
  box(scene, -5.2, 0.12, 0.6, 4.5, 0.12, 2.65, mats.soil, false, true);
  const pitBlocks = [];
  for (let x = -8.4; x <= -2.1; x += 0.62) {
    pitBlocks.push([x, 0.72, -1.5, 0, 0, 0, 1, 1.1, 1]);
    pitBlocks.push([x, 0.72, 2.7, 0, 0, 0, 1, 1.1, 1]);
  }
  for (let z = -0.9; z <= 2.1; z += 0.62) {
    pitBlocks.push([-8.0, 0.72, z], [-2.4, 0.72, z]);
  }
  instancedBoxes(pitBlocks, [0.58, 0.66, 0.58], mats.soil, 'excavationSoilBlocks');
  sign('EXCAVATION', -5.25, 2.25, -1.5, 2.3, 0.5, 0);
  const cautionPit = [];
  for (let x = -8.4; x <= -2.2; x += 1.05) cautionPit.push([x, 1.18, -1.55], [x, 1.18, 2.75]);
  instancedBoxes(cautionPit, [0.09, 0.95, 0.09], mats.safety, 'pitSafetyPosts');

  // Steel processing shed and rebar bundles.
  const shed = new THREE.Group();
  shed.position.set(-9.4, 0, -4.3);
  scene.add(shed);
  box(shed, 0, 0.52, 0, 4.4, 0.26, 2.45, mats.concreteDark, false, true);
  for (let x = -1.8; x <= 1.8; x += 1.2) {
    box(shed, x, 2.5, -0.92, 0.12, 4.2, 0.12, mats.steel, true, true);
    box(shed, x, 2.5, 0.92, 0.12, 4.2, 0.12, mats.steel, true, true);
  }
  box(shed, 0, 4.56, 0, 4.8, 0.16, 3, mats.safety, true, true);
  const shedRoof = [];
  for (let x = -2.05; x <= 2.05; x += 0.42) shedRoof.push([x, 4.68, 0, 0, 0, 0, 1, 1, 0.9]);
  instancedBoxes(shedRoof, [0.28, 0.1, 2.4], mats.safetyRed, 'shedRoofRibs');
  const rebar = [];
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 10; i++) rebar.push([-11.25 + i * 0.35, 0.95 + row * 0.18, -5.75 + row * 0.34, 0, 0, 0.12]);
  }
  instancedBoxes(rebar, [3.5, 0.11, 0.12], mats.steel, 'stackedRebar');
  sign('REBAR SHOP', -9.4, 5.25, -4.35, 2.25, 0.46, 0);

  // Material yard: pallets, cement bags, aggregate bins and pipe stacks.
  const materialBlocks = [];
  for (let row = 0; row < 3; row++) for (let i = 0; i < 5; i++) materialBlocks.push([3.1 + i * 0.55, 0.58 + row * 0.4, 4.85 + row * 0.52]);
  instancedBoxes(materialBlocks, [0.46, 0.42, 0.42], mats.white, 'cementBagStack');
  const sandBlocks = [];
  for (let i = 0; i < 25; i++) {
    const a = i * 2.399;
    sandBlocks.push([4.3 + Math.cos(a) * 1.35, 0.57 + (i % 5) * 0.17, 2.5 + Math.sin(a) * 0.83, 0, 0, 0, 0.9, 0.75, 0.9]);
  }
  instancedBoxes(sandBlocks, [0.42, 0.42, 0.42], mats.sand, 'aggregatePile');
  const pipeStacks = [];
  for (let i = 0; i < 9; i++) pipeStacks.push([8.85, 0.6 + Math.floor(i / 3) * 0.31, 2.5 + (i % 3) * 0.48]);
  instancedBoxes(pipeStacks, [2.3, 0.25, 0.23], mats.steelDark, 'pipeStorage');
  sign('MATERIAL YARD', 5.5, 1.75, 5.9, 2.2, 0.46, 0);

  // High-rise base with voxel columns, core and scaffold.
  const building = new THREE.Group();
  building.position.set(3.7, 0, -1.9);
  scene.add(building);
  box(building, 0, 0.5, 0, 6.5, 0.42, 5.15, mats.concreteDark, false, true);
  box(building, 0, 1.12, 0, 5.7, 0.32, 4.35, mats.concrete, true, true);
  const columns = [];
  for (let x = -2.3; x <= 2.3; x += 1.15) for (let z = -1.7; z <= 1.7; z += 1.15) columns.push([x, 2.1, z]);
  instancedBoxes(columns, [0.28, 2.15, 0.28], mats.concrete, 'buildingColumns');
  box(building, 0, 3.35, 0, 5.9, 0.25, 4.55, mats.concrete, true, true);
  box(building, 0, 4.0, 0, 1.1, 5.3, 1.1, mats.concreteDark, true, true);
  const floorSlabs = [];
  for (let level = 0; level < 4; level++) floorSlabs.push([0, 4.5 + level * 1.25, 0]);
  floorSlabs.forEach(function (p) { box(building, p[0], p[1], p[2], 5.85, 0.18, 4.45, mats.concrete, true, true); });
  const scaffold = [];
  for (let x = -3.0; x <= 3.0; x += 1) for (let y = 1.6; y <= 8.4; y += 1.05) scaffold.push([x, y, -2.55], [x, y, 2.55]);
  for (let z = -1.7; z <= 1.7; z += 1) for (let y = 1.6; y <= 8.4; y += 1.05) scaffold.push([-3.0, y, z], [3.0, y, z]);
  instancedBoxes(scaffold, [0.075, 0.92, 0.075], mats.safety, 'buildingScaffold');
  sign('HIGH-RISE BASE', 3.7, 9.0, -4.1, 2.5, 0.48, 0);

  // Modular offices with warm windows, air-con boxes and a small entrance.
  const office = new THREE.Group();
  office.position.set(9.3, 0.3, -4.25);
  scene.add(office);
  box(office, 0, 1.45, 0, 5.6, 2.35, 2.35, mats.office, true, true);
  box(office, 0, 2.72, 0, 5.9, 0.22, 2.65, mats.safetyRed, true, true);
  for (let x = -2.1; x <= 2.1; x += 1.4) {
    box(office, x, 1.65, -1.19, 0.86, 0.7, 0.06, mats.glass, false, false);
    box(office, x, 1.65, 1.19, 0.86, 0.7, 0.06, mats.glass, false, false);
  }
  box(office, 0, 1.15, -1.21, 0.72, 1.1, 0.08, mats.woodEdge, true, true);
  box(office, -2.8, 0.93, 0, 0.15, 1.2, 2.4, mats.safety, true, true);
  const officeUnits = [];
  for (let x = -2.1; x <= 2.1; x += 1.4) officeUnits.push([x, 0.62, -1.45], [x, 0.62, 1.45]);
  instancedBoxes(officeUnits, [0.55, 0.18, 0.28], mats.concreteDark, 'officeAirconUnits');
  sign('SITE OFFICE', 9.3, 3.35, -5.65, 2.8, 0.48, 0);

  // Spoil heap and drainage blocks.
  const spoil = [];
  for (let i = 0; i < 44; i++) {
    const a = i * 2.17;
    const r = 0.35 + (i % 7) * 0.22;
    spoil.push([9.1 + Math.cos(a) * r * 2.1, 0.58 + (i % 6) * 0.22, -1.0 + Math.sin(a) * r * 1.45, 0, 0, 0, 0.82, 0.72, 0.8]);
  }
  instancedBoxes(spoil, [0.5, 0.45, 0.5], mats.soil, 'spoilHeap');
  sign('SPOIL AREA', 9.3, 2.55, 0.05, 2.1, 0.45, 0);

  // Fence panels, gate, flags and utility poles.
  const fencePanels = [];
  for (let x = -11.5; x <= 11.5; x += 1.5) {
    if (x > -2.4 && x < 2.5) continue;
    fencePanels.push([x, 1.15, -6.62], [x, 1.15, 6.62]);
  }
  for (let z = -5.1; z <= 5.1; z += 1.5) fencePanels.push([-12.62, 1.15, z], [12.62, 1.15, z]);
  instancedBoxes(fencePanels, [0.82, 1.8, 0.09], mats.safety, 'safetyFencePanels');
  for (let x = -2.4; x <= 2.4; x += 1.2) {
    box(scene, x, 1.7, 6.63, 0.13, 2.75, 0.13, mats.steelDark, true, true);
    box(scene, x, 0.82, 6.63, 1.0, 0.1, 0.2, mats.safetyRed, true, true);
  }
  box(scene, -1.8, 2.72, 6.63, 0.16, 0.16, 4.1, mats.safety, true, true);
  box(scene, 1.8, 2.72, 6.63, 0.16, 0.16, 4.1, mats.safety, true, true);
  sign('SITE ACCESS', 0, 3.35, 6.54, 2.3, 0.5, Math.PI);
  const flags = [];
  for (let i = 0; i < 11; i++) flags.push([-11.8 + i * 2.3, 3.2, -6.52, 0, 0, (i % 2) * 0.12]);
  instancedBoxes(flags, [0.16, 0.5, 0.28], mats.safetyRed, 'warningFlags');
  for (let x = -11; x <= 11; x += 5.5) {
    box(scene, x, 2.5, 5.9, 0.13, 4.2, 0.13, mats.steelDark, true, true);
    box(scene, x, 4.62, 5.9, 0.6, 0.12, 0.6, mats.lightCool, true, true);
  }
  box(scene, -11.3, 2.0, 3.4, 0.16, 3.4, 0.16, mats.steelDark, true, true);
  box(scene, -11.3, 3.75, 3.4, 0.7, 0.12, 0.7, mats.lightWarm, true, true);
  box(scene, 11.3, 2.0, 3.4, 0.16, 3.4, 0.16, mats.steelDark, true, true);
  box(scene, 11.3, 3.75, 3.4, 0.7, 0.12, 0.7, mats.lightWarm, true, true);

  // Tower cranes: the mast and rotating boom are kept inside the site tray.
  const cranes = [];
  function createCrane(x, z, phase) {
    const root = new THREE.Group();
    root.position.set(x, 0.45, z);
    scene.add(root);
    for (let i = 0; i < 7; i++) box(root, 0, 1.0 + i * 1.05, 0, 0.52, 0.9, 0.52, mats.safety, true, true);
    const mastRails = [];
    for (let i = 0; i < 7; i++) {
      mastRails.push(box(root, -0.25, 1.0 + i * 1.05, -0.25, 0.08, 0.9, 0.08, mats.steelDark, true, true));
      mastRails.push(box(root, 0.25, 1.0 + i * 1.05, 0.25, 0.08, 0.9, 0.08, mats.steelDark, true, true));
    }
    const turntable = new THREE.Group();
    turntable.position.y = 8.42;
    root.add(turntable);
    box(turntable, 0, 0, 0, 1.1, 0.2, 1.1, mats.steelDark, true, true);
    const boom = new THREE.Group();
    turntable.add(boom);
    box(boom, 3.1, 0.3, 0, 6.5, 0.22, 0.22, mats.safety, true, true);
    box(boom, -1.0, 0.3, 0, 2.2, 0.18, 0.18, mats.steelDark, true, true);
    for (let i = -2; i <= 6; i += 1) box(boom, i, 0.44, 0, 0.08, 0.45, 0.08, mats.steelDark, true, true);
    const trolley = new THREE.Group();
    trolley.position.set(3.2, 0.03, 0);
    boom.add(trolley);
    const cable = box(trolley, 0, -1.35, 0, 0.045, 2.7, 0.045, mats.black, false, false);
    const load = box(trolley, 0, -2.8, 0, 0.75, 0.62, 0.75, mats.workerOrange, true, true);
    box(trolley, 0, -2.42, 0, 0.15, 0.14, 0.15, mats.safety, true, true);
    const lamp = box(turntable, 0, 0.62, 0, 0.32, 0.18, 0.32, mats.lightWarm, false, false);
    const light = new THREE.PointLight(0xffb566, 0.45, 9, 2);
    light.position.set(0, 0.62, 0);
    turntable.add(light);
    cranes.push({ root: root, turntable: turntable, boom: boom, trolley: trolley, cable: cable, load: load, lamp: lamp, light: light, phase: phase });
  }
  createCrane(0.9, -2.2, 0.4);
  createCrane(6.5, -0.8, 2.1);

  // Dynamic vehicles and their bounded routes.
  const machines = [];
  function wheel(parent, x, y, z, r, mat) {
    const w = cylinder(parent, x, y, z, r, 0.24, mat, 8, Math.PI / 2);
    return w;
  }
  function createExcavator(x, z, phase) {
    const root = new THREE.Group();
    root.position.set(x, 0.4, z);
    scene.add(root);
    box(root, 0, 0.38, 0, 2.1, 0.42, 1.35, mats.safety, true, true);
    box(root, 0.1, 0.77, 0, 1.25, 0.55, 1.05, mats.workerOrange, true, true);
    box(root, 0.28, 1.06, -0.03, 0.72, 0.47, 0.76, mats.glass, true, true);
    for (let xw = -0.74; xw <= 0.74; xw += 1.48) wheel(root, xw, 0.3, -0.72, 0.31, mats.black), wheel(root, xw, 0.3, 0.72, 0.31, mats.black);
    const pivot = new THREE.Group();
    pivot.position.set(-0.6, 0.95, 0);
    root.add(pivot);
    const arm = new THREE.Group();
    pivot.add(arm);
    box(arm, -1.0, 0.75, 0, 0.32, 1.9, 0.32, mats.safety, true, true).rotation.z = -0.36;
    const forearm = new THREE.Group();
    forearm.position.set(-1.5, 1.45, 0);
    forearm.rotation.z = 0.28;
    arm.add(forearm);
    box(forearm, -0.72, -0.01, 0, 0.28, 1.6, 0.28, mats.safety, true, true);
    const bucket = box(forearm, -1.45, -0.03, 0, 0.75, 0.5, 0.95, mats.soilDark, true, true);
    machines.push({ type: 'excavator', root: root, pivot: pivot, arm: arm, forearm: forearm, bucket: bucket, phase: phase });
  }
  createExcavator(-8.9, 0.2, 0.3);
  createExcavator(-8.7, 1.95, 2.4);
  createExcavator(-2.0, 2.8, 4.1);

  const truckRoute = [new THREE.Vector3(-1.1, 0.66, 4.75), new THREE.Vector3(-8.5, 0.66, 4.75), new THREE.Vector3(-8.5, 0.66, 2.9), new THREE.Vector3(-1.1, 0.66, 2.9), new THREE.Vector3(8.8, 0.66, 1.8), new THREE.Vector3(9.8, 0.66, -1.0), new THREE.Vector3(8.8, 0.66, 1.8), new THREE.Vector3(-1.1, 0.66, 2.9), new THREE.Vector3(-1.1, 0.66, 4.75)];
  function makeTruck(offset) {
    const root = new THREE.Group();
    scene.add(root);
    box(root, 0, 0.48, 0, 1.65, 0.5, 1.08, mats.safetyRed, true, true);
    box(root, 0.62, 0.82, 0, 0.65, 0.62, 1.0, mats.glass, true, true);
    box(root, -0.55, 0.85, 0, 1.4, 0.72, 1.05, mats.soilDark, true, true);
    box(root, -0.55, 1.22, 0, 1.25, 0.12, 1.0, mats.safety, true, true);
    for (let xw = -0.65; xw <= 0.65; xw += 1.3) wheel(root, xw, 0.27, -0.58, 0.28, mats.black), wheel(root, xw, 0.27, 0.58, 0.28, mats.black);
    const fill = box(root, -0.55, 1.32, 0, 0.8, 0.12, 0.72, mats.soil, true, true);
    machines.push({ type: 'truck', root: root, fill: fill, t: offset, route: truckRoute });
  }
  makeTruck(0.08);
  makeTruck(0.55);

  function routePosition(route, t) {
    const scaled = t * route.length;
    const index = Math.floor(scaled) % route.length;
    const f = scaled - Math.floor(scaled);
    const a = route[index];
    const b = route[(index + 1) % route.length];
    return { pos: a.clone().lerp(b, f), angle: Math.atan2(b.x - a.x, b.z - a.z) };
  }

  function createMixer() {
    const root = new THREE.Group();
    scene.add(root);
    box(root, 0, 0.6, 0, 2.7, 0.55, 1.12, mats.concreteDark, true, true);
    box(root, 0.9, 0.95, 0, 0.7, 0.7, 1.02, mats.glass, true, true);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 1.35, 10), mats.white);
    drum.rotation.z = Math.PI / 2;
    drum.position.set(-0.35, 1.14, 0);
    drum.castShadow = true;
    root.add(drum);
    for (let xw = -0.95; xw <= 0.95; xw += 1.9) wheel(root, xw, 0.3, -0.6, 0.3, mats.black), wheel(root, xw, 0.3, 0.6, 0.3, mats.black);
    machines.push({ type: 'mixer', root: root, drum: drum, t: 0.23 });
  }
  createMixer();

  function createLoader() {
    const root = new THREE.Group();
    scene.add(root);
    box(root, 0, 0.46, 0, 1.85, 0.5, 1.0, mats.safety, true, true);
    box(root, 0.34, 0.85, 0, 0.8, 0.65, 0.85, mats.glass, true, true);
    for (let xw = -0.58; xw <= 0.58; xw += 1.16) wheel(root, xw, 0.25, -0.56, 0.27, mats.black), wheel(root, xw, 0.25, 0.56, 0.27, mats.black);
    const arm = new THREE.Group();
    arm.position.set(-0.65, 0.72, 0);
    root.add(arm);
    box(arm, -0.62, 0.4, 0, 0.18, 1.5, 0.18, mats.safety, true, true).rotation.z = -0.22;
    box(arm, -1.4, 0.13, 0, 0.6, 0.28, 1.1, mats.safety, true, true);
    machines.push({ type: 'loader', root: root, arm: arm, t: 0.64 });
  }
  createLoader();

  // Instanced utility details.
  const utilityBoxes = [];
  for (let i = 0; i < 13; i++) utilityBoxes.push([-10.4 + i * 1.67, 0.62, 5.5, 0, 0, 0, 0.8, 0.5, 0.45]);
  instancedBoxes(utilityBoxes, [0.55, 0.28, 0.35], mats.concreteDark, 'utilityCableBoxes');

  // Worker crowd: four batched voxel body parts, with roles distributed around the zones.
  const workerData = [];
  const workerPositions = [
    [-7.4, 0.52, 0.5, 'excavate'], [-6.8, 0.52, 1.5, 'excavate'], [-4.1, 0.52, 2.5, 'rebar'], [-3.5, 0.52, 3.1, 'rebar'],
    [-10.8, 0.52, -3.4, 'rebar'], [-9.7, 0.52, -4.8, 'rebar'], [-8.3, 0.52, -4.0, 'tool'], [-10.8, 0.52, -5.5, 'carry'],
    [1.2, 0.52, -0.9, 'crane'], [2.2, 0.52, -0.3, 'carry'], [3.0, 0.52, 1.0, 'steel'], [4.3, 0.52, 1.5, 'steel'],
    [5.0, 0.52, -3.0, 'tool'], [6.2, 0.52, -3.6, 'carry'], [7.0, 0.52, -2.8, 'crane'], [8.2, 0.52, -2.0, 'carry'],
    [9.2, 0.52, -0.4, 'carry'], [10.8, 0.52, -0.8, 'security'], [10.8, 0.52, 1.9, 'security'], [7.5, 0.52, 2.9, 'carry'],
    [4.2, 0.52, 4.9, 'carry'], [5.5, 0.52, 5.3, 'tool'], [7.0, 0.52, 5.0, 'carry'], [10.0, 0.52, 4.0, 'security'],
    [-1.8, 0.52, 4.0, 'traffic'], [0.2, 0.52, 4.3, 'traffic'], [-5.5, 0.52, 4.7, 'traffic'], [-0.5, 0.52, 1.8, 'steel']
  ];
  workerPositions.forEach(function (p, i) { workerData.push({ x: p[0], y: p[1], z: p[2], role: p[3], phase: i * 0.47, baseY: p[1] }); });
  const bodyBlue = [], bodyOrange = [], bodyYellow = [], heads = [], helmets = [], legs = [];
  workerData.forEach(function (w, i) {
    const bodyMat = i % 5 === 0 ? bodyOrange : (i % 3 === 0 ? bodyYellow : bodyBlue);
    const target = bodyMat === mats.workerOrange ? bodyOrange : (bodyMat === mats.workerYellow ? bodyYellow : bodyBlue);
    w.bodyGroup = target === bodyOrange ? 1 : (target === bodyYellow ? 2 : 0);
    w.bodyIndex = target.length;
    target.push([w.x, w.y + 0.66, w.z]);
    heads.push([w.x, w.y + 1.3, w.z]);
    helmets.push([w.x, w.y + 1.56, w.z]);
    legs.push([w.x - 0.17, w.y + 0.27, w.z], [w.x + 0.17, w.y + 0.27, w.z]);
  });
  const workerBodyMeshes = [instancedBoxes(bodyBlue, [0.42, 0.72, 0.34], mats.workerBlue, 'workersBlue'), instancedBoxes(bodyOrange, [0.42, 0.72, 0.34], mats.workerOrange, 'workersOrange'), instancedBoxes(bodyYellow, [0.42, 0.72, 0.34], mats.workerYellow, 'workersYellow')];
  const workerHeadMesh = instancedBoxes(heads, [0.34, 0.34, 0.34], mats.white, 'workerHeads');
  const workerHelmetMesh = instancedBoxes(helmets, [0.42, 0.18, 0.42], mats.safety, 'workerHelmets');
  const workerLegMesh = instancedBoxes(legs, [0.15, 0.5, 0.18], mats.steelDark, 'workerLegs');

  // Custom shader particles for dust and rain.
  function particlePoints(count, region, color, size, rain) {
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = region.x0 + Math.random() * (region.x1 - region.x0);
      positions[i * 3 + 1] = region.y0 + Math.random() * (region.y1 - region.y0);
      positions[i * 3 + 2] = region.z0 + Math.random() * (region.z1 - region.z0);
      seeds[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uIntensity: { value: rain ? 0 : 0.6 }, uColor: { value: new THREE.Color(color) }, uSize: { value: size }, uRain: { value: rain ? 1 : 0 } },
      vertexShader: 'uniform float uTime; uniform float uIntensity; uniform float uSize; uniform float uRain; attribute float aSeed; varying float vSeed; void main(){ vec3 p=position; float t=uTime*(0.16+ aSeed*0.23); p.x += sin(t*1.7+aSeed*14.0)*0.35*uIntensity; p.z += cos(t*1.1+aSeed*11.0)*0.24*uIntensity; p.y += uRain > 0.5 ? -mod(uTime*(5.0+aSeed*4.0)+aSeed*30.0, 18.0) : sin(t+aSeed*10.0)*0.22*uIntensity; vec4 mvPosition=modelViewMatrix*vec4(p,1.0); gl_Position=projectionMatrix*mvPosition; gl_PointSize=uSize*(280.0/-mvPosition.z)*(uRain>0.5?1.0:0.7); vSeed=aSeed; }',
      fragmentShader: 'uniform vec3 uColor; uniform float uIntensity; uniform float uRain; varying float vSeed; void main(){ vec2 c=gl_PointCoord-0.5; float d=length(c); float alpha=smoothstep(0.5,0.03,d)*uIntensity; if(uRain>0.5) alpha*=0.72; gl_FragColor=vec4(uColor,alpha); }',
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    scene.add(points);
    return points;
  }
  const dust = particlePoints(320, { x0: -11.5, x1: 11.5, y0: 0.75, y1: 5.8, z0: -6, z1: 5.8 }, 0xe1bb86, 0.045, false);
  const rain = particlePoints(540, { x0: -12.2, x1: 12.2, y0: 1.0, y1: 16, z0: -6.3, z1: 6.3 }, 0x9ccff2, 0.075, true);
  rain.visible = false;

  // One shared custom shader for fixture halos.
  const haloMaterial = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(0xffa74d) }, uOpacity: { value: 0.7 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv; void main(){ float d=length(vUv-0.5)*2.0; float a=pow(max(0.0,1.0-d),2.2)*uOpacity; gl_FragColor=vec4(uColor,a); }',
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });
  const halos = [];
  function halo(x, y, z, scale) {
    const h = new THREE.Mesh(new THREE.PlaneGeometry(scale, scale), haloMaterial);
    h.position.set(x, y, z);
    h.rotation.x = -Math.PI / 2;
    h.renderOrder = 3;
    scene.add(h);
    halos.push(h);
    return h;
  }
  halo(-11.3, 3.78, 3.4, 2.2);
  halo(11.3, 3.78, 3.4, 2.2);
  halo(-11, 4.7, 5.9, 2.4);
  halo(0, 8.98, -2.2, 1.8);
  halo(8, 8.98, -0.8, 1.8);

  // Physical desktop control console, in front of the tray.
  const consoleGroup = new THREE.Group();
  consoleGroup.position.set(0, -0.02, 8.55);
  scene.add(consoleGroup);
  box(consoleGroup, 0, 0.28, 0, 10.4, 0.5, 2.0, mats.woodEdge, true, true);
  box(consoleGroup, 0, 0.55, -0.2, 9.7, 0.08, 1.5, mats.black, false, true);
  sign('SITE CONTROL', 0, 0.75, -1.0, 2.0, 0.42, 0);
  const controlLights = [];
  const controlKnobs = [];
  function createControl(name, x, color) {
    const base = new THREE.Group();
    base.position.set(x, 0.74, 0.15);
    base.userData.control = name;
    consoleGroup.add(base);
    cylinder(base, 0, 0, 0, 0.78, 0.13, mats.steelDark, 12);
    const knob = cylinder(base, 0, 0.35, 0, 0.55, 0.52, mats.yellowMetal, 12);
    knob.userData.control = name;
    const cap = cylinder(base, 0, 0.65, 0, 0.17, 0.07, material(color, 0.28, 0.1, color, 0.8), 10);
    cap.userData.control = name;
    const lamp = new THREE.PointLight(color, 0.75, 4, 2);
    lamp.position.set(0, 0.85, 0);
    base.add(lamp);
    controlLights.push(lamp);
    controlKnobs.push({ group: base, name: name, knob: knob, angle: 0 });
  }
  createControl('speed', -3.2, 0x54d2df);
  createControl('cycle', 0, 0xf0c24d);
  createControl('dust', 3.2, 0xe07b43);
  sign('SPEED', -3.2, 1.8, 8.35, 1.7, 0.34, Math.PI);
  sign('DAY CYCLE', 0, 1.8, 8.35, 1.7, 0.34, Math.PI);
  sign('DUST LEVEL', 3.2, 1.8, 8.35, 1.7, 0.34, Math.PI);

  // Desk props: generated blueprint texture, tape measure, helmet and level.
  const blueprintCanvas = document.createElement('canvas');
  blueprintCanvas.width = 512;
  blueprintCanvas.height = 384;
  const bctx = blueprintCanvas.getContext('2d');
  bctx.fillStyle = '#d4d2bb';
  bctx.fillRect(0, 0, 512, 384);
  bctx.strokeStyle = 'rgba(35,89,117,.7)';
  bctx.lineWidth = 3;
  for (let x = 32; x < 512; x += 32) { bctx.beginPath(); bctx.moveTo(x, 0); bctx.lineTo(x, 384); bctx.stroke(); }
  for (let y = 32; y < 384; y += 32) { bctx.beginPath(); bctx.moveTo(0, y); bctx.lineTo(512, y); bctx.stroke(); }
  bctx.strokeStyle = '#174b67';
  bctx.lineWidth = 6;
  bctx.strokeRect(58, 58, 270, 220);
  bctx.strokeRect(98, 102, 118, 80);
  bctx.beginPath(); bctx.moveTo(58, 230); bctx.lineTo(328, 230); bctx.moveTo(216, 58); bctx.lineTo(216, 278); bctx.stroke();
  bctx.fillStyle = '#174b67'; bctx.font = 'bold 24px sans-serif';
  bctx.fillText('STRUCTURE / A-03', 345, 80);
  bctx.font = '18px sans-serif'; bctx.fillText('VOXEL SITE PLAN', 345, 112);
  const blueprintTex = new THREE.CanvasTexture(blueprintCanvas);
  blueprintTex.colorSpace = THREE.SRGBColorSpace;
  const blueprint = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.045, 3.45), new THREE.MeshStandardMaterial({ map: blueprintTex, roughness: 0.86, side: THREE.DoubleSide }));
  blueprint.position.set(-12.8, -0.45, 8.15);
  blueprint.rotation.y = -0.12;
  blueprint.rotation.x = -0.02;
  blueprint.castShadow = true;
  scene.add(blueprint);
  const blueprint2 = blueprint.clone();
  blueprint2.position.set(-9.2, -0.43, 8.6);
  blueprint2.scale.set(0.62, 1, 0.62);
  blueprint2.rotation.y = 0.22;
  scene.add(blueprint2);
  const tape = new THREE.Group();
  tape.position.set(12.1, -0.24, 8.25);
  scene.add(tape);
  cylinder(tape, 0, 0, 0, 0.85, 0.35, mats.safety, 12, Math.PI / 2);
  box(tape, 0, 0.03, 0, 0.36, 0.08, 0.15, mats.black, true, true);
  box(tape, 0, 0.23, 0, 0.1, 0.28, 0.1, mats.black, true, true);
  const helmet = new THREE.Group();
  helmet.position.set(5.7, -0.12, 8.05);
  scene.add(helmet);
  const helmetTop = new THREE.Mesh(new THREE.SphereGeometry(0.85, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.55), mats.safety);
  helmetTop.scale.y = 0.7;
  helmetTop.position.y = 0.3;
  helmetTop.castShadow = true;
  helmet.add(helmetTop);
  cylinder(helmet, 0, 0.05, 0, 1.08, 0.12, mats.safety, 12);
  const level = new THREE.Group();
  level.position.set(-3.9, -0.35, 9.6);
  level.rotation.y = -0.16;
  scene.add(level);
  box(level, 0, 0, 0, 4.5, 0.28, 0.45, mats.yellowMetal, true, true);
  for (let x = -1.4; x <= 1.4; x += 1.4) {
    cylinder(level, x, 0.16, 0, 0.24, 0.09, mats.lightCool, 10);
    box(level, x, 0.16, 0, 0.08, 0.25, 0.08, mats.black, true, true);
  }

  // Dynamic environment state.
  const periods = [
    { name: '黎明', sky: 0x9ba6b0, fog: 0x8e99a2, hemi: 0.92, sun: 1.22, sunColor: 0xffb069, fill: 0.28, exposure: 0.94 },
    { name: '正午', sky: 0x6d8396, fog: 0x6d8396, hemi: 1.35, sun: 2.15, sunColor: 0xffe5b7, fill: 0.42, exposure: 1.08 },
    { name: '黄昏', sky: 0x6b5360, fog: 0x5e4b58, hemi: 0.8, sun: 1.4, sunColor: 0xff885e, fill: 0.25, exposure: 0.88 },
    { name: '夜晚', sky: 0x111c2e, fog: 0x172238, hemi: 0.36, sun: 0.18, sunColor: 0x7ea3d0, fill: 0.14, exposure: 0.62 }
  ];
  let periodIndex = 1;
  let periodClock = 0;
  let cycleEnabled = true;
  let speedMultiplier = 1;
  let dustLevel = 0.62;
  let storm = false;
  const wetSurfaces = [groundMat, mats.road, mats.concreteDark];

  function applyPeriod() {
    const p = periods[periodIndex];
    scene.background.setHex(p.sky);
    scene.fog.color.setHex(p.fog);
    hemi.intensity = p.hemi * (storm ? 0.78 : 1);
    sun.intensity = p.sun * (storm ? 0.72 : 1);
    sun.color.setHex(p.sunColor);
    fill.intensity = p.fill;
    renderer.toneMappingExposure = p.exposure * (storm ? 0.92 : 1);
    const nightFactor = periodIndex === 3 ? 1 : (periodIndex === 2 ? 0.35 : 0);
    const rainLampBoost = storm ? 1.45 : 1;
    cranes.forEach(function (c) { c.light.intensity = (0.25 + nightFactor * 1.9) * rainLampBoost; c.lamp.material.emissiveIntensity = 0.55 + nightFactor * 2.1; });
    controlLights.forEach(function (l) { l.intensity = 0.6 + nightFactor * 0.4; });
    mats.glass.emissiveIntensity = 0.12 + nightFactor * 1.2;
    halos.forEach(function (h) { h.material.uniforms.uOpacity.value = (0.12 + nightFactor * 0.86) * rainLampBoost; });
    dust.material.uniforms.uIntensity.value = dustLevel * (storm ? 0.18 : 0.68);
    rain.visible = storm;
    wetSurfaces.forEach(function (m) { m.roughness = storm ? 0.28 : (m === groundMat ? 0.97 : 0.8); });
    groundMat.color.setHex(storm ? 0x3e4d51 : 0x806342);
    mats.road.color.setHex(storm ? 0x252f34 : COLORS.road);
  }

  function animateMachines(dt, elapsed) {
    const machineDt = dt * speedMultiplier;
    machines.forEach(function (m) {
      if (m.type === 'excavator') {
        const t = elapsed * 0.9 * speedMultiplier + m.phase;
        m.pivot.rotation.y = Math.sin(t * 0.28) * 0.3;
        m.arm.rotation.z = -0.45 + Math.sin(t * 1.45) * 0.45;
        m.forearm.rotation.z = 0.25 + Math.sin(t * 1.45 + 0.9) * 0.55;
        const localY = -0.2 + Math.sin(t * 1.45 + 1.4) * 0.18;
        m.bucket.position.y = Math.max(-0.16, localY);
      } else if (m.type === 'truck') {
        m.t = (m.t + machineDt * 0.022) % 1;
        const rp = routePosition(m.route, m.t);
        m.root.position.copy(rp.pos);
        m.root.rotation.y = rp.angle;
        const loading = m.t > 0.19 && m.t < 0.43;
        m.fill.visible = loading;
        m.fill.position.y = loading ? 1.36 : 1.28;
      } else if (m.type === 'mixer') {
        m.t = (m.t + machineDt * 0.009) % 1;
        const rp = routePosition(truckRoute, (m.t + 0.18) % 1);
        m.root.position.copy(rp.pos);
        m.root.rotation.y = rp.angle;
        m.drum.rotation.x += dt * 1.5 * speedMultiplier;
      } else if (m.type === 'loader') {
        m.t = (m.t + machineDt * 0.012) % 1;
        const route = [new THREE.Vector3(2.2, 0.62, 4.05), new THREE.Vector3(5.1, 0.62, 4.05), new THREE.Vector3(7.2, 0.62, 2.8), new THREE.Vector3(5.1, 0.62, 4.05)];
        const rp = routePosition(route, m.t);
        m.root.position.copy(rp.pos);
        m.root.rotation.y = rp.angle;
        m.arm.rotation.z = -0.2 + Math.sin(elapsed * 1.8) * 0.18;
      }
    });
    cranes.forEach(function (c) {
      const t = elapsed * 0.26 * speedMultiplier + c.phase;
      c.turntable.rotation.y = Math.sin(t) * Math.PI;
      c.trolley.position.x = 1.4 + (Math.sin(t * 0.92) * 0.5 + 0.5) * 4.4;
      c.cable.scale.y = 0.68 + (Math.sin(t * 0.92 + 1) * 0.5 + 0.5) * 0.38;
      c.cable.position.y = -1.0 - c.cable.scale.y * 0.28;
      c.load.position.y = c.cable.position.y - 1.45;
      c.load.rotation.y += dt * 0.7;
    });
  }

  function animateWorkers(elapsed) {
    workerData.forEach(function (w, i) {
      const bob = Math.sin(elapsed * 2.2 + w.phase) * 0.045;
      const yBody = w.baseY + 0.66 + bob;
      const yHead = w.baseY + 1.3 + bob;
      const yHelmet = w.baseY + 1.56 + bob;
      const targetMesh = workerBodyMeshes[w.bodyGroup];
      if (targetMesh && w.bodyIndex < targetMesh.count) {
        targetMesh.getMatrixAt(w.bodyIndex, tempObject.matrix);
        tempObject.matrix.decompose(tempObject.position, tempObject.quaternion, tempObject.scale);
        tempObject.position.y = yBody;
        tempObject.updateMatrix();
        targetMesh.setMatrixAt(w.bodyIndex, tempObject.matrix);
      }
      workerHeadMesh.getMatrixAt(i, tempObject.matrix);
      tempObject.matrix.decompose(tempObject.position, tempObject.quaternion, tempObject.scale);
      tempObject.position.y = yHead;
      tempObject.updateMatrix();
      workerHeadMesh.setMatrixAt(i, tempObject.matrix);
      workerHelmetMesh.getMatrixAt(i, tempObject.matrix);
      tempObject.matrix.decompose(tempObject.position, tempObject.quaternion, tempObject.scale);
      tempObject.position.y = yHelmet;
      tempObject.updateMatrix();
      workerHelmetMesh.setMatrixAt(i, tempObject.matrix);
    });
    workerBodyMeshes.forEach(function (m) { if (m) m.instanceMatrix.needsUpdate = true; });
    workerHeadMesh.instanceMatrix.needsUpdate = true;
    workerHelmetMesh.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------------------
  // 取景：按容器宽高算出能装下整个沙盘的机位距离
  // ---------------------------------------------------------------------------
  function fitDistance(width, height) {
    const aspect = Math.max(width / Math.max(height, 1), 0.25);
    const tanHalfV = Math.tan((camera.fov * Math.PI / 180) / 2);
    const distanceV = (CONFIG.fitHeight / 2) / tanHalfV;
    const distanceH = (CONFIG.fitWidth / 2) / (tanHalfV * aspect);
    let distance = Math.max(distanceV, distanceH) * 1.02;
    // 竖版（手机）：不强求横向塞满，改为拉近看主体，允许左右艺术化裁切
    if (aspect < CONFIG.portraitAspect) distance = Math.max(distanceV * 1.16, CONFIG.fitWidth * 0.6);
    return clamp(distance, CONFIG.minDistance, CONFIG.maxDistance);
  }

  // ---------------------------------------------------------------------------
  // 镜头：自动摆动 + 鼠标视差
  // ---------------------------------------------------------------------------
  function updateCamera(dt) {
    animTime += dt;
    const ease = Math.min(1, dt * 2.4);
    pointerX += (pointerXT - pointerX) * ease;
    pointerY += (pointerYT - pointerY) * ease;

    const yaw = cameraYaw + Math.sin(animTime * CONFIG.orbitSpeed) * CONFIG.orbitSway + pointerX * CONFIG.parallax;
    const pitch = clamp(
      cameraPitch + Math.sin(animTime * CONFIG.orbitSpeed * 0.63) * 0.045 - pointerY * CONFIG.parallax * 0.6,
      0.26,
      0.84
    );
    const cp = Math.cos(pitch);
    camera.position.set(
      cameraTarget.x + Math.sin(yaw) * cp * cameraDistance,
      cameraTarget.y + Math.sin(pitch) * cameraDistance,
      cameraTarget.z + Math.cos(yaw) * cp * cameraDistance
    );
    camera.lookAt(cameraTarget);
  }

  // ---------------------------------------------------------------------------
  // 尺寸：跟随容器（不是 window），保证 Banner 高度变化时取景同步
  // ---------------------------------------------------------------------------
  function resize() {
    const width = Math.max(section.clientWidth, 1);
    const height = Math.max(section.clientHeight, 1);
    const aspect = width / height;

    camera.aspect = aspect;
    camera.updateProjectionMatrix();

    const dprScale = width < 700 ? 0.85 : 1;
    renderer.setPixelRatio(clamp(window.devicePixelRatio || 1, 1, CONFIG.dprMax * dprScale));
    renderer.setSize(width, height);

    cameraDistance = fitDistance(width, height);
    // 竖版把机位中心右移到塔吊 / 在建高楼一侧，构图更饱满
    cameraTarget.set(aspect < CONFIG.portraitAspect ? 2.2 : 0, 2.1, 0);

    if (staticMode) {
      animTime = 0.9;
      updateCamera(0);
      renderer.render(scene, camera);
    }
  }

  function onResize() {
    if (resizePending) return;
    resizePending = true;
    requestAnimationFrame(function () { resizePending = false; resize(); });
  }

  function onPointerMove(event) {
    const rect = section.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    pointerXT = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointerYT = ((event.clientY - rect.top) / rect.height) * 2 - 1;
  }

  // ---------------------------------------------------------------------------
  // 主循环：每帧自检"该不该画"，不依赖任何可能失灵的暂停标志（因此永不卡死）；
  // 离屏 / 切后台时跳过渲染但保持 rAF 存活，恢复后 dt 归零、无跳帧。
  // ---------------------------------------------------------------------------
  function shouldRender() { return !document.hidden && visible; }

  function frame(time) {
    requestAnimationFrame(frame);
    if (!shouldRender()) { prevTime = 0; return; }
    if (frameInterval && time - lastFrameAt < frameInterval - 1.2) return;

    const dt = prevTime ? Math.min((time - prevTime) / 1000, 0.05) : 0.016;
    prevTime = time;
    lastFrameAt = time;

    if (cycleEnabled) {
      periodClock += dt * CONFIG.cycleRate;
      if (periodClock > 1) {
        periodClock = 0;
        periodIndex = (periodIndex + 1) % periods.length;
        applyPeriod();
      }
    }

    updateCamera(dt);
    animateMachines(dt, animTime);
    animateWorkers(animTime);
    dust.material.uniforms.uTime.value = animTime;
    rain.material.uniforms.uTime.value = animTime;
    renderer.render(scene, camera);

    if (debug) updateDebugOverlay(time);
  }

  // 调试读数（?debug=1）：右下角实时显示，用于人工确认"到底有没有在动"
  var debugEl = null, debugFrames = 0, debugLastTick = 0;
  function updateDebugOverlay(time) {
    debugFrames += 1;
    if (!debugLastTick) { debugLastTick = time; return; }
    if (time - debugLastTick < 1000) return;

    if (!debugEl) {
      debugEl = document.createElement('div');
      debugEl.style.cssText = 'position:absolute;right:10px;bottom:12px;z-index:9;pointer-events:none;' +
        'padding:6px 10px;border-radius:3px;border:1px solid rgba(255,255,255,.16);' +
        'background:rgba(6,9,13,.74);color:#f2b63e;letter-spacing:.02em;' +
        'font:12px/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace';
      section.appendChild(debugEl);
    }

    var fps = Math.round(debugFrames * 1000 / (time - debugLastTick));
    debugEl.textContent = 'fps ' + fps + ' / t ' + animTime.toFixed(1) + 's / ' +
      periods[periodIndex].name + ' / 动效 ' + (staticMode ? '关' : '开');
    debugFrames = 0;
    debugLastTick = time;
  }

  // ---------------------------------------------------------------------------
  // 启动
  // ---------------------------------------------------------------------------
  speedMultiplier = CONFIG.machineSpeed;
  dustLevel = CONFIG.dustLevel;
  cycleEnabled = CONFIG.dayCycle;
  periodIndex = CONFIG.startPeriod;

  applyPeriod();
  resize();

  // 上下文丢失：先把画布藏起来（否则黑色画布会盖住 CSS 兜底底图），恢复后自动接回并重绘
  listen(renderer.domElement, 'webglcontextlost', function (event) {
    event.preventDefault();
    section.classList.add('is-no-webgl');
  });
  listen(renderer.domElement, 'webglcontextrestored', function () {
    section.classList.remove('is-no-webgl');
    resize();
  });

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
    }, { rootMargin: '160px' });
    observer.observe(section); activeObservers.add(observer);
  }

  // 窗口尺寸变化立即同步一次（不经过 rAF 去抖），避免地址栏收起/旋转时出现一帧错位
  listen(window, 'resize', resize, { passive: true });
  listen(window, 'orientationchange', resize, { passive: true });

  if (staticMode) {
    // 静态帧模式（?motion=off，或 respectReducedMotion 开启且系统要求减少动效）
    requestAnimationFrame(resize);
  } else {
    // 容器级变化（Banner 高度随内容/断点变化）用 ResizeObserver 兜住，rAF 去抖
    if ('ResizeObserver' in window) {
      const resizeObserver = new ResizeObserver(onResize);
      resizeObserver.observe(section); activeObservers.add(resizeObserver);
    }
    listen(section, 'pointermove', onPointerMove, { passive: true });
    listen(section, 'pointerleave', function () { pointerXT = 0; pointerYT = 0; }, { passive: true });

    // 立刻画一帧：避免首屏出现空白 canvas
    updateCamera(0);
    renderer.render(scene, camera);

    prevTime = 0;
    requestAnimationFrame(frame);
  }

  return function disposeHero() {
    disposed = true;
    eventController.abort();
    pendingFrames.forEach(function (handle) { window.cancelAnimationFrame(handle); });
    activeObservers.forEach(function (observer) { observer.disconnect(); });
    var released = new Set();
    function release(resource) {
      if (resource && resource.dispose && !released.has(resource)) { released.add(resource); resource.dispose(); }
    }
    scene.traverse(function (object) {
      release(object.geometry);
      var materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach(function (material) {
        if (!material) return;
        Object.values(material).forEach(function (value) { if (value && value.isTexture) release(value); });
        release(material);
      });
    });
    renderer.renderLists.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
    if (debugEl) debugEl.remove();
    section.classList.remove('is-no-webgl');
  };
};
