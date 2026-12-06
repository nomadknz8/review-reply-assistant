/*
 * 사장님 답글 비서 — 화면 전환 (0단계 뼈대)
 * 화면은 페이지 하나 안에서 바꿔 보여 준다. 주소(URL)는 바꾸지 않는다 (project.md 3장).
 * 휴대폰의 뒤로 가기 버튼으로 앞 화면에 돌아갈 수 있도록 history 상태만 쌓는다.
 */
(function () {
  'use strict';

  var SCREENS = ['start', 'home', 'review', 'shop', 'guide'];
  var STARTED_KEY = 'rra.started'; // 첫 실행 안내를 봤는지 (7단계에서 store.js로 옮긴다)

  // 보이는 하단 버튼 영역의 실제 높이를 --bar-space로 알려 준다.
  // 글자를 키우면 버튼이 두 줄이 되어 영역이 커지므로, 본문과 토스트가 가려지지 않게 한다.
  var barObserver = 'ResizeObserver' in window ? new ResizeObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.target.offsetParent === null) return; // 숨은 화면은 무시
      document.documentElement.style.setProperty('--bar-space', entry.target.getBoundingClientRect().height + 'px');
    });
  }) : null;
  if (barObserver) document.querySelectorAll('.bottom-bar').forEach(function (bar) { barObserver.observe(bar); });

  function updateBarSpace(screenEl) {
    var bar = screenEl && screenEl.querySelector('.bottom-bar');
    if (bar) document.documentElement.style.setProperty('--bar-space', bar.getBoundingClientRect().height + 'px');
  }

  function show(name) {
    if (SCREENS.indexOf(name) === -1) name = 'home';
    var current = null;
    document.querySelectorAll('.screen').forEach(function (el) {
      el.hidden = el.getAttribute('data-screen') !== name;
      if (!el.hidden) current = el;
    });
    updateBarSpace(current);
    window.scrollTo(0, 0);
    // 화면 낭독기와 키보드 사용자를 위해 새 화면 제목으로 초점을 옮긴다
    var title = document.querySelector('.screen[data-screen="' + name + '"] h1');
    if (title) title.focus({ preventScroll: true });
  }

  function go(name) {
    history.pushState({ screen: name }, '');
    show(name);
  }

  function back() {
    if (history.state && history.state.screen && history.length > 1) {
      history.back();
    } else {
      history.replaceState({ screen: 'home' }, '');
      show('home');
    }
  }

  function hasStarted() {
    try { return localStorage.getItem(STARTED_KEY) === '1'; } catch (e) { return false; }
  }

  function markStarted() {
    try { localStorage.setItem(STARTED_KEY, '1'); } catch (e) { /* 저장 못 해도 화면은 넘어간다 */ }
  }

  document.addEventListener('click', function (event) {
    var target = event.target.closest('[data-go], [data-action]');
    if (!target) return;

    var screen = target.getAttribute('data-go');
    if (screen) {
      go(screen);
      return;
    }

    var action = target.getAttribute('data-action');
    if (action === 'back') back();
    if (action === 'start') {
      markStarted();
      history.replaceState({ screen: 'home' }, '');
      show('home');
    }
  });

  window.addEventListener('popstate', function (event) {
    show(event.state && event.state.screen ? event.state.screen : 'home');
  });

  // 첫 화면: 처음이면 '처음 시작', 아니면 홈
  var first = hasStarted() ? 'home' : 'start';
  history.replaceState({ screen: first }, '');
  show(first);

  // 확인용: 다른 단계에서 화면을 바로 열어 볼 때 쓴다 (사용자에게 보이는 기능 아님)
  window.RRA = { show: go };
})();
