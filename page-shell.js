/*
 * 内容页的页眉：左上角是返回桌面的标识，顶部正中是队名和面包屑；
 * 如果这个节点有小星球，还会在标题下方生成一排「本页小标题」的链接。
 * 页面文件只需要在 <body> 上写 data-node="节点 id"，留一个 <header id="pg-head">，
 * 有小标题的页面再留一个 <nav id="pg-sections">。
 */
(function () {
  'use strict';

  var data = window.WIKI_DATA || {};
  var root = data.root;
  var here = document.body.getAttribute('data-node');
  var base = '../';
  var head = document.getElementById('pg-head');
  if (!head) return;

  var HOUSE = '<svg class="pg-house" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M2.2 7.4 8 2.6l5.8 4.8"/>' +
    '<path d="M3.6 6.4v6.4a.8.8 0 0 0 .8.8h7.2a.8.8 0 0 0 .8-.8V6.4"/>' +
    '<path d="M6.6 13.6V9.8h2.8v3.8"/></svg>';

  // 页面地址带上版本参数，避免浏览器用缓存里的旧页面
  function stamp(url) {
    var hash = '';
    var i = url.indexOf('#');
    if (i >= 0) { hash = url.slice(i); url = url.slice(0, i); }
    var q = url.indexOf('?');
    if (q >= 0 && ('&' + url.slice(q + 1) + '&').indexOf('&v=2&') >= 0) return url + hash;   // 已经带版本参数就不再加
    return url + (q >= 0 ? '&' : '?') + 'v=2' + hash;
  }
  function hrefOf(node) { return stamp(base + (node.href || ('pages/' + node.id + '.html'))); }
  var DESKTOP = base + 'index.html?skip=1&v=2';
  function slug(label) { return label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }

  // 找到当前节点，以及从 Desktop 到它的整条路径
  var chain = [];
  (function find(node, trail) {
    if (!node) return false;
    var next = trail.concat(node);
    if (node.id === here) { chain = next; return true; }
    return (node.children || []).some(function (child) { return find(child, next); });
  })(root, []);
  if (!chain.length && root) {
    console.warn('[wiki] No node with id "' + here + '" in wiki-data.js; the breadcrumb is empty.');
  }

  // 左上角：返回桌面
  var back = document.createElement('a');
  back.className = 'pg-home';
  back.href = DESKTOP;
  back.setAttribute('data-go', '');
  back.setAttribute('data-label', 'Desktop');
  back.setAttribute('data-path', 'Desktop');
  back.innerHTML = HOUSE + '<span>Back to Desktop</span>';

  // 顶部正中：队名 + 面包屑
  var right = document.createElement('div');
  right.className = 'pg-right';

  var team = document.createElement('span');
  team.className = 'pg-team';
  team.textContent = 'iGEM ' + (data.year || '') + ' · ' + (data.team || '');

  var nav = document.createElement('nav');
  nav.className = 'pg-crumbs';
  nav.setAttribute('aria-label', 'Breadcrumb');
  var ol = document.createElement('ol');

  function crumb(text, href, current, path) {
    var li = document.createElement('li');
    var el;
    if (current) {
      el = document.createElement('span');
      el.setAttribute('aria-current', 'page');
    } else {
      el = document.createElement('a');
      el.href = href;
      el.setAttribute('data-go', '');
      el.setAttribute('data-path', path.join(' / '));
    }
    el.textContent = text;
    li.appendChild(el);
    ol.appendChild(li);
  }

  if (chain.length) {
    chain.forEach(function (node, i) {
      var path = chain.slice(0, i + 1).map(function (n) { return n.label; });
      // 第一项是 Desktop 本身，指向图谱首页
      crumb(node.label, i === 0 ? DESKTOP : hrefOf(node), i === chain.length - 1, path);
    });
  } else {
    crumb('Desktop', DESKTOP, false, ['Desktop']);
  }

  nav.appendChild(ol);
  right.appendChild(team);
  right.appendChild(nav);
  head.appendChild(back);
  head.appendChild(right);

  // 本页小标题：这个小星球对应的页面里有哪些小标题
  var secNav = document.getElementById('pg-sections');
  var self = chain[chain.length - 1];
  if (secNav && self && self.children && self.children.length) {
    self.children.forEach(function (child) {
      var a = document.createElement('a');
      a.href = '#' + slug(child.label);
      a.textContent = child.label;
      secNav.appendChild(a);
    });
  }

  // ---------- 同一页面的几个小标题：一次只显示一个 ----------
  // 点顶部的小标题（或图谱里的小星球）就切到对应板块，其它板块收起来；
  // 每个板块末尾有一个「回到顶部」，滑到底就是这一板块的结束，回到顶部再点下一个小标题
  var sections = Array.prototype.slice.call(document.querySelectorAll('main section[id]'));
  if (sections.length) {
    var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var ARROW = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 13V3.5M3.8 7.7 8 3.5l4.2 4.2"/></svg>';

    function sectionOf(hash) {
      var id = (hash || '').replace(/^#/, '');
      for (var i = 0; i < sections.length; i++) if (sections[i].id === id) return sections[i];
      return null;
    }

    function show(sec, toTop) {
      sections.forEach(function (s) { s.hidden = s !== sec; });
      if (secNav) {
        Array.prototype.forEach.call(secNav.querySelectorAll('a'), function (a) {
          var on = a.getAttribute('href') === '#' + sec.id;
          a.classList.toggle('is-active', on);
          if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
        });
      }
      if (toTop) window.scrollTo(0, 0);
    }

    sections.forEach(function (sec) {
      var wrap = document.createElement('div');
      wrap.className = 'pg-top-wrap';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pg-top';
      btn.innerHTML = ARROW + '<span>Back to top</span>';
      btn.addEventListener('click', function () {
        window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
      });
      wrap.appendChild(btn);
      sec.appendChild(wrap);
    });

    // 打开页面时的起始板块：锚点正好是某个板块就显示它；锚点是板块里的小标题就显示它所在的板块
    function startSection() {
      var hash = window.location.hash;
      var sec = sectionOf(hash);
      if (sec) return { sec: sec, target: null };
      var el = hash && hash.length > 1 ? document.getElementById(hash.slice(1)) : null;
      var target = el;
      while (el && el.tagName !== 'SECTION') el = el.parentElement;
      if (el && sections.indexOf(el) >= 0) return { sec: el, target: target };
      return { sec: sections[0], target: null };
    }

    var start = startSection();
    show(start.sec, true);                 // 板块锚点：停在页面顶部（浏览器自己的锚点滚动也落在顶部，见 wiki.css）
    if (start.target) start.target.scrollIntoView({ block: 'start' });   // 小标题锚点：滚到那个小标题

    if (secNav) {
      secNav.addEventListener('click', function (e) {
        var a = e.target.closest && e.target.closest('a[href^="#"]');
        if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        var sec = sectionOf(a.getAttribute('href'));
        if (!sec) return;
        e.preventDefault();
        if (window.location.hash !== '#' + sec.id) history.pushState(null, '', '#' + sec.id);
        show(sec, true);
      });
    }

    // 浏览器前进 / 后退，以及点页面里的锚点链接，都会触发 popstate。
    // 只有锚点正好是某个板块（或退回没有锚点的最初状态）才切换板块；
    // 板块内小标题的锚点（目录、页内链接）不动板块，交给浏览器自己滚动。
    window.addEventListener('popstate', function () {
      var hash = window.location.hash;
      if (!hash) { show(sections[0], true); return; }
      var sec = sectionOf(hash);
      if (sec) show(sec, true);
    });
    window.addEventListener('hashchange', function () {
      var sec = sectionOf(window.location.hash);
      if (sec) show(sec, true);
    });
  }

  // 页眉里的链接走加载过渡
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[data-go]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    if (!window.WikiLoader) return;
    e.preventDefault();
    var path = (a.getAttribute('data-path') || '').split(' / ').filter(Boolean);
    window.WikiLoader.go({ url: a.href, label: a.getAttribute('data-label') || a.textContent.trim(), path: path });
  });
})();
