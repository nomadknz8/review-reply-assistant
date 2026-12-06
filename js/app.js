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
    if (name === 'shop') renderShop();
    if (name === 'guide') renderGuide();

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

  // 복사한 리뷰 표시 (배지 자리)
  var CHECK_ICON_DONE = '<svg class="badge__icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  function buildDoneSticker(text) {
    var node = el('span', 'kind-sticker done-sticker label');
    node.innerHTML = CHECK_ICON_DONE;
    node.appendChild(el('span', '', text));
    return node;
  }

  function buildListCard(review, c) {
    var li = el('li');
    var handled = !review.copiedAt && c.kind === '위험' && !!review.riskHandledAt;
    var card = el('article', 'card review-card' + (c.badge ? ' review-card--' + c.badge : '') +
      (review.copiedAt || handled ? ' review-card--done' : ''));

    var open = el('button', 'review-card__open');
    open.type = 'button';
    open.setAttribute('data-open-review', review.id);
    var head = el('span', 'review-card__head');
    head.appendChild(buildMeta(review));
    var badge = review.copiedAt ? buildDoneSticker('복사함') : handled ? buildDoneSticker('대응 확인함') : buildBadge(c.badge);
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
    // 복사한 리뷰는 맨 아래로 (5단계)
    var sorted = Rules.sortByUrgency(reviews);
    // 처리된 리뷰: 복사했거나, 위험 리뷰에서 [대응 방법 보기]를 열어 봄 (D17)
    var isDone = function (item) {
      return !!item.review.copiedAt || (item.classification.kind === '위험' && !!item.review.riskHandledAt);
    };
    var todo = sorted.filter(function (item) { return !isDone(item); });
    var done = sorted.filter(isDone);
    todo.concat(done).forEach(function (item) {
      list.appendChild(buildListCard(item.review, item.classification));
    });
    var has = reviews.length > 0;
    var allDone = document.querySelector('[data-slot="all-done"]');
    allDone.hidden = !(has && todo.length === 0);
    if (!allDone.hidden && !allDone.querySelector('svg')) {
      allDone.innerHTML = CHECK_ICON_DONE;
      allDone.appendChild(el('span', '', '오늘 리뷰 다 정리했어요'));
    }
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
    Store.logEvent('import', { count: added, duplicates: duplicates }); // 모두 겹쳐도 붙여 넣은 날로 센다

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
  var Drafts = window.RRADrafts;
  var originalSlot = document.querySelector('[data-slot="review-original"]');
  var draftSlot = document.querySelector('[data-slot="draft"]');
  var KINDS = ['칭찬', '불만', '문의', '위험'];
  var PENCIL_ICON = '<svg class="badge__icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>';
  var CHECK_SMALL = '<svg class="badge__icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  var draftJob = 0; // 화면을 떠나거나 다시 만들면 앞선 생성 결과는 버린다

  var CHEVRON_ICON = '<svg class="badge__icon badge-toggle__chevron" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
  var kindPanelOpen = false; // [확인 필요] 아코디언이 열려 있는지 (리뷰를 새로 열면 닫힘)

  // 어떤 리뷰인지: 손님 리뷰 카드 맨 위의 종류 스티커와 배지 (DESIGN.md 3-3, 3번).
  // 리뷰 보기의 '확인 필요' 배지는 누르면 아래로 고르기 영역(아코디언)이 열린다.
  // 종류를 고르거나 [급함으로 옮기기]를 누르면 닫힌다 (PRD 4장 예외 ①)
  function buildKindHead(review, c) {
    var wrap = el('div', 'kind-head');
    var row = el('div', 'kind-head__row');
    var sticker = el('span', 'kind-sticker label', c.kind + ' 리뷰');
    row.appendChild(sticker);

    var panelId = 'kind-panel';
    if (c.badge === 'check') {
      var toggle = el('button', 'badge-toggle');
      toggle.type = 'button';
      toggle.setAttribute('data-action', 'toggle-kind');
      toggle.setAttribute('aria-expanded', kindPanelOpen ? 'true' : 'false');
      toggle.setAttribute('aria-controls', panelId);
      var badge = buildBadge('check');
      badge.insertAdjacentHTML('beforeend', CHEVRON_ICON);
      toggle.appendChild(badge);
      toggle.appendChild(el('span', 'visually-hidden', kindPanelOpen ? ' 고르기 닫기' : ' 눌러서 고르기'));
      row.appendChild(toggle);
    } else if (c.badge) {
      row.appendChild(buildBadge(c.badge));
    }
    wrap.appendChild(row);

    if (c.reason) wrap.appendChild(el('p', 'caption review-card__reason review-card__reason--' + c.badge, c.reason));
    if (review.ownerUrgent) wrap.appendChild(el('p', 'caption text-secondary', '사장님이 급함으로 옮긴 리뷰예요'));
    else if (review.ownerKind) wrap.appendChild(el('p', 'caption text-secondary', '사장님이 고른 종류예요'));

    if (c.badge === 'check') {
      var panel = el('div', 'kind-panel');
      panel.id = panelId;
      panel.hidden = !kindPanelOpen;
      var ask = el('p', 'body', c.confused
        ? 'AI가 헷갈린 리뷰예요. 어떤 리뷰인지 골라 주세요'
        : '어떤 리뷰인지 골라 주세요');
      ask.id = 'kind-ask';
      panel.appendChild(ask);
      var group = el('div', 'kind-chips');
      group.setAttribute('role', 'radiogroup');
      group.setAttribute('aria-labelledby', 'kind-ask');
      KINDS.forEach(function (k) {
        var chip = el('button', 'chip label');
        chip.type = 'button';
        chip.setAttribute('role', 'radio');
        var on = c.kind === k;
        chip.setAttribute('aria-checked', on ? 'true' : 'false');
        chip.setAttribute('data-action', 'pick-kind');
        chip.setAttribute('data-kind', k);
        if (on) chip.innerHTML = CHECK_SMALL;
        chip.appendChild(el('span', '', k));
        group.appendChild(chip);
      });
      panel.appendChild(group);
      panel.appendChild(buildMoveButton('btn btn--secondary'));
      wrap.appendChild(panel);
    }
    return wrap;
  }

  function buildMoveButton(className) {
    var move = el('button', className, '급함으로 옮기기');
    move.type = 'button';
    move.setAttribute('data-action', 'move-urgent');
    return move;
  }

  // 손님 리뷰 카드: 종류·배지 → 별점·닉네임·날짜 → 원문 → (배지 없는 리뷰) [급함으로 옮기기]
  function renderOriginal(review) {
    var c = Rules.classify(review);
    originalSlot.textContent = '';
    originalSlot.appendChild(buildKindHead(review, c));
    originalSlot.appendChild(buildMeta(review));
    originalSlot.appendChild(el('p', 'review-card__text body', review.text));
    if (!c.badge) originalSlot.appendChild(buildMoveButton('btn btn--text'));
    return c;
  }

  function toggleKindPanel() {
    var review = findReview(currentReviewId);
    if (!review) return;
    kindPanelOpen = !kindPanelOpen;
    renderOriginal(review);
    var toggle = originalSlot.querySelector('[data-action="toggle-kind"]');
    if (toggle) toggle.focus();
  }

  function moveToUrgent() {
    var review = findReview(currentReviewId);
    if (!review || review.ownerUrgent) return;
    review.ownerUrgent = true;
    review.movedUrgentAt = new Date().toISOString();
    Store.saveReviews(reviews);
    Store.logEvent('move_urgent', { reviewId: review.id });
    kindPanelOpen = false;
    renderOriginal(review);
    // 누른 버튼이 사라지므로 초점을 새 배지로 옮긴다
    var badge = originalSlot.querySelector('.badge');
    badge.setAttribute('tabindex', '-1');
    badge.focus();
    showToast('급함으로 옮겼어요. 목록 맨 위에 보여요.', true);
  }

  function pickKind(kind) {
    var review = findReview(currentReviewId);
    if (!review || KINDS.indexOf(kind) === -1) return;
    var changed = Rules.classify(review).kind !== kind || review.ownerKind !== kind;
    review.ownerKind = kind;
    kindPanelOpen = false; // 고르면 닫힌다
    Store.saveReviews(reviews);
    var c = renderOriginal(review);
    var toggle = originalSlot.querySelector('[data-action="toggle-kind"]') || originalSlot.querySelector('.kind-sticker');
    if (toggle) { if (!toggle.matches('button')) toggle.setAttribute('tabindex', '-1'); toggle.focus(); }
    // 사장님이 아직 고치지 않은 초안은 고른 종류에 맞게 다시 만든다
    if (changed && (!review.draft || !review.draft.edited)) {
      review.draft = null;
      review.draftHistory = []; // 다른 종류의 초안으로는 되돌리지 않는다
      Store.saveReviews(reviews);
      renderDraft(review, c);
    }
  }

  // ---------- 답글 초안 (3단계) · 고치기 · 말투 · 다시 만들기 · 되돌리기 (4단계) ----------
  var REGEN_LIMIT = 3;    // (예시) PRD P-05 다시 만들기 3번까지
  var HISTORY_LIMIT = 10; // (예시) 되돌리기로 돌아갈 수 있는 단계 수
  var TONES = [
    { key: 'short', name: '더 짧게' },
    { key: 'polite', name: '더 정중하게' },
    { key: 'noApology', name: '사과 빼고' }
  ];
  var editing = null; // 고치는 중이면 { reviewId, before(고치기 전 초안), pushed }

  function copyDraft(d) { return JSON.parse(JSON.stringify(d)); }

  // 바꾸기 전 상태를 되돌리기 목록에 넣는다
  function remember(review, before) {
    if (!before || !before.text) return;
    review.draftHistory = (review.draftHistory || []).concat([copyDraft(before)]).slice(-HISTORY_LIMIT);
  }

  // 초안 보기: 문장마다 나눠서, 누른 문장이 선택된 채로 고치기 창이 열린다 (US-05)
  // 안전장치에 걸린 문장은 노란 밑줄 + 바로 아래 이유 한 줄과 [표현 바꾸기] [그대로 두기] (DESIGN.md 3-2)
  // 키보드로는 [고치기] 버튼으로 연다 (밑줄 안내 속 버튼과 겹치지 않게 보기 영역은 버튼으로 만들지 않는다)
  function buildDraftView(text, issues) {
    issues = issues || [];
    var view = el('div', 'draft__text body-lg');
    view.setAttribute('data-action', 'edit-draft');
    var lines = {};
    Rules.splitSentences(text).forEach(function (s) { (lines[s.line] = lines[s.line] || []).push(s); });
    text.split('\n').forEach(function (lineText, li) {
      var line = el('div', 'draft__line');
      (lines[li] || []).forEach(function (s, si) {
        var issue = null;
        issues.forEach(function (it, k) { if (it.start === s.start) issue = { it: it, k: k }; });
        var span = el(issue ? 'mark' : 'span', 'draft__sentence' + (issue ? ' draft__sentence--flag' : ''));
        span.setAttribute('data-start', s.start);
        span.setAttribute('data-end', s.end);
        if (issue) span.id = 'flag-' + issue.k;
        s.text.split(Drafts.BLANK).forEach(function (part, i) {
          if (i > 0) span.appendChild(el('span', 'draft__blank', Drafts.BLANK));
          if (part) span.appendChild(document.createTextNode(part));
        });
        if (si > 0) line.appendChild(document.createTextNode(' '));
        line.appendChild(span);
      });
      if (!lineText) line.appendChild(document.createTextNode(' '));
      view.appendChild(line);
      issues.forEach(function (it, k) {
        if (Rules.splitSentences(text).some(function (s) { return s.start === it.start && s.line === li; })) {
          view.appendChild(buildFlag(it, k));
        }
      });
    });
    return view;
  }

  function buildFlag(issue, k) {
    var box = el('div', 'draft-flag');
    box.setAttribute('data-action', 'flag'); // 안내를 눌러도 고치기 창이 열리지 않게
    var why = el('p', 'caption draft-flag__reason');
    why.innerHTML = ALERT_ICON;
    why.appendChild(el('span', '', issue.reason));
    why.id = 'flag-reason-' + k;
    box.appendChild(why);
    var row = el('div', 'draft-flag__actions');
    var fix = button('btn btn--secondary', '표현 바꾸기', 'flag-fix');
    fix.setAttribute('data-issue', k);
    fix.setAttribute('aria-describedby', why.id);
    var keep = button('btn btn--secondary', '그대로 두기', 'flag-keep');
    keep.setAttribute('data-issue', k);
    keep.setAttribute('aria-describedby', why.id);
    row.appendChild(fix);
    row.appendChild(keep);
    box.appendChild(row);
    return box;
  }

  function draftIssues(review) {
    var d = review.draft;
    return d && d.text ? Rules.checkDraft(d.text, review, d.keep, menuList(getShop())) : [];
  }

  function buildDraftLabel(edited) {
    var label = el('span', 'draft-label label');
    label.innerHTML = edited ? CHECK_SMALL : PENCIL_ICON;
    label.appendChild(el('span', '', edited ? '내가 고친 답글' : 'AI가 쓴 초안'));
    return label;
  }

  function button(className, text, action) {
    var b = el('button', className, text);
    b.type = 'button';
    b.setAttribute('data-action', action);
    return b;
  }

  // 답글 칸 위쪽: 라벨과 안내 문구 (고치는 중에도 바로 바뀐다)
  function renderDraftHead(review, head) {
    var d = review.draft;
    head.textContent = '';
    if (d.source === 'fallback' && !d.edited) {
      head.appendChild(el('p', 'body', '답글을 만드는 데 시간이 걸리고 있어요. 기본 답글 틀을 먼저 보여 드릴게요'));
    }
    head.appendChild(buildDraftLabel(d.edited));
    head.appendChild(el('p', 'caption text-secondary', d.edited
      ? '내가 고친 답글이에요. 확인하고 올려 주세요'
      : 'AI가 쓴 초안이에요. 확인하고 올려 주세요'));
  }

  // 답글 칸 아래쪽: 원문 보기 · 말투 칩 · 안내 · [고치기] [다시 만들기] [되돌리기]
  function renderDraftTools(review, c, tools) {
    var d = review.draft;
    var used = review.regenCount || 0;
    tools.textContent = '';

    // [원문 보기]: 고친 답글에서 AI가 처음 쓴 초안을 접었다 펴서 보여 준다 (D13)
    if (d.edited && d.aiText) {
      var origin = button('btn btn--text', '원문 보기', 'show-origin');
      origin.setAttribute('aria-expanded', 'false');
      origin.setAttribute('aria-controls', 'draft-origin');
      tools.appendChild(origin);
      var box = el('div', 'draft-origin');
      box.id = 'draft-origin';
      box.hidden = true;
      box.appendChild(el('p', 'label text-secondary', 'AI가 처음 쓴 초안'));
      box.appendChild(el('p', 'body draft-origin__text', d.aiText));
      tools.appendChild(box);
    }

    // 말투 칩 (DESIGN.md 5번): 함께 켤 수 있다 (D12). 기본 틀에는 없음
    var ai = d.source !== 'owner'; // 위험 리뷰에 사장님이 직접 쓴 답글에는 AI 도구가 없다
    if (ai && d.source !== 'fallback') {
      var group = el('div', 'tone-chips');
      group.setAttribute('role', 'group');
      group.setAttribute('aria-label', '말투');
      TONES.forEach(function (t) {
        if (t.key === 'noApology' && !(d.tone && d.tone.noApology) &&
            !Drafts.hasApology(review, c.kind, { attempt: d.attempt, shop: getShop() })) return;
        var on = !!(d.tone && d.tone[t.key]);
        var chip = button('chip label', '', 'tone');
        chip.setAttribute('data-tone', t.key);
        chip.setAttribute('aria-pressed', on ? 'true' : 'false');
        if (on) chip.innerHTML = CHECK_SMALL;
        chip.appendChild(el('span', '', t.name));
        chip.disabled = d.edited;
        group.appendChild(chip);
      });
      tools.appendChild(group);
    }

    // 고친 답글은 AI가 바꾸지 않는다 (US-05, D11)
    if (d.edited && ai) {
      tools.appendChild(el('p', 'caption text-secondary', '고친 답글은 AI가 바꾸지 않아요. AI 초안으로 돌아가려면 [되돌리기]를 눌러 주세요.'));
    }
    if (ai && used >= REGEN_LIMIT) {
      tools.appendChild(el('p', 'body', '다시 만들기는 3번까지예요. 직접 고쳐 보시겠어요?'));
    }

    var actions = el('div', 'draft-actions');
    actions.appendChild(button('btn btn--secondary', '고치기', 'edit-draft'));
    if (ai) {
      var regen = button('btn btn--secondary', '다시 만들기', 'regenerate');
      regen.disabled = d.edited || used >= REGEN_LIMIT;
      actions.appendChild(regen);
    }
    if (review.draftHistory && review.draftHistory.length) {
      actions.appendChild(button('btn btn--secondary', '되돌리기', 'undo-draft'));
    }
    tools.appendChild(actions);
  }

  // 답글 칸: 만드는 중 / 초안 / 기본 틀(늦거나 실패) / 위험 리뷰라 만들지 않음
  function renderDraft(review, c) {
    editing = null;
    draftSlot.textContent = '';
    draftSlot.className = 'card stack-sm';
    draftSlot.removeAttribute('aria-busy');

    var d = review.draft;
    if (c.kind === '위험') {
      // P-06: 초안을 만들지 않는다. 대응 방법을 안내하고, 사장님이 원하면 직접 쓴다 (AI는 쓰지 않음)
      draftSlot.appendChild(el('p', 'body', '이 리뷰는 직접 확인이 필요해요'));
      draftSlot.appendChild(el('p', 'caption text-secondary', '협박·욕설·신고 같은 말이 있는 리뷰에는 AI가 답글 초안을 만들지 않아요.'));
      draftSlot.appendChild(buildRiskGuide(review));
      if (!d || d.source !== 'owner' || d.kind !== '위험') {
        var own = el('div', 'draft-actions');
        own.appendChild(button('btn btn--secondary', '고치기', 'write-own'));
        draftSlot.appendChild(own);
        draftSlot.appendChild(el('p', 'caption text-secondary', '[고치기]를 누르면 답글을 직접 쓸 수 있어요.'));
        updateCopyButton();
        return;
      }
    }

    // D21: 가게 정보를 바꾼 뒤, 고치지도 복사하지도 않은 AI 초안은 새 정보로 다시 만든다 (다시 만들기 횟수에 넣지 않음)
    var stale = d && d.text && d.source === 'ai' && !d.edited && !review.copiedAt &&
      (d.shopAt || null) !== (getShop().savedAt || null);
    if (c.kind !== '위험' && (!d || !d.text || d.kind !== c.kind || d.source === 'owner' || stale)) {
      generateDraft(review, c, { attempt: (d && d.attempt) || 0, tone: (d && d.tone) || {} }, null);
      return;
    }

    var head = el('div', 'stack-sm draft-head');
    var body = el('div', 'draft__body');
    var tools = el('div', 'stack-sm draft-tools');
    renderDraftHead(review, head);
    body.appendChild(buildDraftView(d.text, draftIssues(review)));
    renderDraftTools(review, c, tools);
    draftSlot.appendChild(head);
    draftSlot.appendChild(body);
    draftSlot.appendChild(tools);
    updateCopyButton();
  }

  // 초안을 (다시) 만든다. 끝나면 바뀌기 전 초안을 되돌리기 목록에 넣는다
  function generateDraft(review, c, spec, before) {
    var job = ++draftJob;
    editing = null;
    draftSlot.textContent = '';
    draftSlot.className = 'card stack-sm';
    draftSlot.setAttribute('aria-busy', 'true');
    var loading = el('p', 'body draft__loading', '답글을 만들고 있어요');
    loading.setAttribute('tabindex', '-1');
    draftSlot.appendChild(loading);
    updateCopyButton();
    var hadFocus = document.activeElement && draftSlot.contains(document.activeElement) || before;
    if (hadFocus) loading.focus();

    Drafts.generate(review, c.kind, { attempt: spec.attempt, tone: spec.tone, shop: getShop() }).then(function (text) {
      return { text: text, source: 'ai' };
    }, function () {
      return { text: Drafts.fallback(review, getShop()), source: 'fallback' };
    }).then(function (result) {
      if (job !== draftJob) return; // 그사이 다른 리뷰로 갔거나 다시 눌렀다
      remember(review, before);
      review.draft = {
        text: result.text, aiText: result.text, source: result.source, kind: c.kind,
        attempt: spec.attempt, tone: spec.tone, edited: false, createdAt: new Date().toISOString(),
        shopAt: getShop().savedAt || null
      };
      Store.saveReviews(reviews);
      if (currentReviewId !== review.id) return;
      renderDraft(review, c);
      if (hadFocus && spec.focus) {
        var target = draftSlot.querySelector(spec.focus);
        if (target && !target.disabled) target.focus();
        else { var t = draftSlot.querySelector('.draft__text'); if (t) t.focus(); }
      }
    });
  }

  function regenerate() {
    var review = findReview(currentReviewId);
    if (!review) return;
    var d = review.draft || {};
    if (d.edited || (review.regenCount || 0) >= REGEN_LIMIT) return;
    review.regenCount = (review.regenCount || 0) + 1; // 실패 뒤 다시 만들기도 센다
    Store.saveReviews(reviews);
    generateDraft(review, Rules.classify(review),
      { attempt: (d.attempt || 0) + 1, tone: d.tone || {}, focus: '[data-action="regenerate"]' },
      d.text ? d : null);
  }

  function toggleTone(key) {
    var review = findReview(currentReviewId);
    if (!review || !review.draft || review.draft.edited) return;
    var d = review.draft;
    var tone = Object.assign({}, d.tone || {});
    tone[key] = !tone[key];
    generateDraft(review, Rules.classify(review),
      { attempt: d.attempt || 0, tone: tone, focus: '[data-tone="' + key + '"]' }, d);
  }

  function undoDraft() {
    var review = findReview(currentReviewId);
    if (!review || !review.draftHistory || !review.draftHistory.length) return;
    draftJob++; // 만드는 중이던 초안은 버린다
    review.draft = review.draftHistory.pop();
    Store.saveReviews(reviews);
    renderDraft(review, Rules.classify(review));
    var again = draftSlot.querySelector('[data-action="undo-draft"]');
    (again || draftSlot.querySelector('.draft__text')).focus();
    showToast('되돌렸어요.', true);
  }

  // ----- 고치기 (DESIGN.md 6번 초안 편집창) -----
  function editDraft(selStart, selEnd) {
    var review = findReview(currentReviewId);
    var body = draftSlot.querySelector('.draft__body');
    if (!review || !review.draft || !body || editing) return;
    var d = review.draft;
    editing = { reviewId: review.id, before: copyDraft(d), pushed: false };

    var label = el('label', 'visually-hidden', '답글 고치기');
    label.setAttribute('for', 'draft-editor');
    var box = el('textarea', 'field draft__editor body-lg');
    box.id = 'draft-editor';
    box.value = d.text;
    var count = el('p', 'caption text-secondary draft__count');
    count.setAttribute('aria-live', 'polite');
    body.textContent = '';
    body.appendChild(label);
    body.appendChild(box);
    body.appendChild(count);

    var fit = function () { box.style.height = 'auto'; box.style.height = box.scrollHeight + 2 + 'px'; };
    var showCount = function () { count.textContent = box.value.length + '자'; };
    showCount();
    fit();
    box.focus();
    var end = box.value.length;
    var s = selStart === undefined ? end : Math.min(selStart, end);
    var e = selEnd === undefined ? end : Math.min(selEnd, end);
    box.setSelectionRange(s, e);

    box.addEventListener('input', function () {
      if (!editing) return;
      if (!editing.pushed) { remember(review, editing.before); editing.pushed = true; }
      d.text = box.value;
      d.edited = d.text !== d.aiText;
      Store.saveReviews(reviews);
      fit();
      showCount();
      // 라벨·잠금·되돌리기를 바로 바꾼다 (입력창은 그대로)
      renderDraftHead(review, draftSlot.querySelector('.draft-head'));
      renderDraftTools(review, Rules.classify(review), draftSlot.querySelector('.draft-tools'));
    });
    box.addEventListener('blur', function () {
      if (!editing) return;
      editing = null;
      body.textContent = '';
      body.appendChild(buildDraftView(review.draft.text, draftIssues(review)));
      updateCopyButton();
    });
  }

  // 누른 문장을 찾아 그 문장이 선택된 채로 고치기 창을 연다
  function editFromTap(target) {
    var sentence = target.closest('.draft__sentence');
    if (sentence) editDraft(+sentence.getAttribute('data-start'), +sentence.getAttribute('data-end'));
    else editDraft();
  }

  function toggleOrigin(btn) {
    var box = document.getElementById('draft-origin');
    if (!box) return;
    box.hidden = !box.hidden;
    btn.setAttribute('aria-expanded', box.hidden ? 'false' : 'true');
  }

  // ----- 위험 리뷰 [대응 방법 보기] (6단계, PRD P-06) -----
  var guideOpen = false;
  var RISK_STEPS = [
    '바로 답하지 말고 한 번 쉬어 주세요. 감정이 담긴 답글은 다툼을 키울 수 있어요.',
    '주문 내역, 음식 사진, 배달 기록으로 사실을 먼저 확인해 주세요.',
    '욕설·허위 내용이면 배달앱 고객센터에 리뷰 신고나 게시 중단을 요청할 수 있어요.',
    '협박을 받았다면 내용을 캡처해 두고 112에 신고해 주세요.',
    '답글을 단다면 사실만 짧게, 개인정보 없이 써 주세요.'
  ];

  function buildRiskGuide(review) {
    var wrap = el('div', 'stack-sm');
    var toggle = button('btn btn--secondary', '대응 방법 보기', 'show-guide');
    toggle.setAttribute('aria-expanded', guideOpen ? 'true' : 'false');
    toggle.setAttribute('aria-controls', 'risk-guide');
    wrap.appendChild(toggle);
    var panel = el('div', 'kind-panel risk-guide');
    panel.id = 'risk-guide';
    panel.hidden = !guideOpen;
    var list = el('ol', 'risk-guide__list body');
    RISK_STEPS.forEach(function (t) { list.appendChild(el('li', '', t)); });
    panel.appendChild(list);
    panel.appendChild(el('p', 'caption text-secondary', '이 안내는 법률 자문이 아니에요. 필요하면 전문가와 상담해 주세요.'));
    wrap.appendChild(panel);
    return wrap;
  }

  function toggleGuide() {
    var review = findReview(currentReviewId);
    if (!review) return;
    guideOpen = !guideOpen;
    if (guideOpen && !review.riskHandledAt) {
      review.riskHandledAt = new Date().toISOString(); // D17: 대응 방법을 열어 보면 처리됨
      Store.saveReviews(reviews);
    }
    renderDraft(review, Rules.classify(review));
    draftSlot.querySelector('[data-action="show-guide"]').focus();
  }

  // 위험 리뷰에 사장님이 직접 쓰기 (AI 글 없음)
  function writeOwn() {
    var review = findReview(currentReviewId);
    if (!review) return;
    review.draft = { text: '', aiText: '', source: 'owner', kind: '위험', attempt: 0, tone: {}, edited: true,
      createdAt: new Date().toISOString() };
    Store.saveReviews(reviews);
    renderDraft(review, Rules.classify(review));
    editDraft();
  }

  // ----- 노란 밑줄: [표현 바꾸기] [그대로 두기] (6단계, PRD P-01) -----
  function fixIssue(k) {
    var review = findReview(currentReviewId);
    var it = review && draftIssues(review)[k];
    if (!it) return;
    var d = review.draft;
    remember(review, d);
    d.text = d.text.slice(0, it.start) + it.replacement + d.text.slice(it.end);
    if (!d.edited) d.aiText = d.text; // 아직 고치지 않은 AI 초안이면 AI 초안 자체를 고친 것으로 본다
    Store.saveReviews(reviews);
    renderDraft(review, Rules.classify(review));
    focusAfterFlag(k);
    showToast('표현을 바꿨어요. [되돌리기]로 되돌릴 수 있어요.', true);
  }

  function keepIssue(k) {
    var review = findReview(currentReviewId);
    var it = review && draftIssues(review)[k];
    if (!it) return;
    review.draft.keep = (review.draft.keep || []).concat([it.key]);
    Store.saveReviews(reviews);
    renderDraft(review, Rules.classify(review));
    focusAfterFlag(k);
  }

  // 남은 밑줄 안내가 있으면 그 [표현 바꾸기]로, 없으면 [고치기]로 초점
  function focusAfterFlag(k) {
    var next = draftSlot.querySelector('[data-action="flag-fix"][data-issue="' + k + '"]') ||
      draftSlot.querySelector('[data-action="flag-fix"]') ||
      draftSlot.querySelector('.draft-actions [data-action="edit-draft"]');
    if (next) next.focus();
  }

  // ----- 복사하기 (5단계, PRD P-02 · DESIGN.md 8번) -----
  var copyButton = document.getElementById('copy-button');
  var copyConfirmed = false; // '확인 필요' 리뷰에서 [확인하고 복사하기]를 한 번 눌렀는지 (D14)

  // 하단 [복사하기]: 초안이 없거나 만드는 중이면 잠금, '확인 필요'면 [확인하고 복사하기]
  function updateCopyButton() {
    var review = findReview(currentReviewId);
    var c = review && Rules.classify(review);
    var d = review && review.draft;
    var usable = !!(d && d.text) && (c.kind !== '위험' || d.source === 'owner');
    var ready = usable && !draftSlot.hasAttribute('aria-busy');
    // '확인 필요' 리뷰, 또는 노란 밑줄이 남은 답글은 한 번 더 확인 (D14, D19)
    var check = !!review && (c.badge === 'check' || (usable && draftIssues(review).length > 0));
    copyButton.disabled = !ready;
    copyButton.textContent = check && !copyConfirmed ? '확인하고 복사하기' : '복사하기';
  }

  // 답글 칸 맨 위 안내 한 줄 (복사 전에 확인할 것)
  function showDraftNotice(text) {
    var notice = draftSlot.querySelector('.draft-notice');
    if (!notice) {
      notice = el('p', 'body draft-notice');
      notice.setAttribute('role', 'status');
      draftSlot.insertBefore(notice, draftSlot.firstChild);
    }
    notice.textContent = text;
  }

  // 고친 정도: 그대로 / 일부 고침 / 새로 씀 (PRD 3장 사용 기록, 9단계에서 요약)
  function editLevel(draft) {
    if (draft.source === 'owner') return 'rewritten'; // 위험 리뷰에 직접 쓴 답글
    if (!draft.aiText || draft.text === draft.aiText) return 'as-is';
    var words = function (t) { return t.replace(/[.,!?~]/g, ' ').split(/\s+/).filter(Boolean); };
    var ai = words(draft.aiText);
    var mine = words(draft.text);
    var pool = ai.slice();
    var kept = 0;
    mine.forEach(function (w) { var i = pool.indexOf(w); if (i !== -1) { kept++; pool.splice(i, 1); } });
    return kept / Math.max(ai.length, mine.length, 1) >= 0.5 ? 'partial' : 'rewritten';
  }

  // 클립보드에 쓰기. 막힌 브라우저에서는 예전 방법으로 한 번 더
  function writeClipboard(text) {
    var legacy = function () {
      var box = document.createElement('textarea');
      box.value = text;
      box.setAttribute('readonly', '');
      box.style.position = 'fixed';
      box.style.top = '-1000px';
      document.body.appendChild(box);
      box.select();
      box.setSelectionRange(0, text.length);
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(box);
      return ok ? Promise.resolve() : Promise.reject(new Error('copy blocked'));
    };
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(legacy);
    }
    return legacy();
  }

  function copyReply() {
    var review = findReview(currentReviewId);
    if (!review || !review.draft || copyButton.disabled) return;
    var c = Rules.classify(review);
    var d = review.draft;

    // D19: 노란 밑줄이 남았으면 그 문장부터 확인
    var issues = draftIssues(review);
    if (issues.length && !copyConfirmed) {
      copyConfirmed = true;
      showDraftNotice('밑줄 친 문장을 확인해 주세요. 괜찮으면 [복사하기]를 눌러 주세요.');
      var first = document.getElementById('flag-0');
      (first || draftSlot).scrollIntoView({ block: 'center', behavior: 'smooth' });
      updateCopyButton();
      return;
    }
    // D14: '확인 필요' 리뷰는 한 번 더 읽게 한 뒤 복사
    if (c.badge === 'check' && !copyConfirmed) {
      copyConfirmed = true;
      showDraftNotice('확인 필요 이유를 보고 답글을 한 번 더 읽어 주세요. 괜찮으면 [복사하기]를 눌러 주세요.');
      draftSlot.scrollIntoView({ block: 'start', behavior: 'smooth' });
      updateCopyButton();
      return;
    }
    if (!d.text.trim()) {
      showDraftNotice('답글이 비어 있어요. [고치기]로 답글을 써 주세요.');
      return;
    }
    // D15: 채울 자리가 남아 있으면 복사하지 않고 그 자리를 연다
    var blank = d.text.indexOf(Drafts.BLANK);
    if (blank !== -1) {
      showDraftNotice('[여기에 답을 적어 주세요] 자리를 채워 주세요.');
      draftSlot.scrollIntoView({ block: 'start' });
      editDraft(blank, blank + Drafts.BLANK.length);
      return;
    }

    var text = d.text;
    writeClipboard(text).then(function () {
      review.copiedAt = new Date().toISOString();
      review.copiedText = text;
      review.copyEdit = editLevel(d); // as-is · partial · rewritten
      review.copyCount = (review.copyCount || 0) + 1;
      Store.saveReviews(reviews);
      Store.logEvent('copy', { reviewId: review.id, edit: review.copyEdit, kind: c.kind });
      var notice = draftSlot.querySelector('.draft-notice');
      if (notice) notice.parentNode.removeChild(notice);
      showToast('답글을 복사했어요. 배달앱 리뷰 화면에 붙여 넣어 주세요.', true);
    }, function () {
      showToast('복사하지 못했어요. 답글을 길게 눌러 직접 복사해 주세요.', false);
    });
  }

  function renderReview() {
    var review = findReview(currentReviewId);
    originalSlot.textContent = '';
    draftJob++;
    if (!review) return;
    kindPanelOpen = false;
    copyConfirmed = false;
    guideOpen = false;
    var c = renderOriginal(review);
    renderDraft(review, c);
  }

  // ---------- 내 가게 설정 (7단계, PRD US-03 · US-04) ----------
  var shopForm = document.querySelector('[data-slot="shop-form"]');
  var shopPreview = document.querySelector('[data-slot="shop-preview"]');
  var shopStyle = document.getElementById('shop-style');
  var SHOP_FIELDS = ['name', 'greeting', 'closing', 'sample', 'menu'];
  var PREVIEW_REVIEW = { id: 'preview', nickname: '단골손님', stars: 5, text: '항상 맛있게 먹고 있어요. 또 시킬게요!' };

  function getShop() { return Store.getShop(); }

  // 메뉴 칸 → 목록
  function menuList(shop) {
    return String((shop && shop.menu) || '').split(/[,，、\n]/).map(function (m) { return m.trim(); }).filter(Boolean);
  }

  function readShopForm() {
    var shop = {};
    SHOP_FIELDS.forEach(function (k) { shop[k] = shopForm.elements[k].value.trim(); });
    return shop;
  }

  function renderShopPreview() {
    var shop = readShopForm();
    shopPreview.textContent = Drafts.compose(PREVIEW_REVIEW, '칭찬', { shop: shop });
    var style = Drafts.analyzeStyle(shop.sample);
    shopStyle.hidden = !style;
    shopStyle.textContent = style ? '읽은 말투: ' + Drafts.describeStyle(style) : '';
  }

  function renderShop() {
    var shop = getShop();
    SHOP_FIELDS.forEach(function (k) { shopForm.elements[k].value = shop[k] || ''; });
    ['greeting', 'closing'].forEach(function (k) { setFieldError(k, ''); });
    renderShopPreview();
  }

  function setFieldError(name, text) {
    var box = document.getElementById('shop-' + name + '-error');
    var input = shopForm.elements[name];
    box.textContent = text;
    box.hidden = !text;
    if (text) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }

  // 인사말·맺음말에 약속 문장이나 개인정보가 있으면 저장하지 않고 알린다 (P-01)
  function checkOwnLine(name, text) {
    var issue = Rules.checkDraft(text, { text: '' }).filter(function (i) { return i.type === 'promise' || i.type === 'personal'; })[0];
    setFieldError(name, issue ? issue.reason + ' 이 문장은 모든 답글에 들어가요.' : '');
    return !issue;
  }

  function saveShop() {
    var shop = readShopForm();
    var ok = checkOwnLine('greeting', shop.greeting) & checkOwnLine('closing', shop.closing);
    if (!ok) {
      var bad = shopForm.querySelector('[aria-invalid="true"]');
      bad.focus();
      return;
    }
    shop.savedAt = new Date().toISOString(); // D21: 이 값이 바뀌면 고치지 않은 초안을 새로 만든다
    Store.saveShop(shop);
    showToast('가게 정보를 저장했어요. 새 초안부터 반영돼요.', true);
  }

  shopForm.addEventListener('input', function (event) {
    // 고치기 시작하면 그 칸의 안내는 지운다
    if (event.target.name === 'greeting' || event.target.name === 'closing') setFieldError(event.target.name, '');
    renderShopPreview();
  });
  shopForm.addEventListener('submit', function (event) { event.preventDefault(); saveShop(); });

  // ---------- 남긴 기록 (9단계, PRD 3장 사용 기록) ----------
  var logSlot = document.querySelector('[data-slot="guide-log"]');
  var EDIT_NAMES = { 'as-is': '그대로', partial: '일부 고침', rewritten: '새로 씀' };

  // 9단계 전에 쌓인 기록(리뷰에 저장된 값)을 처음 한 번 사용 기록으로 옮겨 담는다
  function migrateEvents() {
    if (Store.getEvents() !== null) return;
    var list = [];
    var byDay = {};
    reviews.forEach(function (r) {
      if (r.pastedAt) byDay[r.pastedAt] = (byDay[r.pastedAt] || 0) + 1;
      if (r.copiedAt) list.push({ type: 'copy', at: r.copiedAt, reviewId: r.id, edit: r.copyEdit || 'as-is' });
      if (r.movedUrgentAt) list.push({ type: 'move_urgent', at: r.movedUrgentAt, reviewId: r.id });
    });
    Object.keys(byDay).forEach(function (at) { list.push({ type: 'import', at: at, count: byDay[at] }); });
    list.sort(function (a, b) { return a.at < b.at ? -1 : 1; });
    Store.saveEvents(list);
  }

  function dayLabel(iso) {
    var d = new Date(iso);
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
  }

  function pct(n, total) { return total ? Math.round(n / total * 100) + '%' : '0%'; }

  function summarizeEvents(events) {
    var days = [];
    var imported = 0;
    var lastCopy = {}; // 같은 리뷰를 여러 번 복사하면 마지막 복사의 고친 정도로 센다
    var moved = 0;
    events.forEach(function (e) {
      if (e.type === 'import') {
        imported += e.count || 0;
        var day = new Date(e.at).toDateString();
        if (days.indexOf(day) === -1) days.push(day);
      }
      if (e.type === 'copy') lastCopy[e.reviewId || e.at] = e.edit || 'as-is';
      if (e.type === 'move_urgent') moved++;
    });
    var edits = { 'as-is': 0, partial: 0, rewritten: 0 };
    Object.keys(lastCopy).forEach(function (k) { edits[lastCopy[k]] = (edits[lastCopy[k]] || 0) + 1; });
    var copied = Object.keys(lastCopy).length;
    return { days: days, imported: imported, copied: copied, edits: edits, moved: moved };
  }

  function renderGuide() {
    migrateEvents();
    var events = Store.getEvents() || [];
    logSlot.textContent = '';
    logSlot.className = 'card stack';
    if (!events.length) {
      logSlot.appendChild(el('p', 'body', '아직 남긴 기록이 없어요. 리뷰를 가져오면 여기에 쌓여요.'));
      return;
    }
    var sum = summarizeEvents(events);
    var dl = el('dl', 'data-list');
    var row = function (title, value, note) {
      var div = el('div');
      div.appendChild(el('dt', 'label', title));
      var dd = el('dd', 'body', value);
      div.appendChild(dd);
      if (note) div.appendChild(el('dd', 'caption text-secondary', note));
      dl.appendChild(div);
    };
    var recent = sum.days.slice(-5).reverse().map(function (d) { return dayLabel(d); }).join(', ');
    row('리뷰를 붙여 넣은 날', sum.days.length ? '모두 ' + sum.days.length + '일 · 리뷰 ' + sum.imported + '개' : '없음',
      sum.days.length ? '최근: ' + recent : null);
    row('복사한 초안 수', sum.copied + '개');
    row('고친 정도', sum.copied
      ? ['as-is', 'partial', 'rewritten'].map(function (k) {
          return EDIT_NAMES[k] + ' ' + sum.edits[k] + '개(' + pct(sum.edits[k], sum.copied) + ')';
        }).join(' · ')
      : '아직 복사한 초안이 없어요');
    row('분류를 고친 비율', pct(sum.moved, sum.imported),
      '[급함으로 옮기기] ' + sum.moved + '번 ÷ 가져온 리뷰 ' + sum.imported + '개');
    logSlot.appendChild(dl);
    logSlot.appendChild(el('p', 'caption text-secondary',
      '기록은 이 휴대폰에만 있어요. 이 화면을 캡처해 기획자에게 보내 주시면 서비스 개선에 큰 도움이 돼요.'));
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
    if (action === 'toggle-kind') toggleKindPanel();
    if (action === 'pick-kind') pickKind(target.getAttribute('data-kind'));
    if (action === 'regenerate') regenerate();
    if (action === 'tone') toggleTone(target.getAttribute('data-tone'));
    if (action === 'undo-draft') undoDraft();
    if (action === 'copy') copyReply();
    if (action === 'save-shop') saveShop();
    if (action === 'show-guide') toggleGuide();
    if (action === 'write-own') writeOwn();
    if (action === 'flag-fix') fixIssue(+target.getAttribute('data-issue'));
    if (action === 'flag-keep') keepIssue(+target.getAttribute('data-issue'));
    if (action === 'show-origin') toggleOrigin(target);
    if (action === 'edit-draft') {
      if (target.classList.contains('draft__text')) editFromTap(event.target);
      else editDraft();
    }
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
