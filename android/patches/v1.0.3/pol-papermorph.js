/* Pol Papermorph Offline Interactive Textbook & Paper Engine v1.1.0 */
(function(){
  var storageKey = 'pol-pm-' + (document.title || location.pathname).slice(0, 40);
  var api = {
    toggleTheme: function() {
      var cur = document.documentElement.getAttribute('data-pm-theme') === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-pm-theme', cur);
      try { localStorage.setItem(storageKey + '-theme', cur); } catch (_) {}
      return cur;
    },
    init: function(opts) {
      opts = opts || {};
      try {
        var saved = localStorage.getItem(storageKey + '-theme');
        if (saved) document.documentElement.setAttribute('data-pm-theme', saved);
      } catch (_) {}
      var chapters = Array.prototype.slice.call(document.querySelectorAll('.pm-chapter'));
      var pills = Array.prototype.slice.call(document.querySelectorAll('.pm-pill[data-chapter]'));
      function show(idx) {
        if (!chapters.length) return;
        idx = Math.max(0, Math.min(chapters.length - 1, idx));
        chapters.forEach(function(c, i){ c.classList.toggle('active', i === idx); });
        pills.forEach(function(p, i){ p.classList.toggle('active', i === idx); });
        try { localStorage.setItem(storageKey + '-ch', String(idx)); } catch (_) {}
        window.scrollTo({ top: 0, behavior: 'smooth' });
        if (opts.onChapter) opts.onChapter(idx);
      }
      pills.forEach(function(p, i){ p.addEventListener('click', function(){ show(i); }); });
      var savedCh = 0;
      try { savedCh = parseInt(localStorage.getItem(storageKey + '-ch') || '0', 10) || 0; } catch (_) {}
      if (chapters.length) show(savedCh);
      var fill = document.querySelector('.pm-progress-fill');
      if (fill) {
        window.addEventListener('scroll', function() {
          var h = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
          fill.style.width = Math.min(100, Math.max(0, (window.scrollY / h) * 100)) + '%';
        }, { passive: true });
      }
      return { showChapter: show, count: chapters.length };
    },
    bindQuiz: function(containerSel, correctIndex, feedbackText) {
      var box = typeof containerSel === 'string' ? document.querySelector(containerSel) : containerSel;
      if (!box) return;
      var opts = Array.prototype.slice.call(box.querySelectorAll('.pm-quiz-opt'));
      var fb = box.querySelector('.pm-quiz-feedback');
      opts.forEach(function(btn, idx) {
        btn.addEventListener('click', function() {
          opts.forEach(function(o){ o.classList.remove('correct', 'wrong'); });
          btn.classList.add(idx === correctIndex ? 'correct' : 'wrong');
          if (idx !== correctIndex && opts[correctIndex]) opts[correctIndex].classList.add('correct');
          if (fb) fb.textContent = feedbackText || (idx === correctIndex ? 'درست است!' : 'دوباره دقت کنید — گزینه صحیح مشخص شد.');
        });
      });
    }
  };
  window.PolPapermorph = api;
})();
