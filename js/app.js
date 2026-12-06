/*
 * 사장님 답글 비서 — 화면과 버튼 동작
 * 화면은 페이지 하나 안에서 바꿔 보여 준다. 주소(URL)는 바꾸지 않는다 (project.md 3장).
 * 휴대폰의 뒤로 가기 버튼으로 앞 화면에 돌아갈 수 있도록 history 상태만 쌓는다.
 */
(function () {
  'use strict';

  var Store = window.RRAStore;
  var Rules = window.RRARules;

  var SCREENS = ['start', 'home', 'review', 'shop', 'guide'];
  var TOAST_MS = 3000; // DESIGN.md Components 8: 3초 뒤 사라짐

  var reviews = Store.getReviews();
  var currentReviewId = null;

  // ---------- 하단 버튼 영역 높이 ----------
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

  // ---------- 화면 전환 ----------
  function show(name, state) {
    if (SCREENS.indexOf(name) === -1) name = 'home';
    if (name === 'review') {
      currentReviewId = state && state.reviewId;
      if (!findReview(currentReviewId)) name = 'home'; // 지워졌거나 없는 리뷰
    }
    if (name === 'home') renderHome();
    if (name === 'review') renderReview();

    var current = null;
    document.querySelectorAll('.screen').forEach(function (el) {
      el.hidden = el.getAttribute('data-screen') !== name;
      if (!el.hidden) current = el;
    });
    updateBarSpace(current);
    updateClampButtons(current);
    window.scrollTo(0, 0);
    // 화면 낭독기와 키보드 사용자를 위해 새 화면 제목으로 초점을 옮긴다
    var title = current && current.querySelector('h1');
    if (title) title.focus({ preventScroll: true });
  }

  function go(name, extra) {
    var state = Object.assign({ screen: name }, extra || {});
    history.pushState(state, '');
    show(name, state);
  }

  function back() {
    if (history.state && history.state.screen && history.length > 1) {
      history.back();
    } else {
      history.replaceState({ screen: 'home' }, '');
      show('home');
    }
  }

  // ---------- 리뷰 카드 ----------
  function findReview(id) {
    for (var i = 0; i < reviews.length; i++) if (reviews[i].id === id) return reviews[i];
    return null;
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  // 별점 · 닉네임 · 날짜 줄 (DESIGN.md Components 1)
  function buildMeta(review) {
    var meta = el('span', 'review-card__meta');
    if (review.stars === null || review.stars === undefined) {
      meta.appendChild(el('span', 'caption text-secondary', '별점 없음'));
    } else {
      var stars = el('span', 'review-card__stars label');
      stars.setAttribute('aria-label', '별점 ' + review.stars + '점');
      var star = el('span', 'review-card__star', '★');
      star.setAttribute('aria-hidden', 'true');
      var num = el('span', '', ' ' + review.stars);
      num.setAttribute('aria-hidden', 'true');
      stars.appendChild(star);
      stars.appendChild(num);
      meta.appendChild(stars);
    }
    meta.appendChild(el('span', 'label', review.nickname));
    if (review.date) meta.appendChild(el('span', 'caption text-secondary', review.date));
    return meta;
  }

  // '급함' · '확인 필요' 배지 (DESIGN.md Components 3, 3-1). 누를 수 없는 표시용
  var CLOCK_ICON = '<svg class="badge__icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
  var ALERT_ICON = '<svg class="badge__icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5"/><path d="M12 16.5h.01"/></svg>';

  function buildBadge(badge) {
    if (!badge) return null;
    var node = el('span', 'badge label badge--' + badge);
    node.innerHTML = badge === 'urgent' ? CLOCK_ICON : ALERT_ICON;
    node.appendChild(el('span', '', badge === 'urgent' ? '급함' : '확인 필요'));
    return node;
  }

  // 배지 아래 이유 한 줄 (DESIGN.md Do: '확인 필요' 배지와 이유 한 줄을 함께)
  function buildReason(c) {
    if (!c.reason) return null;
    return el('span', 'review-card__reason caption review-card__reason--' + c.badge, c.reason);
  }

  function buildListCard(review, c) {
    var li = el('li');
    var card = el('article', 'card review-card' + (c.badge ? ' review-card--' + c.badge : ''));

    var open = el('button', 'review-card__open');
    open.type = 'button';
    open.setAttribute('data-open-review', review.id);
    var head = el('span', 'review-card__head');
    head.appendChild(buildMeta(review));
    var badge = buildBadge(c.badge);
    if (badge) head.appendChild(badge);
    open.appendChild(head);
    var reason = buildReason(c);
    if (reason) open.appendChild(reason);
    var text = el('span', 'review-card__text review-card__text--clamp body', review.text);
    open.appendChild(text);

    var more = el('button', 'btn btn--text', '전체 보기');
    more.type = 'button';
    more.setAttribute('data-action', 'expand');
    more.setAttribute('aria-expanded', 'false');
    more.hidden = true; // 4줄을 넘을 때만 보인다 (updateClampButtons)

    card.appendChild(open);
    card.appendChild(more);
    li.appendChild(card);
    return li;
  }

  // 4줄을 넘는 리뷰에만 [전체 보기]를 보여 준다. 글자 크기·화면 폭이 바뀌면 다시 잰다
  function updateClampButtons(scope) {
    if (!scope) return;
    scope.querySelectorAll('.review-card').forEach(function (card) {
      var text = card.querySelector('.review-card__text--clamp');
      var more = card.querySelector('[data-action="expand"]');
      if (!text || !more) return;
      more.hidden = text.scrollHeight <= text.clientHeight + 1;
    });
  }

  // ---------- 홈 ----------
  var homeBody = document.querySelector('.screen[data-screen="home"] .screen__body');
  var listSection = document.querySelector('.home__list');
  var list = document.querySelector('[data-slot="review-list"]');
  var pasteInput = document.getElementById('paste-input');
  var pasteMessage = document.getElementById('paste-message');

  function renderHome() {
    list.textContent = '';
    // 급한 순: 급함 → 확인 필요 → 나머지 (rules.js sortByUrgency)
    Rules.sortByUrgency(reviews).forEach(function (item) {
      list.appendChild(buildListCard(item.review, item.classification));
    });
    var has = reviews.length > 0;
    listSection.hidden = !has;
    homeBody.classList.toggle('home--has-reviews', has);
  }

  function setPasteMessage(text) {
    pasteMessage.textContent = text || '';
    pasteMessage.hidden = !text;
  }

  function focusPaste() {
    document.querySelector('.home__paste').scrollIntoView({ block: 'start' });
    pasteInput.focus({ preventScroll: true });
  }

  function importReviews() {
    var raw = pasteInput.value;
    if (!raw.trim()) {
      setPasteMessage('붙여 넣은 리뷰가 없어요. 배달 앱에서 리뷰를 복사해 위 칸에 붙여 넣어 주세요.');
      focusPaste();
      return;
    }

    var parsed = Rules.parseReviews(raw);
    if (!parsed.reviews.length) {
      setPasteMessage('리뷰 글을 찾지 못했어요. 별점·닉네임만 있는지 확인해 주세요.');
      focusPaste();
      return;
    }

    var known = {};
    reviews.forEach(function (r) { known[Rules.reviewKey(r)] = true; });

    var pastedAt = new Date().toISOString();
    var added = 0;
    var duplicates = 0;
    parsed.reviews.forEach(function (r, i) {
      var key = Rules.reviewKey(r);
      if (known[key]) { duplicates++; return; }
      known[key] = true;
      r.id = Date.now().toString(36) + '-' + i.toString(36) + '-' + Math.random().toString(36).slice(2, 6);
      r.pastedAt = pastedAt;
      reviews.push(r);
      added++;
    });

    setPasteMessage('');
    pasteInput.value = '';

    if (!added) {
      showToast('새 리뷰가 없어요. 모두 이미 가져온 리뷰예요.', false);
      return;
    }

    Store.saveReviews(reviews);
    renderHome();
    updateClampButtons(homeBody);
    window.scrollTo(0, 0);
    showToast('리뷰 ' + added + '개를 가져왔어요.' +
      (duplicates ? ' ' + duplicates + '개는 이미 있어서 뺐어요.' : ''), true);
  }

  // ---------- 캡처 화면 불러오기 (휴대폰 안에서 글자 인식) ----------
  var captureInput = document.getElementById('capture-input');
  var captureBusy = false;

  function captureMessage(done, total, p) {
    if (p.stage === 'prepare' && !window.RRAOcr.isReady()) {
      return '글자 읽기 도구를 준비하고 있어요. 처음 한 번만 시간이 걸려요.';
    }
    var pct = p.stage === 'read' ? ' ' + Math.round(p.progress * 100) + '%' : '';
    return '캡처에서 글자를 읽고 있어요' + (total > 1 ? ' (' + (done + 1) + '/' + total + '장)' : '') + pct;
  }

  function readCaptures(files) {
    files = Array.prototype.filter.call(files || [], function (f) { return /^image\//.test(f.type); });
    if (!files.length || captureBusy) return;
    captureBusy = true;
    document.querySelector('.home__paste').setAttribute('aria-busy', 'true');
    setPasteMessage(captureMessage(0, files.length, { stage: 'prepare', progress: 0 }));

    var texts = [];
    var found = 0;
    var low = 0;
    var chain = Promise.resolve();
    files.forEach(function (file, i) {
      chain = chain.then(function () {
        return window.RRAOcr.readImage(file, function (p) {
          setPasteMessage(captureMessage(i, files.length, p));
        });
      }).then(function (lines) {
        var result = Rules.ocrLinesToText(lines);
        if (result.text) texts.push(result.text);
        found += result.reviews;
        low += result.lowConfidence;
      });
    });

    chain.then(function () {
      if (!texts.length) {
        setPasteMessage('캡처에서 글자를 찾지 못했어요. 리뷰 글이 잘 보이게 다시 캡처해 주세요.');
        return;
      }
      var current = pasteInput.value.replace(/\s+$/, '');
      pasteInput.value = (current ? current + '\n\n' : '') + texts.join('\n\n');
      var msg = found
        ? '캡처 ' + files.length + '장에서 리뷰 ' + found + '개를 읽어 칸에 넣었어요. 틀린 글자가 없는지 확인하고 [리뷰 가져오기]를 눌러 주세요.'
        : '캡처에서 별점이 있는 리뷰를 찾지 못해 읽은 글을 그대로 넣었어요. 리뷰만 남기고 정리한 뒤 [리뷰 가져오기]를 눌러 주세요.';
      if (low) msg += ' 흐릿하게 읽힌 줄이 ' + low + '개 있어요. 앱 화면과 비교해 주세요.';
      setPasteMessage(msg);
      document.querySelector('.home__paste').scrollIntoView({ block: 'start' });
    }).catch(function () {
      setPasteMessage('캡처를 읽지 못했어요. 인터넷 연결을 확인하고 다시 불러오거나, 리뷰 글을 복사해 붙여 넣어 주세요.');
    }).then(function () {
      captureBusy = false;
      document.querySelector('.home__paste').removeAttribute('aria-busy');
      captureInput.value = ''; // 같은 캡처를 다시 고를 수 있게
    });
  }

  captureInput.addEventListener('change', function () { readCaptures(captureInput.files); });

  // 컴퓨터에서 캡처 이미지를 칸에 바로 붙여 넣은 경우
  pasteInput.addEventListener('paste', function (event) {
    var files = event.clipboardData && event.clipboardData.files;
    if (files && Array.prototype.some.call(files, function (f) { return /^image\//.test(f.type); })) {
      event.preventDefault();
      readCaptures(files);
    }
  });

  // ---------- 리뷰 보기 ----------
  var originalSlot = document.querySelector('[data-slot="review-original"]');
  var kindSlot = document.querySelector('[data-slot="review-kind"]');

  // 어떤 리뷰인지: 배지와 이유, 그리고 [급함으로 옮기기] (PRD 5장 예외 표)
  // 내용 분류(칭찬·불만·문의·위험)를 보여 주고 사장님이 고르는 것은 3단계에서 더한다
  function renderKind(review) {
    var c = Rules.classify(review);
    kindSlot.textContent = '';
    kindSlot.className = 'card stack-sm';
    var head = el('div', 'review-kind__head');
    var badge = buildBadge(c.badge);
    if (badge) head.appendChild(badge);
    else head.appendChild(el('span', 'label', '급한 리뷰는 아니에요'));
    kindSlot.appendChild(head);

    if (c.confused && c.badge === 'check') kindSlot.appendChild(el('p', 'body', 'AI가 헷갈린 리뷰예요'));
    if (c.reason) kindSlot.appendChild(el('p', 'caption review-card__reason review-card__reason--' + c.badge, c.reason));
    if (review.ownerUrgent) kindSlot.appendChild(el('p', 'caption text-secondary', '사장님이 급함으로 옮긴 리뷰예요'));

    if (c.badge !== 'urgent') {
      var move = el('button', 'btn btn--secondary', '급함으로 옮기기');
      move.type = 'button';
      move.setAttribute('data-action', 'move-urgent');
      kindSlot.appendChild(move);
    }
  }

  function moveToUrgent() {
    var review = findReview(currentReviewId);
    if (!review || review.ownerUrgent) return;
    review.ownerUrgent = true;
    review.movedUrgentAt = new Date().toISOString(); // 8단계 사용 기록에서 옮긴 횟수를 셀 때 쓴다
    Store.saveReviews(reviews);
    renderKind(review);
    // 누른 버튼이 사라지므로 초점을 새 배지로 옮긴다
    var badge = kindSlot.querySelector('.badge');
    badge.setAttribute('tabindex', '-1');
    badge.focus();
    showToast('급함으로 옮겼어요. 목록 맨 위에 보여요.', true);
  }

  function renderReview() {
    var review = findReview(currentReviewId);
    originalSlot.textContent = '';
    if (!review) return;
    renderKind(review);
    originalSlot.appendChild(buildMeta(review));
    originalSlot.appendChild(el('p', 'review-card__text body', review.text));
  }

  // ---------- 토스트 (DESIGN.md Components 8) ----------
  var toast = document.querySelector('.toast');
  var toastTimer = null;
  var CHECK_ICON = '<svg class="toast__icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  function showToast(text, success) {
    toast.innerHTML = (success ? CHECK_ICON : '');
    toast.appendChild(el('span', '', text));
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.hidden = true; }, TOAST_MS);
  }

  // ---------- 버튼 ----------
  document.addEventListener('click', function (event) {
    var openBtn = event.target.closest('[data-open-review]');
    if (openBtn) {
      go('review', { reviewId: openBtn.getAttribute('data-open-review') });
      return;
    }

    var target = event.target.closest('[data-go], [data-action]');
    if (!target) return;

    var screen = target.getAttribute('data-go');
    if (screen) {
      go(screen);
      return;
    }

    var action = target.getAttribute('data-action');
    if (action === 'back') back();
    if (action === 'import') importReviews();
    if (action === 'move-urgent') moveToUrgent();
    if (action === 'capture' && !captureBusy) captureInput.click();
    if (action === 'expand') {
      var text = target.closest('.review-card').querySelector('.review-card__text');
      text.classList.remove('review-card__text--clamp');
      target.hidden = true;
      target.setAttribute('aria-expanded', 'true');
    }
    if (action === 'start') {
      Store.markStarted();
      history.replaceState({ screen: 'home' }, '');
      show('home');
    }
  });

  // 글을 고치기 시작하면 안내 문구는 지운다
  pasteInput.addEventListener('input', function () { if (!pasteMessage.hidden) setPasteMessage(''); });

  window.addEventListener('popstate', function (event) {
    var state = event.state || {};
    show(state.screen || 'home', state);
  });

  var resizeTimer = null;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      updateClampButtons(document.querySelector('.screen:not([hidden])'));
    }, 150);
  });

  // 첫 화면: 처음이면 '처음 시작', 아니면 홈
  var first = Store.hasStarted() ? 'home' : 'start';
  history.replaceState({ screen: first }, '');
  show(first);

  // 확인용: 다른 단계에서 화면을 바로 열어 볼 때 쓴다 (사용자에게 보이는 기능 아님)
  window.RRA = { show: go };
})();
