/*
 * 图谱首页：开场动画 + 立体的小星球轨道。
 * 圆圈来自 assets/js/wiki-data.js，这里不写死任何节点。
 */
(function () {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var data = window.WIKI_DATA;
  if (!data || !data.root) return;

  function $(id) { return document.getElementById(id); }
  function make(tag, attrs, parent) {
    var el = document.createElementNS(NS, tag);
    for (var k in attrs) el.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(el);
    return el;
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeInOutCubic(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function easeOutBack(t) { var c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
  // 弹簧式的伸出曲线：起步慢，中段快，到位后略微冲过头（约 5%）再回落
  function easeSpring(t) { return 1 - Math.exp(-3.08 * t) * (Math.cos(Math.PI * t) + 0.98 * Math.sin(Math.PI * t)); }

  // 固定种子的随机数：布局每次打开都一样，但不死板
  function makeRand(seed) {
    return function () {
      seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  var rand = makeRand(7);

  var svg = $('graph'), scene = $('scene'), sun = $('sun'), rays = $('sun-rays');
  var beamG = $('beam'), cone = $('beam-cone'), core = $('beam-core'), beamGrad = $('beam-grad'), motesG = $('motes');
  var ground = $('ground'), groundLine = $('ground-line'), groundFill = $('ground-fill');
  var groundLineGrad = $('ground-line-grad'), groundFillGrad = $('ground-fill-grad');
  var pool = $('pool'), ripple = $('ripple'), flash = $('flash');
  var orbitsG = $('orbits'), dustG = $('dust'), linksG = $('links'), nodesG = $('nodes');
  var defs = svg.querySelector('defs');
  var root = data.root;

  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var wantSkip = /[?&]skip(=|&|$)/.test(window.location.search);

  // 镜头：从斜上方俯视轨道面，所以圆轨道在屏幕上是一个扁椭圆
  var TILT = 26 * Math.PI / 180, SIN_T = Math.sin(TILT), COS_T = Math.cos(TILT);
  var DEPTH_REF = 260;                           // 用来算近大远小的参考深度

  // 小星球（卫星）：平铺在行星周围的一圈上——轨道面朝镜头抬起，屏幕上是一圈压扁的椭圆，
  // 同一颗行星的小星球共用一个半径、角度均匀错开，所以到行星的距离都差不多远
  var MOON_FLAT = 0.68;                           // 屏幕上压扁到 68%：像主页面那样看得出前后，又不会一颗近一颗远
  var MOON_INCL = TILT - Math.asin(MOON_FLAT);    // 轨道面朝镜头抬起的角度
  var MOON_ORBIT = 64;                            // 小星球到行星的轨道半径（世界单位）
  var MOON_DEPTH_REF = 68;                        // 小星球前后大小、明暗变化的参考深度（越大，前后差别越小）
  var MOON_OMEGA = 0.22;                          // 小星球绕行星公转的角速度（约 29 秒一圈）

  // ---------- 1. 把配置里的树摊平成节点和连线 ----------
  var PALETTE = ['#ff8f66', '#5fd4c4', '#7aa2ff', '#f2c14e', '#c79bf2', '#f0789c', '#8fd66b'];
  var nodes = [], links = [], byId = {};

  function flatten(node, parent, depth, color) {
    node.depth = depth;
    node.index = nodes.length;
    node.parent = parent || null;
    node.color = node.color || color;
    node.children = node.children || [];
    node.href = node.href || ('pages/' + node.id + '.html');
    node.baseRadius = depth === 0 ? 17 : depth === 1 ? 11 : depth === 2 ? 7 : 5;   // 参照视频：中心最大，逐层变小
    node.radius = node.baseRadius;
    // 轨道参数：半径、当前相位、角速度、轨道面倾角、倾角朝向
    node.orbitBase = 0; node.orbitR = 0; node.orbitTarget = 0;
    node.theta = 0; node.theta0 = 0; node.omega = 0; node.incl = 0; node.asc = 0; node.r0 = 0;
    // 三维位置、投影后的屏幕位置、远近
    node.wx = 0; node.wy = 0; node.wz = 0;
    node.x = 0; node.y = 0; node.depth3 = 0; node.ps = 1; node.dim = 1; node.inv = 1;
    node.state = depth === 0 ? 2 : 0;             // 0 未出现 1 正在伸出 2 已出现
    node.vis = 0; node.lab = 0; node.ringA = 0;   // 圆圈缩放、标签透明度、轨道光圈透明度
    if (byId[node.id]) console.warn('[wiki] Duplicate node id: ' + node.id);
    byId[node.id] = node;
    nodes.push(node);
    if (parent) links.push({ source: parent, target: node });
    node.children.forEach(function (child, i) {
      flatten(child, node, depth + 1, depth === 0 ? PALETTE[i % PALETTE.length] : node.color);
    });
  }
  flatten(root, null, 0, '#fff1c9');

  // ---------- 2. 开场时间表（秒） ----------
  var T = { beam: 0.8, impact: 2.0, pop: 2.15, lift: 3.3, liftDur: 1.1, grow: 4.5 };
  // 一颗星球分两步：螺旋着滑到自己的轨道并长大 → 名字出现；两步都完成才开始下一颗
  var STEP = { edge: 0.85, label: 0.3 };
  var MAX_GROW = 9;
  var INTRO_END = 7;

  // 给一组星球排好出场顺序：上一颗和它的名字都到位后，下一颗才开始；返回最后一颗结束的时间
  function scheduleKids(kids, start) {
    var t = start;
    kids.forEach(function (n) {
      n.dEdge = STEP.edge * (0.9 + rand() * 0.2);    // 每一步略有快慢，不那么像节拍器
      n.dLabel = STEP.label;
      n.tEdge = t;
      n.tLabel = n.tEdge + n.dEdge;                 // 星球完全到位后，名字才出现
      t = n.tLabel + n.dLabel + 0.04 + rand() * 0.12;   // 名字显示完，再开始下一颗
    });
    return t;
  }

  function schedule() {
    var end = scheduleKids(root.children, T.grow);  // 开场只出现中心圆圈直接连着的行星，小星球等聚焦后再伸出
    var span = end - T.grow;
    if (span > MAX_GROW) {                         // 行星很多时整体加快，顺序不变
      var k = MAX_GROW / span;
      root.children.forEach(function (n) {
        n.tEdge = T.grow + (n.tEdge - T.grow) * k;
        n.tLabel = T.grow + (n.tLabel - T.grow) * k;
        n.dEdge *= k; n.dLabel *= k;
      });
      end = T.grow + MAX_GROW;
    }
    INTRO_END = end + 0.75;
  }
  schedule();

  // ---------- 3. 建立 SVG 元素 ----------
  // 轨道面上的一层淡光
  var discGrad = make('radialGradient', { id: 'disc-grad' }, defs);
  make('stop', { offset: '0', 'stop-color': '#5fd4c4', 'stop-opacity': '.14' }, discGrad);
  make('stop', { offset: '.55', 'stop-color': '#5fd4c4', 'stop-opacity': '.05' }, discGrad);
  make('stop', { offset: '1', 'stop-color': '#5fd4c4', 'stop-opacity': '0' }, discGrad);
  var disc = make('ellipse', { 'class': 'disc', fill: 'url(#disc-grad)' }, orbitsG);

  function buildNode(n) {
    if (n.parent) {
      // 轨道光圈：后半圈暗、前半圈亮
      n.ring = make('g', { 'class': 'orbit', 'data-id': n.id }, orbitsG);
      n.ring.style.color = n.color;
      n.ringBack = make('path', { 'class': 'orbit-back' }, n.ring);
      n.ringFront = make('path', { 'class': 'orbit-front' }, n.ring);
      // 一条光线分几层：平时可见的细线，加上悬停时点亮的光束（宽而淡、中等、粗亮芯）
      n.ray = make('g', { 'class': 'ray' }, linksG);
      n.link = make('line', { 'class': 'link' }, n.ray);
      n.beamWide = make('line', { 'class': 'beam beam-wide', stroke: 'url(#beam-grad)' }, n.ray);
      n.beamMid = make('line', { 'class': 'beam beam-mid', stroke: 'url(#beam-grad)' }, n.ray);
      n.beamCore = make('line', { 'class': 'beam beam-core', stroke: 'url(#beam-grad)' }, n.ray);
    }
    var g = make('g', {
      'class': 'node' + (n === root ? ' is-home' : ''),
      'data-id': n.id, tabindex: '0', role: 'link', 'aria-label': n === root ? 'Replay the intro' : 'Open ' + n.label
    }, nodesG);
    g.style.color = n.color;
    // 文字和点击热区放进 textWrap：镜头缩放时按 1/zoom 反向放大，保持屏幕上的大小不变
    n.textWrap = make('g', {}, g);
    n.hit = make('circle', { 'class': 'node-hit' }, n.textWrap);
    n.text = make('text', { 'class': 'node-label', 'text-anchor': 'middle' }, n.textWrap);
    n.text.textContent = n.label;
    n.side = 2;                                   // 标签朝向：0 右 1 左 2 下 3 上
    n.inner = make('g', {}, g);
    // 每个圆圈自带一圈光晕，颜色跟着节点颜色走
    var gid = 'halo-' + n.id, grad = make('radialGradient', { id: gid }, defs);
    make('stop', { offset: '0', 'stop-color': n.color, 'stop-opacity': '.6' }, grad);
    make('stop', { offset: '.35', 'stop-color': n.color, 'stop-opacity': '.2' }, grad);
    make('stop', { offset: '1', 'stop-color': n.color, 'stop-opacity': '0' }, grad);
    n.halo = make('circle', { 'class': 'node-halo', fill: 'url(#' + gid + ')' }, n.inner);
    // 星球自己的环：后半圈画在球体后面，前半圈画在球体前面
    n.ringBackArc = make('path', { 'class': 'node-ring node-ring-back' }, n.inner);
    n.dot = make('circle', { 'class': 'node-dot', fill: n.color }, n.inner);
    n.ringFrontArc = make('path', { 'class': 'node-ring node-ring-front' }, n.inner);
    n.el = g;
  }
  nodes.slice().reverse().forEach(buildNode);

  // 圆圈和名字的大小参照视频里的关系图谱：1280 宽的窗口下中心约 34px、名字约 11px，并随窗口大小等比变化
  var U = 1;
  function sizeNodes() {
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      n.radius = n.baseRadius * U;
      n.dot.setAttribute('r', n.radius.toFixed(2));
      n.halo.setAttribute('r', (n.radius * (n === root ? 3.4 : 3)).toFixed(2));
      // 点击热区只比星球本身大一圈：星球之间不会重叠，热区也不会互相盖住
      n.hit.setAttribute('r', (n === root ? 28 : n.radius + (n.depth === 1 ? 4 : 2)).toFixed(2));
      // 星球环：躺在轨道面里的一个扁椭圆
      var rx = (n.radius * 2.05).toFixed(2), ry = (n.radius * 2.05 * SIN_T).toFixed(2);
      n.ringBackArc.setAttribute('d', 'M-' + rx + ' 0A' + rx + ' ' + ry + ' 0 0 1 ' + rx + ' 0');
      n.ringFrontArc.setAttribute('d', 'M-' + rx + ' 0A' + rx + ' ' + ry + ' 0 0 0 ' + rx + ' 0');
    }
  }
  sizeNodes();

  var motes = [];
  for (var m = 0; m < 22; m++) {
    var mote = make('circle', { r: (0.7 + Math.random() * 1.3).toFixed(2), fill: '#fff6dd' }, motesG);
    motes.push({
      el: mote, u: Math.random(), v: (Math.random() * 2 - 1) * 0.85,
      speed: 0.02 + Math.random() * 0.05, ph: Math.random() * 6.28, tw: 2 + Math.random() * 4,
      a: 0.35 + Math.random() * 0.5
    });
  }
  for (var r = 0; r < 24; r++) {
    var len = r % 2 ? 9 : 16;
    make('line', { x1: 0, y1: -36, x2: 0, y2: -(36 + len), transform: 'rotate(' + r * 15 + ')' }, rays);
  }

  // ---------- 小行星（纯装饰，不参与交互） ----------
  // 一圈稀疏的小行星、一条较密的小行星带、少量大一点的石块；各自按轨道半径快慢不同地绕中心转
  var DUST_OUTER = 520;
  var DUST_TONES = ['#5fd4c4', '#5fd4c4', '#5fd4c4', '#ffd98a', '#ffd98a', '#e9f2ed', '#ff8f66'];
  var dust = [];
  (function buildDust() {
    var rnd = makeRand(31415);
    function add(count, r0, r1, s0, s1, a0, a1) {
      for (var i = 0; i < count; i++) {
        var r = Math.sqrt(r0 * r0 + (r1 * r1 - r0 * r0) * rnd());      // 在圆环里按面积均匀分布
        var size = s0 + (s1 - s0) * rnd() * rnd();                      // 小的多、大的少
        var el = make('ellipse', {
          rx: size.toFixed(2), ry: (size * (0.55 + rnd() * 0.4)).toFixed(2),
          fill: DUST_TONES[Math.floor(rnd() * DUST_TONES.length)]
        }, dustG);
        dust.push({
          el: el, r: r, theta: rnd() * Math.PI * 2,
          omega: 0.07 * Math.pow(180 / r, 1.5) * (0.85 + rnd() * 0.3),
          h: (rnd() - 0.5) * 16, rot: Math.round(rnd() * 180),
          a: a0 + (a1 - a0) * rnd(), delay: rnd()
        });
      }
    }
    add(120, 78, DUST_OUTER, 1.0, 2.4, 0.4, 0.85);
    add(70, 258, 286, 1.1, 2.6, 0.5, 0.9);       // 小行星带在第二、第三条行星轨道之间
    add(16, 96, 500, 3.0, 5.5, 0.55, 0.85);
  })();

  function advanceDust(dt, appear) {
    for (var i = 0; i < dust.length; i++) {
      var d = dust[i];
      if (!reduceMotion) d.theta += d.omega * dt;
      var r = d.r * S, x = r * Math.cos(d.theta), z = r * Math.sin(d.theta), y = d.h * S;
      var dn = clamp((z * COS_T + y * SIN_T) / (DEPTH_REF * S), -1, 1);
      d.el.setAttribute('transform',
        'translate(' + x.toFixed(1) + ',' + (z * SIN_T - y * COS_T).toFixed(1) + ') rotate(' + d.rot + ') scale(' + (1 + 0.4 * dn).toFixed(2) + ')');
      var o = (d.a * (0.4 + 0.6 * (dn * 0.5 + 0.5)) * clamp01(appear * 1.6 - d.delay * 0.6)).toFixed(2);
      if (d._o !== o) { d._o = o; d.el.setAttribute('opacity', o); }   // 前面的亮、后面的暗
    }
  }

  // ---------- 4. 尺寸 ----------
  var viewW = 0, viewH = 0, cx = 0, cy = 0, S = 1, zoom = 1, panX = 0, panY = 0;
  var G = { x: 0, y: 0 };                         // 光束落地点（屏幕坐标）

  function applyScene() {
    scene.setAttribute('transform', 'translate(' + (cx + panX) + ',' + (cy + panY) + ') scale(' + zoom + ')');
    var inv = 1 / zoom;
    for (var i = 0; i < nodes.length; i++) nodes[i].inv = inv;
  }

  function measure() {
    viewW = window.innerWidth; viewH = window.innerHeight;
    cx = viewW / 2; cy = viewH / 2;
    S = Math.max(0.6, Math.min(1.15, Math.min(viewW / 1180, viewH / 780)));

    var gy = viewH * 0.74, gx = viewW * 0.44, k = (gx + 10) / (viewW + 20);
    G.x = gx; G.y = gy + 26 - 104 * k * (1 - k);

    var top = 'M -10 ' + (gy + 26) + ' Q ' + cx + ' ' + (gy - 26) + ' ' + (viewW + 10) + ' ' + (gy + 26);
    groundLine.setAttribute('d', top);
    groundFill.setAttribute('d', top + ' L ' + (viewW + 10) + ' ' + (viewH + 40) + ' L -10 ' + (viewH + 40) + ' Z');
    groundLineGrad.setAttribute('x2', viewW);
    groundFillGrad.setAttribute('y1', gy); groundFillGrad.setAttribute('y2', gy + 240);
    pool.setAttribute('cx', G.x); pool.setAttribute('cy', G.y);
    ripple.setAttribute('cx', G.x); ripple.setAttribute('cy', G.y);
    flash.setAttribute('cx', G.x); flash.setAttribute('cy', G.y);

    U = Math.max(0.85, Math.min(1.15, Math.min(viewW / 1280, viewH / 800)));
    svg.style.setProperty('--u', U.toFixed(3));
    sizeNodes();

    var far = 0;
    nodes.forEach(function (n) {
      if (n === root) return;
      n.orbitTarget = n.orbitBase * S;
      if (n.state === 2) n.orbitR = n.orbitTarget;
      if (n.parent === root && n.orbitTarget > far) far = n.orbitTarget;
    });
    disc.setAttribute('rx', (far * 1.3).toFixed(1));
    disc.setAttribute('ry', (far * 1.3 * SIN_T).toFixed(1));
    applyScene();
  }

  // ---------- 5. 轨道参数 ----------
  // 中心圆圈的子节点是行星，各自有不同半径的轨道；其余子节点是卫星，绕着自己的行星转。
  // 角度不完全均匀、距离长短不一，看起来更像一个自然形成的星系
  function initOrbits() {
    var rnd = makeRand(20260613);
    nodes.forEach(function (n) {
      if (n === root) return;
      var sib = n.parent.children, i = sib.indexOf(n), count = sib.length;
      if (n.parent === root) {
        // 行星：轨道半径拉开、相位均匀错开，并且同速旋转——彼此的相对位置永远不变，不会挤到一起或互相遮挡
        n.orbitBase = 140 + 88 * i + (rnd() - 0.5) * 8;
        n.theta0 = (i / count) * Math.PI * 2 + (rnd() - 0.5) * 0.24;
        n.omega = 0.04;
        n.incl = 0.04;                                // 所有行星轨道共面
        n.asc = 0.6;
      } else {
        // 小星球（卫星）：平铺在行星周围的一圈上，共用半径和轨道面，角度均匀错开
        // （随机数照旧消耗，只是不再用，这样行星的布局保持不变）
        var unusedA = (rnd() - 0.5) * 3, unusedB = (rnd() - 0.5) * 0.3;
        if (i === 0) { rnd(); rnd(); }
        n.orbitBase = MOON_ORBIT;
        // 起始角从「正下方偏 180°/n」起算：左右对称，而且不会有一颗正好压在行星正左右
        n.theta0 = Math.PI / 2 - Math.PI / count + (i / count) * Math.PI * 2;
        n.omega = MOON_OMEGA;
        n.incl = MOON_INCL;
        n.asc = 0;
      }
      n.theta = n.theta0;
    });
  }

  // ---------- 6. 视角：自动把整个星系收进窗口 ----------
  var autoFit = true, goalZ = 1, goalX = 0, goalY = 0, fitZ = 1, fitX = 0, fitY = 0, fitTick = 0;

  function fitTarget() {
    var reach = 0;
    nodes.forEach(function (n) {
      if (n === root) return;
      var sum = 0;
      for (var p = n; p !== root; p = p.parent) {
        if (p.parent === root || p.state >= 1) sum += p.orbitTarget;   // 只算会出现的：行星，以及已经伸出来的小星球
      }
      if (sum > reach) reach = sum;
    });
    if (DUST_OUTER * S * 0.92 > reach) reach = DUST_OUTER * S * 0.92;   // 把小行星也算进去
    reach += 34 * S;
    var ex = reach, ey = reach * (SIN_T + 0.14);
    var padX = Math.min(120, viewW * 0.16);          // 给标签留的边（屏幕像素）
    var padTop = Math.min(76, viewH * 0.1), padBottom = Math.min(70, viewH * 0.09);
    var z = Math.min(
      (viewW / 2 - padX) / ex,
      (viewH / 2 - padBottom) / ey,
      (viewH / 2 - padTop) / ey,
      1
    );
    fitZ = Math.max(0.5, z);                         // 至少 0.5 倍：再远星球就挤在一起，点击热区会互相盖住
    fitX = 0;
    fitY = (padTop - padBottom) / 2;
  }

  // 镜头按时间平滑靠近目标（rate 越大越快），与帧率无关
  function easeCamera(rate) {
    var dz = goalZ - zoom, dx = goalX - panX, dy = goalY - panY;
    if (Math.abs(dz) < 0.0005 && Math.abs(dx) < 0.2 && Math.abs(dy) < 0.2) return;
    var k = 1 - Math.exp(-rate * frameDt);
    zoom += dz * k; panX += dx * k; panY += dy * k;
    applyScene();
  }

  function fitNow() {
    fitTarget();
    goalZ = fitZ; goalX = fitX; goalY = fitY;
  }

  // ---------- 7. 开场动画 ----------
  function renderBeam(sx, sy, p, alpha, t) {
    if (alpha <= 0 || p <= 0) { beamG.setAttribute('opacity', '0'); return; }
    beamG.setAttribute('opacity', (alpha * (0.88 + 0.12 * Math.sin(t * 5))).toFixed(3));
    var dx = G.x - sx, dy = G.y - sy, dist = Math.sqrt(dx * dx + dy * dy) || 1;
    var ux = dx / dist, uy = dy / dist, px = -uy, py = ux;
    var r0 = 24, len = Math.max(0, dist - r0) * p;
    var x1 = sx + ux * r0, y1 = sy + uy * r0, x2 = x1 + ux * len, y2 = y1 + uy * len;
    var ws = 5, we = 8 + 44 * p;
    cone.setAttribute('points',
      (x1 + px * ws).toFixed(1) + ',' + (y1 + py * ws).toFixed(1) + ' ' +
      (x2 + px * we).toFixed(1) + ',' + (y2 + py * we).toFixed(1) + ' ' +
      (x2 - px * we).toFixed(1) + ',' + (y2 - py * we).toFixed(1) + ' ' +
      (x1 - px * ws).toFixed(1) + ',' + (y1 - py * ws).toFixed(1));
    beamGrad.setAttribute('x1', x1); beamGrad.setAttribute('y1', y1);
    beamGrad.setAttribute('x2', x2); beamGrad.setAttribute('y2', y2);
    core.setAttribute('x1', x1); core.setAttribute('y1', y1);
    core.setAttribute('x2', x2); core.setAttribute('y2', y2);
    for (var i = 0; i < motes.length; i++) {
      var q = motes[i], u = (q.u + t * q.speed) % 1, hw = ws + (we - ws) * u;
      q.el.setAttribute('cx', (x1 + ux * len * u + px * q.v * hw).toFixed(1));
      q.el.setAttribute('cy', (y1 + uy * len * u + py * q.v * hw).toFixed(1));
      q.el.setAttribute('opacity', (q.a * (0.45 + 0.55 * Math.sin(t * q.tw + q.ph)) * Math.min(1, p * 3)).toFixed(3));
    }
  }

  // 一颗星球的出场：从父节点边缘冒出来，螺旋着滑到自己的轨道并长大，轨道光圈随之展开；到位后名字才出现
  function emerge(n, t) {
    if (n.state === 0 && t >= n.tEdge) {
      n.state = 1;
      n.r0 = n.parent.radius * 1.3 + 8;
      n.theta = n.theta0 - 1.1;
    }
    if (n.state === 1) {
      var e = clamp01((t - n.tEdge) / n.dEdge);
      n.orbitR = n.r0 + (n.orbitTarget - n.r0) * easeSpring(e);   // 慢起步，到位后稍微冲过头一点再回来
      n.theta = n.theta0 - 1.1 * (1 - easeOutCubic(e));
      n.vis = e < 0.55 ? 0.25 + 0.75 * easeOutCubic(e / 0.55) : 1 + 0.1 * Math.sin(Math.PI * (e - 0.55) / 0.45);
      n.ringA = clamp01((e - 0.5) / 0.5);
      n.lab = 0;
      if (e >= 1) {
        n.state = 2; n.orbitR = n.orbitTarget; n.theta = n.theta0; n.vis = 1; n.ringA = 1;
      }
    }
    if (n.state === 2) n.lab = clamp01((t - n.tLabel) / n.dLabel);
  }

  function renderIntro(t) {
    // 太阳：淡入，之后缩到左上角成为站点标记
    var sunIn = easeOutCubic(clamp01(t / 1.0));
    var lift = easeInOutCubic(clamp01((t - T.lift) / T.liftDur));
    var sx = lerp(viewW * 0.115, 38, lift), sy = lerp(viewH * 0.17, 36, lift);
    var sc = lerp(0.55, 1, sunIn) * lerp(1, 0.32, lift);
    sun.setAttribute('transform', 'translate(' + sx.toFixed(2) + ',' + sy.toFixed(2) + ') scale(' + sc.toFixed(4) + ')');
    sun.setAttribute('opacity', sunIn.toFixed(3));
    rays.setAttribute('transform', 'rotate(' + (t * 7).toFixed(2) + ')');
    rays.setAttribute('opacity', (1 - lift).toFixed(3));

    // 光束：从太阳斜射到地面
    var bp = easeInOutCubic(clamp01((t - T.beam) / (T.impact - T.beam)));
    var beamA = clamp01((t - T.beam) / 0.2) * (1 - clamp01((t - T.lift + 0.1) / 0.8));
    renderBeam(sx, sy, bp, beamA, t);

    // 地面：被照亮后出现，随后下沉淡出
    var gi = clamp01((t - T.impact) / 0.5);
    ground.setAttribute('opacity', (gi * (1 - lift)).toFixed(3));
    ground.setAttribute('transform', 'translate(0,' + (lift * 70).toFixed(1) + ')');
    pool.setAttribute('opacity', (gi * (1 - lift) * 0.9).toFixed(3));

    var ft = (t - T.impact) / 0.7;
    flash.setAttribute('opacity', ft < 0 || ft > 1 ? '0' : (Math.sin(Math.PI * ft) * 0.9).toFixed(3));
    flash.setAttribute('r', (30 + 90 * easeOutCubic(clamp01(ft))).toFixed(1));
    var rt = (t - T.impact) / 1.2;
    ripple.setAttribute('opacity', rt < 0 || rt > 1 ? '0' : ((1 - rt) * 0.7).toFixed(3));
    ripple.setAttribute('rx', (12 + 150 * easeOutCubic(clamp01(rt))).toFixed(1));
    ripple.setAttribute('ry', (3 + 26 * easeOutCubic(clamp01(rt))).toFixed(1));

    // 中心圆圈（Desktop）：落地点弹出，再升到画面中央
    root.x = lerp(G.x - cx, 0, lift);
    root.y = lerp(G.y - cy, 0, lift);
    root.vis = easeOutBack(clamp01((t - T.pop) / 0.6));
    root.lab = clamp01((t - T.pop - 0.35) / 0.4);

    // 行星一颗一颗来，从中心边缘冒出来，螺旋着滑到自己的轨道并长大；到位后名字才出现，名字显示完，下一个才开始
    root.children.forEach(function (n) { emerge(n, t); });

    if (t >= INTRO_END - 0.6) document.body.classList.add('chrome-on');
  }

  // ---------- 8. 位置：三维轨道 → 屏幕 ----------
  // 轨道面内：u = (cos Ω, 0, sin Ω)，w = (−sin Ω, 0, cos Ω)；轨道面绕 u 倾斜 incl。
  // 星球相对父节点的位置 = r·cosθ·u + r·sinθ·(cos i·w + sin i·Ŷ)
  function place(n) {
    var p = n.parent, r = n.orbitR;
    var cu = Math.cos(n.theta), su = Math.sin(n.theta);
    var ax = Math.cos(n.asc), az = Math.sin(n.asc), ci = Math.cos(n.incl), si = Math.sin(n.incl);
    n.wx = p.wx + r * (cu * ax - su * ci * az);
    n.wy = p.wy + r * su * si;
    n.wz = p.wz + r * (cu * az + su * ci * ax);
  }

  // 鼠标指着的星球（连同绕着它的小星球）停下来，方便悬停和点击；移开后再继续公转。
  // 聚焦的行星自己也停住，镜头对着它；它的小星球照常公转——绕到前面大而亮，绕到后面小而暗
  function isHeld(n) {
    if (n === focus) return true;
    for (var p = n; p; p = p.parent) if (p === hoverNode) return true;
    return false;
  }

  function ringPoint(n, a) {
    var cu = Math.cos(a), su = Math.sin(a);
    var ax = Math.cos(n.asc), az = Math.sin(n.asc), ci = Math.cos(n.incl), si = Math.sin(n.incl);
    var x = n.orbitR * (cu * ax - su * ci * az), y = n.orbitR * su * si, z = n.orbitR * (cu * az + su * ci * ax);
    return { x: x, y: z * SIN_T - y * COS_T, d: z * COS_T + y * SIN_T };
  }

  function advance(dt) {
    var i, n;
    for (i = 0; i < nodes.length; i++) {
      n = nodes[i];
      if (n === root) { n.wx = 0; n.wy = 0; n.wz = 0; continue; }
      if (n.state === 2 && !n.dragging && !reduceMotion && !isHeld(n)) n.theta += n.omega * dt;   // 沿轨道公转
      place(n);
    }
    for (i = 0; i < nodes.length; i++) {
      n = nodes[i];
      if (n !== root || mode !== 'intro') { n.x = n.wx; n.y = n.wz * SIN_T - n.wy * COS_T; }
      n.depth3 = n.wz * COS_T + n.wy * SIN_T;            // 朝向镜头的距离：越大越近
      // 小星球按「相对自己行星」的前后位置算大小和明暗：不管行星在星系哪一头，绕到前面都大而亮
      var isMoon = !!n.parent && n.parent !== root;
      var dn = clamp((isMoon ? n.depth3 - n.parent.depth3 : n.depth3) / ((isMoon ? MOON_DEPTH_REF : DEPTH_REF) * S), -1, 1);
      n.ps = 1 + 0.3 * dn;                               // 近大远小
      n.dim = 0.6 + 0.4 * (dn * 0.5 + 0.5);              // 远处的星球暗一些
    }
  }

  // 轨道光圈：按当前半径重算路径（半径不变时不重算）；卫星的轨道跟着母星移动
  function updateRing(n) {
    if (n.parent !== root) n.ring.setAttribute('transform', 'translate(' + n.parent.x.toFixed(2) + ',' + n.parent.y.toFixed(2) + ')');
    if (n._ringR === n.orbitR) return;
    n._ringR = n.orbitR;
    // 深度为 0 的位置把轨道分成前后两半
    var A = Math.sin(n.asc) * COS_T, B = Math.cos(n.incl) * Math.cos(n.asc) * COS_T + Math.sin(n.incl) * SIN_T;
    var th0 = Math.atan2(-A, B);
    var firstFront = ringPoint(n, th0 + Math.PI / 2).d >= 0;
    var N = 40, d1 = '', d2 = '';
    for (var k = 0; k <= N; k++) {
      var p1 = ringPoint(n, th0 + Math.PI * k / N), p2 = ringPoint(n, th0 + Math.PI + Math.PI * k / N);
      d1 += (k ? 'L' : 'M') + p1.x.toFixed(1) + ' ' + p1.y.toFixed(1);
      d2 += (k ? 'L' : 'M') + p2.x.toFixed(1) + ' ' + p2.y.toFixed(1);
    }
    n.ringBack.setAttribute('d', firstFront ? d2 : d1);
    n.ringFront.setAttribute('d', firstFront ? d1 : d2);
  }

  // 标签放在圆圈背对父节点的一侧，避免连线从字上穿过；出现时从圆圈向外滑一小段
  function placeLabel(n) {
    var q = 2;                                     // 中心圆圈的名字固定在下方
    if (n.parent) {
      var dx = n.x - n.parent.x, dy = n.y - n.parent.y;
      q = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : 1) : (dy > 0 ? 2 : 3);
      if (q !== n.side) {                          // 留一点余量，标签不会在边界上来回跳
        var cur = n.side, keep = false;
        if (cur === 0 && dx > 0 && Math.abs(dx) > Math.abs(dy) * 0.8) keep = true;
        if (cur === 1 && dx < 0 && Math.abs(dx) > Math.abs(dy) * 0.8) keep = true;
        if (cur === 2 && dy > 0 && Math.abs(dy) > Math.abs(dx) * 0.8) keep = true;
        if (cur === 3 && dy < 0 && Math.abs(dy) > Math.abs(dx) * 0.8) keep = true;
        if (!keep) n.side = q;
      }
      q = n.side;
    }
    var lab = n.lab >= 1 ? 1 : n.lab;
    var key = q + ':' + n.radius + ':' + lab.toFixed(2);
    if (n._lk === key) return;
    n._lk = key;
    var r = n.radius, slide = (1 - lab) * 5, x = 0, y = r + 18 - slide, anchor = 'middle';
    if (q === 0) { x = r + 10 - slide; y = 5; anchor = 'start'; }
    else if (q === 1) { x = -(r + 10) + slide; y = 5; anchor = 'end'; }
    else if (q === 3) { y = -(r + 11) + slide; }
    n.text.setAttribute('x', x.toFixed(2));
    n.text.setAttribute('y', y.toFixed(2));
    n.text.setAttribute('text-anchor', anchor);
  }

  function setLine(el, x1, y1, x2, y2) {
    el.setAttribute('x1', x1); el.setAttribute('y1', y1);
    el.setAttribute('x2', x2); el.setAttribute('y2', y2);
  }

  var order = nodes.slice(), orderKey = '', lastReorder = 0;

  function draw() {
    // 按远近排序：远的先画，中心星体夹在中间，近的盖在上面
    order.sort(function (a, b) { return a.depth3 - b.depth3; });
    var key = '';
    for (var k = 0; k < order.length; k++) key += order[k].index + ',';
    var active = document.activeElement;
    var focused = active && active.classList && active.classList.contains('node');
    if (key !== orderKey && !focused && performance.now() - lastReorder > 400) {   // 正在用键盘操作某个圆圈时不动它的位置；重排不要太频繁
      lastReorder = performance.now();
      orderKey = key;
      for (k = 0; k < order.length; k++) nodesG.appendChild(order[k].el);
    }

    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i], x = n.x, y = n.y;
      n.el.setAttribute('transform', 'translate(' + x.toFixed(2) + ',' + y.toFixed(2) + ')');
      var s = n.vis * n.inv * n.ps;
      if (n._s !== s) {
        n._s = s;
        n.inner.setAttribute('transform', s === 1 ? '' : 'scale(' + s.toFixed(4) + ')');
        n.el.style.opacity = n.vis <= 0 ? '0' : '';
        n.el.style.pointerEvents = n.vis <= 0 ? 'none' : '';   // 还没出现的小星球不拦截鼠标
      }
      var dim = n.state === 2 ? n.dim.toFixed(2) : '1';
      if (n._dim !== dim) { n._dim = dim; n.inner.setAttribute('opacity', dim); }
      if (n._inv !== n.inv) {
        n._inv = n.inv;
        n.textWrap.setAttribute('transform', 'scale(' + n.inv.toFixed(4) + ')');
      }
      if (n._lab !== n.lab) {
        n._lab = n.lab;
        n.text.style.opacity = n.lab >= 1 ? '' : n.lab.toFixed(3);
      }
      placeLabel(n);
      if (n.parent) {
        updateRing(n);
        var p = n.parent, px = p.x.toFixed(2), py = p.y.toFixed(2), sx = x.toFixed(2), sy = y.toFixed(2);
        setLine(n.link, px, py, sx, sy);
        setLine(n.beamWide, px, py, sx, sy);
        setLine(n.beamMid, px, py, sx, sy);
        setLine(n.beamCore, px, py, sx, sy);
        var on = n.state === 0 ? '0' : '';
        if (n._on !== on) { n._on = on; n.ray.style.opacity = on; }
        var ra = n.state === 0 ? '0' : (n.ringA >= 1 ? '' : n.ringA.toFixed(2));
        // 同一颗行星的小星球共用一个半径，轨道光圈只画一圈（被拖到别的半径上的那颗单独画）
        if (n.parent !== root && n !== n.parent.children[0] && Math.abs(n.orbitR - n.parent.children[0].orbitR) < 0.5) ra = '0';
        if (n._ra !== ra) { n._ra = ra; n.ring.style.opacity = ra; }
      }
    }
  }

  // ---------- 9. 主循环 ----------
  var mode = 'intro', t0 = null, lastNow = null, frameDt = 0;

  function finishIntro() {
    mode = 'live';
    svg.classList.remove('is-intro');
    document.body.classList.add('chrome-on');
    beamG.style.display = 'none'; ground.style.display = 'none'; flash.style.display = 'none';
    root.children.forEach(function (n) { n.state = 2; n.vis = 1; n.lab = 1; n.ringA = 1; n.orbitR = n.orbitTarget; });
  }

  function frame(now) {
    var dt = lastNow === null ? 0 : Math.min(0.1, (now - lastNow) / 1000);
    lastNow = now;
    frameDt = dt;
    if (mode === 'intro') {
      if (t0 === null) t0 = now;
      var t = (now - t0) / 1000;
      renderIntro(Math.min(t, INTRO_END));
      advance(dt);
      advanceDust(dt, clamp01((t - T.grow - 0.2) / 2.2));   // 星球开始出现后，小行星陆续浮现
      if (t >= T.grow) { fitNow(); easeCamera(3.1); }
      if (t >= INTRO_END) finishIntro();
    } else {
      advance(dt);
      advanceDust(dt, 1);
      stepFocus(now);
      if (focus) {
        // 镜头推近，并把聚焦的星球放到画面中央
        goalZ = FOCUS_ZOOM;
        goalX = -focus.x * FOCUS_ZOOM;
        goalY = -focus.y * FOCUS_ZOOM + (Math.min(76, viewH * 0.1) - Math.min(70, viewH * 0.09)) / 2;
        easeCamera(5.6);
      } else {
        if (autoFit && ++fitTick % 20 === 0) {      // 星系明显变大时才调整镜头，避免画面一直抖
          fitTarget();
          if (Math.abs(fitZ - goalZ) > goalZ * 0.04) { goalZ = fitZ; goalX = fitX; goalY = fitY; }
        }
        if (autoFit) easeCamera(4.4);
      }
    }
    updateHover();
    draw();
    requestAnimationFrame(frame);
  }

  // ---------- 聚焦：点一颗星球，镜头推近，它再一颗一颗伸出自己的小星球 ----------
  var focus = null, focusT0 = 0;
  var FOCUS_ZOOM = 2.4;
  var hintEl = document.querySelector('.chrome-hint');
  var HINT_OVERVIEW = hintEl ? hintEl.textContent : '';
  var HINT_FOCUS = 'Click a moon to open its section · Click the planet again for its page · Click empty space to go back';

  function setFocus(n) {
    if (focus === n) return;
    if (focus) {
      focus.children.forEach(function (c) {          // 原来的小星球缩回去
        if (c.state !== 0) { c.state = 3; c.tRetract = performance.now(); }
      });
    }
    focus = n;
    svg.classList.toggle('has-focus', !!n);
    nodes.forEach(function (o) {
      o.el.classList.toggle('is-focus', o === n);
      o.el.classList.toggle('is-moon', !!n && o.parent === n);
    });
    if (n) {
      focusT0 = performance.now();
      scheduleKids(n.children, 0.6);                 // 镜头开始推近后，小星球再依次伸出
      n.children.forEach(function (c) {
        c.state = 0; c.vis = 0; c.lab = 0; c.ringA = 0;
        c.orbitR = c.orbitTarget; c.theta = c.theta0;
      });
    } else {
      autoFit = true; fitNow();
    }
    if (hintEl) hintEl.textContent = n ? HINT_FOCUS : HINT_OVERVIEW;
  }

  function stepFocus(now) {
    var i, n;
    for (i = 0; i < nodes.length; i++) {              // 正在缩回去的小星球
      n = nodes[i];
      if (n.state !== 3) continue;
      var k = 1 - clamp01((now - n.tRetract) / 260);
      n.vis = k; n.lab = k; n.ringA = k;
      if (k <= 0) { n.state = 0; n.vis = 0; }
    }
    if (!focus) return;
    var tf = (now - focusT0) / 1000;
    for (i = 0; i < focus.children.length; i++) {
      n = focus.children[i];
      if (n.state === 3) n.state = 0;
      if (n.state !== 2 || n.lab < 1) emerge(n, tf);
    }
  }

  // 点一下星球：没聚焦的先聚焦；已经聚焦的再点一次、或点它的小星球，才跳转
  function activate(n) {
    if (mode !== 'live') return;
    if (n === root) { replay(); return; }             // 点中心的 Desktop：重播开场
    if (n === focus || n.parent === focus) { open(n); return; }
    setFocus(n);
  }

  function skipIntro() {
    if (mode === 'intro' && t0 !== null) t0 = performance.now() - INTRO_END * 1000;
  }

  function replay() {
    mode = 'intro'; t0 = null;
    focus = null;
    svg.classList.remove('has-focus');
    nodes.forEach(function (n) { n.el.classList.remove('is-focus', 'is-moon'); });
    if (hintEl) hintEl.textContent = HINT_OVERVIEW;
    autoFit = true; zoom = 1; panX = 0; panY = 0; goalZ = 1; goalX = 0; goalY = 0;
    applyScene();
    initOrbits();
    nodes.forEach(function (n) {
      n.state = n === root ? 2 : 0;
      n.vis = 0; n.lab = 0; n.ringA = 0;
      if (n !== root) n.orbitR = n.orbitTarget;
    });
    beamG.style.display = ''; ground.style.display = ''; flash.style.display = '';
    setHover(null);
    svg.classList.add('is-intro');
    document.body.classList.remove('chrome-on');
  }

  // ---------- 10. 交互：悬停高亮、点击跳转、拖拽调整轨道、平移、缩放 ----------
  var pointer = null, hoverNode = null;            // 鼠标在页面上的位置、当前悬停的圆圈

  function setHover(n) {
    if (mode !== 'live') return;
    hoverNode = n;
    svg.classList.toggle('has-hover', !!n);
    var lit = {};                                  // 从中心到悬停圆圈的整条路径
    for (var p = n; p; p = p.parent) lit[p.id] = true;      // 包含中心圆圈本身，它保持明亮
    nodes.forEach(function (o) {
      var onPath = !!n && !!lit[o.id];
      o.el.classList.toggle('is-active', o === n);
      o.el.classList.toggle('is-related', onPath);
      if (o.ray) o.ray.classList.toggle('is-lit', onPath);
      if (o.ring) o.ring.classList.toggle('is-lit', onPath);
    });
  }

  function open(n) {
    if (n === root) { replay(); return; }             // 点中心的 Desktop：重播开场
    var path = [];
    for (var p = n; p; p = p.parent) path.unshift(p.label);
    if (window.WikiLoader) window.WikiLoader.go({ url: n.href, label: n.label, path: path, color: n.color });
    else window.location.href = n.href;
  }

  function scenePoint(e) {
    var box = svg.getBoundingClientRect();
    return { x: (e.clientX - box.left - cx - panX) / zoom, y: (e.clientY - box.top - cy - panY) / zoom };
  }

  // 拖拽：按下后在整个窗口上监听移动和松开，指针移出圆圈也不会丢。
  // 拖动一颗星球会改变它所在轨道的半径
  var drag = null;

  function dragTo(n, e) {
    var p = scenePoint(e), P = n.parent;
    var X = p.x - P.x, Z = (p.y - P.y) / SIN_T;        // 把指针换算回轨道面上的位置
    var lo = P === root ? 110 * S : P.radius * 1.8 + 12, hi = P === root ? 560 * S : 170 * S;
    n.orbitTarget = clamp(Math.sqrt(X * X + Z * Z), lo, hi);
    n.orbitR = n.orbitTarget;
  }

  function onDragMove(e) {
    if (!drag || drag.moved) return;
    var n = drag.node;
    if (Math.sqrt(Math.pow(e.clientX - drag.x, 2) + Math.pow(e.clientY - drag.y, 2)) < 5) return;
    if (n === root) return;                           // 中心圆圈固定在中央
    drag.moved = true;
    n.dragging = true;
    autoFit = false;
    dragTo(n, e);
  }

  function onDragEnd(e) {
    if (!drag) return;
    var n = drag.node, moved = drag.moved;
    n.dragging = false;
    drag = null;
    window.removeEventListener('pointermove', onDragMove);
    window.removeEventListener('pointerup', onDragEnd);
    window.removeEventListener('pointercancel', onDragEnd);
    try { n.el.releasePointerCapture(e.pointerId); } catch (err) {}
    if (!moved && e.type === 'pointerup') activate(n);   // 没拖动就是点击
  }

  nodes.forEach(function (n) {
    n.el.addEventListener('focus', function () { setHover(n); });
    n.el.addEventListener('blur', function () { setHover(null); });

    n.el.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.stopPropagation();
      drag = { node: n, x: e.clientX, y: e.clientY, moved: false };
      try { n.el.setPointerCapture(e.pointerId); } catch (err) {}
      window.addEventListener('pointermove', onDragMove);
      window.addEventListener('pointerup', onDragEnd);
      window.addEventListener('pointercancel', onDragEnd);
    });

    n.el.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(n); }
    });
  });

  // 悬停不靠移入/移出事件，而是每帧按鼠标位置重新判断：星球在动、前后顺序也在变，事件会漏掉
  // 位置在整页上记录，只有鼠标真正离开页面时才清空（图谱内部重排圆圈时浏览器会误报移出）
  document.addEventListener('pointermove', function (e) { pointer = { x: e.clientX, y: e.clientY }; });
  document.documentElement.addEventListener('pointerleave', function () { pointer = null; });

  function updateHover() {
    if (mode !== 'live') return;
    if (drag && drag.moved) return;                    // 拖拽中保持不变
    var n = null;
    if (pointer) {
      var el = document.elementFromPoint(pointer.x, pointer.y);
      var g = el && el.closest ? el.closest('.node') : null;
      n = g ? byId[g.getAttribute('data-id')] : null;
    } else {
      var a = document.activeElement;                  // 鼠标不在图上时，用键盘聚焦的圆圈
      n = a && a.classList && a.classList.contains('node') ? byId[a.getAttribute('data-id')] : null;
    }
    if (n !== hoverNode) setHover(n);
  }

  var bgPointers = {}, pinch = null, panDrag = null;
  function bgList() { return Object.keys(bgPointers).map(function (k) { return bgPointers[k]; }); }

  svg.addEventListener('pointerdown', function (e) {
    if (mode === 'intro') { skipIntro(); return; }
    if (focus) { setFocus(null); return; }           // 聚焦时点空白处：回到全景
    if (e.target.closest && e.target.closest('.node')) return;
    bgPointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    try { svg.setPointerCapture(e.pointerId); } catch (err) {}
    var list = bgList();
    if (list.length === 1) {
      panDrag = { x: e.clientX, y: e.clientY, px: panX, py: panY };
      autoFit = false;
      svg.classList.add('is-panning');
    } else if (list.length === 2) {
      panDrag = null;
      pinch = { d: Math.sqrt(Math.pow(list[0].x - list[1].x, 2) + Math.pow(list[0].y - list[1].y, 2)) };
    }
  });
  svg.addEventListener('pointermove', function (e) {
    if (!bgPointers[e.pointerId]) return;
    bgPointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    var list = bgList();
    if (list.length === 2 && pinch) {
      var d = Math.sqrt(Math.pow(list[0].x - list[1].x, 2) + Math.pow(list[0].y - list[1].y, 2));
      if (pinch.d > 0) zoomAt((list[0].x + list[1].x) / 2, (list[0].y + list[1].y) / 2, d / pinch.d);
      pinch.d = d;
    } else if (list.length === 1 && panDrag) {
      panX = panDrag.px + (e.clientX - panDrag.x);
      panY = panDrag.py + (e.clientY - panDrag.y);
      applyScene();
    }
  });
  function bgEnd(e) {
    if (!bgPointers[e.pointerId]) return;
    delete bgPointers[e.pointerId];
    var list = bgList();
    if (list.length < 2) pinch = null;
    if (list.length === 1) panDrag = { x: list[0].x, y: list[0].y, px: panX, py: panY };
    if (!list.length) { panDrag = null; svg.classList.remove('is-panning'); }
  }
  svg.addEventListener('pointerup', bgEnd);
  svg.addEventListener('pointercancel', bgEnd);

  function zoomAt(clientX, clientY, factor) {
    var box = svg.getBoundingClientRect();
    var x = clientX - box.left, y = clientY - box.top;
    var z = Math.max(0.5, Math.min(3, zoom * factor)), k = z / zoom;
    panX = x - cx - (x - cx - panX) * k;
    panY = y - cy - (y - cy - panY) * k;
    zoom = z;
    applyScene();
  }
  svg.addEventListener('wheel', function (e) {
    e.preventDefault();
    if (mode !== 'live' || focus) return;
    autoFit = false;
    zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015));
  }, { passive: false });

  $('replay').addEventListener('click', replay);
  var fitBtn = $('fit');
  if (fitBtn) fitBtn.addEventListener('click', function () { setFocus(null); autoFit = true; fitNow(); });
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape') setFocus(null); });
  $('brand-year').textContent = 'iGEM ' + (data.year || '');
  $('brand-name').textContent = data.team || '';
  $('brand-link').addEventListener('click', function (e) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (byId.home) open(byId.home); else replay();
  });
  if (byId.home) $('brand-link').setAttribute('href', byId.home.href);

  window.addEventListener('resize', function () {
    var hidden = viewW < 200 || viewH < 150;         // 之前是否处于不可见或极小的状态
    measure();
    if (mode === 'live' && autoFit) {
      fitNow();
      if (hidden) {                                  // 从不可见恢复到可见：直接对好镜头，不做拉远过渡
        zoom = goalZ; panX = goalX; panY = goalY;
        applyScene();
      }
    }
  });

  // ---------- 11. 启动 ----------
  initOrbits();
  measure();
  if (reduceMotion || wantSkip) {
    // 不播开场：直接显示完整的星系，并把镜头对好
    renderIntro(INTRO_END);
    finishIntro();
    fitNow();
    zoom = goalZ; panX = goalX; panY = goalY;
    applyScene();
  }
  requestAnimationFrame(frame);
})();
