/*
 * 页面之间的加载过渡。
 *   WikiLoader.go({ url, label, path, color })  跳转前：盖上过渡层，进度条走完后跳转
 *   到达新页面时本脚本自动读取标记，先显示走完的进度条，再淡出
 * 每个页面都要在 <body> 开头第一行引用本文件。
 */
(function () {
  'use strict';

  var KEY = 'igem-wiki-transit';
  var MAX_AGE = 20000;
  var ORIGIN = { x: 38, y: 36 };            // 左上角太阳的中心
  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function save(info) {
    var raw = KEY + ':' + JSON.stringify(info);
    try { window.name = raw; } catch (e) {}
    try { sessionStorage.setItem(KEY, raw); } catch (e) {}
  }

  function take() {
    var raw = null;
    try { raw = sessionStorage.getItem(KEY); } catch (e) {}
    if (!raw) { try { raw = window.name || ''; } catch (e) {} }
    try { sessionStorage.removeItem(KEY); } catch (e) {}
    try { if (window.name && window.name.indexOf(KEY + ':') === 0) window.name = ''; } catch (e) {}
    if (!raw || raw.indexOf(KEY + ':') !== 0) return null;
    try {
      var info = JSON.parse(raw.slice(KEY.length + 1));
      return info && Date.now() - info.t < MAX_AGE ? info : null;
    } catch (e) { return null; }
  }

  function pad3(n) { return ('00' + n).slice(-3); }

  // 跳转时给页面地址加上版本参数：浏览器里可能缓存着旧版页面文件，
  // 加了参数就会重新向服务器要最新的页面，而不是用旧的那一份。
  var VERSION = 'v=2';
  function fresh(url) {
    var hash = '';
    var i = url.indexOf('#');
    if (i >= 0) { hash = url.slice(i); url = url.slice(0, i); }
    var q = url.indexOf('?');
    if (q >= 0 && ('&' + url.slice(q + 1) + '&').indexOf('&' + VERSION + '&') >= 0) return url + hash;   // 已经带版本参数就不再加
    return url + (q >= 0 ? '&' : '?') + VERSION + hash;
  }

  function build(info) {
    var ov = document.createElement('div');
    ov.className = 'wl';
    ov.setAttribute('role', 'status');

    var path = info.path && info.path.length ? info.path : [info.label];
    var html = '<span class="wl-corner" aria-hidden="true"></span><span class="wl-beam" aria-hidden="true"></span>';
    html += '<div class="wl-card"><p class="wl-eyebrow">Opening</p><p class="wl-title"></p><p class="wl-path"></p>';
    html += '<div class="wl-track" aria-hidden="true"><span class="wl-rail"></span><span class="wl-fill"></span>';
    for (var i = 0; i < path.length; i++) {
      var at = path.length > 1 ? (i / (path.length - 1)) * 100 : 100;
      html += '<span class="wl-way' + (i === path.length - 1 ? ' is-last' : '') + '" style="left:' + at.toFixed(2) + '%"></span>';
    }
    html += '<span class="wl-sun"></span></div>';
    html += '<div class="wl-meta"><span>Loading page</span><span class="wl-pct">000%</span></div></div>';
    ov.innerHTML = html;

    ov.querySelector('.wl-title').textContent = info.label || '';
    ov.querySelector('.wl-path').textContent = path.join('  /  ');
    if (info.color) ov.style.setProperty('--c', info.color);

    ov.pct = ov.querySelector('.wl-pct');
    ov.sun = ov.querySelector('.wl-sun');
    ov.beam = reduceMotion ? null : ov.querySelector('.wl-beam');
    ov.ways = Array.prototype.slice.call(ov.querySelectorAll('.wl-way'));
    return ov;
  }

  function render(ov, p) {
    ov.style.setProperty('--p', (p * 100).toFixed(2) + '%');
    ov.pct.textContent = pad3(Math.round(p * 100)) + '%';
    var n = ov.ways.length;
    for (var i = 0; i < n; i++) {
      ov.ways[i].classList.toggle('is-lit', p >= (n > 1 ? i / (n - 1) : 1) - 0.002);
    }
    if (ov.beam) {
      var r = ov.sun.getBoundingClientRect();
      var hx = r.left + r.width / 2 - ORIGIN.x, hy = r.top + r.height / 2 - ORIGIN.y;
      ov.beam.style.width = Math.max(0, Math.hypot(hx, hy) - 4).toFixed(1) + 'px';
      ov.beam.style.transform = 'rotate(' + (Math.atan2(hy, hx) * 180 / Math.PI).toFixed(2) + 'deg)';
    }
  }

  function go(info) {
    if (!document.body) { window.location.href = fresh(info.url); return; }
    info.t = Date.now();
    var ov = build(info);
    document.body.appendChild(ov);
    void ov.offsetWidth;                       // 先让初始状态生效，再开始淡入
    ov.classList.add('is-open');

    var start = performance.now();
    var duration = reduceMotion ? 320 : 1250;
    function frame(now) {
      var t = Math.min(1, Math.max(0, (now - start) / duration));
      render(ov, 1 - Math.pow(1 - t, 2.4));    // 先快后慢
      if (t < 1) { requestAnimationFrame(frame); return; }
      ov.classList.add('is-done');
      save(info);
      setTimeout(function () { window.location.href = fresh(info.url); }, 150);
    }
    requestAnimationFrame(frame);
  }

  function arrive(info) {
    var ov = build(info);
    ov.classList.add('is-open', 'is-instant', 'is-done');
    document.body.appendChild(ov);
    document.body.classList.add('is-arriving');
    render(ov, 1);

    var left = false;
    function leave() {
      if (left) return;
      left = true;
      setTimeout(function () {
        ov.classList.add('is-leaving');
        document.body.classList.add('is-arrived');
        setTimeout(function () {
          if (ov.parentNode) ov.parentNode.removeChild(ov);
          document.body.classList.remove('is-arriving', 'is-arrived');
        }, 520);
      }, 240);
    }
    if (document.readyState === 'complete') leave();
    else window.addEventListener('load', leave);
    setTimeout(leave, 2500);                   // 兜底：图片等资源卡住时也要撤掉
  }

  var pending = take();
  if (pending && document.body) arrive(pending);

  window.WikiLoader = { go: go };
})();
