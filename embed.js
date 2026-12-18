/*
 * 嵌入的交互工具（iframe.pg-embed）：高度跟着工具内容走，不出现内部滚动条。
 * 工具页和本站同源，所以可以直接读它的内容高度；读不到（跨源）就保持默认高度。
 */
(function () {
  'use strict';

  var frames = document.querySelectorAll('iframe.pg-embed');
  Array.prototype.forEach.call(frames, function (frame) {
    function fit() {
      try {
        var doc = frame.contentDocument;
        if (!doc || !doc.body) return;
        var h = Math.max(doc.body.scrollHeight, doc.documentElement.scrollHeight);
        if (h && Math.abs(h - frame.offsetHeight) > 2) frame.style.height = h + 'px';
      } catch (e) {}
    }

    frame.addEventListener('load', function () {
      fit();
      try {
        if (window.ResizeObserver) new ResizeObserver(fit).observe(frame.contentDocument.body);
      } catch (e) {}
      setTimeout(fit, 400);
      setTimeout(fit, 1500);
    });
  });
})();
