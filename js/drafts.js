/*
 * 사장님 답글 비서 — 답글 초안 (가짜 AI, project.md 3장)
 * 외부 AI를 부르지 않고, 미리 준비한 문장 틀을 리뷰 내용에 맞춰 채운다.
 *
 * 지키는 것
 * - 할인·환불·보상·다음 주문 약속 문장은 틀에 넣지 않는다 (PRD P-01)
 * - 리뷰에 없는 메뉴 이름을 넣지 않는다 (문제 부분은 '식감'·'배달 시간'처럼 일반 낱말로만 짚는다)
 * - 이름은 손님 닉네임만 쓴다. 닉네임이 없으면(손님) "고객님"
 * - 가게만 아는 답이 필요한 곳은 BLANK 자리로 남긴다 ("가게 사정이 담긴 답은 사장님이 채워 주세요")
 * - 위험 리뷰는 초안을 만들지 않는다 (PRD P-06, 3단계 결정 D10)
 * - 말투 버튼(4단계): [더 짧게] [더 정중하게] [사과 빼고]는 함께 켤 수 있다 (D12)
 */
(function (root) {
  'use strict';

  var BLANK = '[여기에 답을 적어 주세요]';
  var DEFAULT_GREETING = '안녕하세요. 사장입니다.'; // 7단계에서 가게 정보의 인사말로 바꾼다
  var DELAY_MIN_MS = 800;   // 진짜 AI처럼 잠깐 기다린다
  var DELAY_MAX_MS = 1600;
  var TIMEOUT_MS = 10000;   // (예시) PRD US-02 '10초 안에'. 넘으면 기본 틀 (P-05)

  // 리뷰 속 불만 낱말 → 초안에서 짚을 말 (메뉴 이름 대신 일반 낱말)
  var ISSUES = [
    { re: /눅눅|바삭하지\s*않/, name: '식감' },
    { re: /식었|식어|차가웠|차갑|덜\s*데워/, name: '음식 온도' },
    { re: /불어서|불었|퍼졌/, name: '면 상태' },
    { re: /늦|오래\s*걸|1시간|한\s*시간/, name: '배달 시간' },
    { re: /짰|짜요|짜게|짜네|싱거/, name: '간' },
    { re: /양이|적어|적었|적네|적음/, name: '양' },
    { re: /다른\s*메뉴|잘못\s*왔|누락|빠졌|안\s*왔|안왔|안\s*와서|안\s*받겠|기본소스/, name: '주문 내용' },
    { re: /새서|새고|샜|젖었/, name: '포장 상태' },
    { re: /불친절|전화도\s*안|전화\s*안/, name: '응대' },
    { re: /퍽퍽|질기|질겼|딱딱|탔어|탄\s*맛|덜\s*익/, name: '조리 상태' },
    { re: /비싸/, name: '가격' }
  ];
  var POSITIVE = /맛있|맛나|최고|친절|좋아|좋았|좋네|감사|번창|추천|바삭|찰떡|미쳤|무난/;
  var REGULAR = /또\s*시|재주문|단골|항상|자주/;
  var QUESTION = /\?|？|되나요|있나요|하나요|인가요|언제|가능한가|궁금/;

  // 받침이 있으면 '은/이/과', 없으면 '는/가/와'
  function hasBatchim(word) {
    var code = word.charCodeAt(word.length - 1);
    if (code < 0xAC00 || code > 0xD7A3) return false;
    return (code - 0xAC00) % 28 !== 0;
  }
  function josa(word, withB, without) { return word + (hasBatchim(word) ? withB : without); }

  // '으로/로': 받침이 없거나 ㄹ 받침이면 '로'
  function withRo(word) {
    var code = word.charCodeAt(word.length - 1);
    var rieul = code >= 0xAC00 && code <= 0xD7A3 && (code - 0xAC00) % 28 === 8;
    return word + (hasBatchim(word) && !rieul ? '으로' : '로');
  }

  function findIssues(text) {
    var found = [];
    ISSUES.forEach(function (i) { if (found.length < 2 && i.re.test(text)) found.push(i.name); });
    return found;
  }

  function issuePhrase(issues) {
    if (!issues.length) return '말씀해 주신 부분';
    if (issues.length === 1) return issues[0];
    return josa(issues[0], '과', '와') + ' ' + issues[1];
  }

  // 같은 리뷰는 같은 초안, [다시 만들기](attempt)마다 다른 틀
  function pick(list, review, attempt) {
    var s = String(review.id || review.text || '') + '#' + (attempt || 0);
    var h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return list[h % list.length];
  }

  function nameOf(review) {
    var n = (review.nickname || '').trim();
    return !n || n === '손님' ? '고객님' : n + '님';
  }

  function opening(review, greeting) {
    return nameOf(review) + ', ' + (greeting || DEFAULT_GREETING);
  }

  var PRAISE = [
    '맛있게 드셨다니 정말 기뻐요. 남겨 주신 리뷰 덕분에 오늘도 힘이 납니다.',
    '좋게 봐 주셔서 감사합니다. 정성껏 만든 보람이 있네요.',
    '따뜻한 리뷰 남겨 주셔서 고맙습니다. 읽으면서 저도 기분이 좋아졌어요.'
  ];
  var PRAISE_REGULAR = [
    '자주 찾아 주셔서 늘 감사한 마음이에요.',
    '다시 찾아 주셔서 정말 반가워요.'
  ];
  var PRAISE_END = ['또 찾아 주세요. 감사합니다!', '맛있는 한 끼 되셨길 바라요. 감사합니다!'];

  var SORRY = [
    function (p) { return withRo(p) + ' 불편을 드려 죄송합니다.'; },
    function (p) { return josa(p, '이', '가') + ' 아쉬우셨다니 마음이 무겁습니다. 죄송합니다.'; },
    function (p) { return josa(p, '은', '는') + ' 저희가 더 신경 썼어야 했는데 죄송합니다.'; }
  ];
  var CHECK = [
    function (p) { return '말씀해 주신 ' + josa(p, '은', '는') + ' 꼼꼼히 확인하겠습니다.'; },
    function (p) { return josa(p, '은', '는') + ' 가게에서 함께 다시 살펴보겠습니다.'; },
    // D18: 진짜 AI가 저지르는 실수를 흉내 낸 약속 문장. 6단계 안전장치가 노란 밑줄로 잡는다
    function (p) { return josa(p, '은', '는') + ' 다음 주문 때는 꼭 더 챙겨 드릴게요.'; }
  ];
  var COMPLAINT_END = ['솔직한 의견 남겨 주셔서 감사합니다.', '불편한 점을 알려 주셔서 고맙습니다.'];

  // 초안을 줄 단위로 만든다. 줄마다 역할을 붙여 말투 버튼이 다룰 수 있게 한다
  // role: open(인사) · core(꼭 필요한 말) · apology(사과) · extra(덧붙이는 말) · end(맺음)
  function composeLines(review, kind, attempt, greeting) {
    var text = review.text || '';
    var lines = [{ role: 'open', text: opening(review, greeting) }];
    var add = function (role, t) { lines.push({ role: role, text: t }); };

    if (kind === '칭찬') {
      if (REGULAR.test(text)) add('extra', pick(PRAISE_REGULAR, review, attempt));
      add('core', pick(PRAISE, review, attempt));
      if (QUESTION.test(text)) add('core', '물어보신 내용은 ' + BLANK);
      add('end', pick(PRAISE_END, review, attempt));
    } else if (kind === '불만') {
      var issues = findIssues(text);
      var p = issuePhrase(issues);
      if (POSITIVE.test(text)) add('extra', '좋게 봐 주신 부분도 있어 감사합니다.');
      if (issues.length) {
        add('apology', pick(SORRY, review, attempt)(p));
        add('core', pick(CHECK, review, attempt)(p));
      } else {
        add('apology', '불편을 드려 죄송합니다.');
        add('core', '말씀해 주신 부분은 꼼꼼히 확인하겠습니다.');
      }
      add('end', pick(COMPLAINT_END, review, attempt));
    } else { // 문의
      add('extra', '문의 남겨 주셔서 감사합니다.');
      add('core', BLANK);
      add('end', '궁금한 점은 언제든 남겨 주세요.');
    }
    return lines;
  }

  // [더 정중하게]: 문장 끝을 '~습니다'로, "진심으로"를 한 번 더한다
  var POLITE = [
    [/정말 기뻐요/g, '진심으로 기쁩니다'], [/기뻐요/g, '기쁩니다'], [/반가워요/g, '반갑습니다'],
    [/마음이에요/g, '마음입니다'], [/좋아졌어요/g, '좋아졌습니다'], [/있네요/g, '있습니다'],
    [/찾아 주세요/g, '찾아 주시기 바랍니다'], [/남겨 주세요/g, '남겨 주시기 바랍니다'],
    [/되셨길 바라요/g, '되셨기를 바랍니다'], [/고맙습니다/g, '감사드립니다'],
    [/죄송합니다/g, '진심으로 사과드립니다'], [/!/g, '.']
  ];

  function applyTone(lines, tone) {
    tone = tone || {};
    var out = lines.slice();
    if (tone.noApology) {
      // 사과 문장을 빼고, 그 자리에 감사 한 줄 (이미 감사 줄이 있으면 넣지 않음)
      var had = false;
      out = out.filter(function (l) {
        var sorry = l.role === 'apology' || /죄송|사과드립/.test(l.text);
        if (sorry) had = true;
        return !sorry;
      });
      if (had && !out.some(function (l) { return /말씀해 주셔서 감사/.test(l.text); })) {
        out.splice(1, 0, { role: 'core', text: '말씀해 주셔서 감사합니다.' });
      }
    }
    if (tone.short) {
      // 인사 + 사과 + 꼭 필요한 말만
      out = out.filter(function (l) { return l.role === 'open' || l.role === 'core' || l.role === 'apology'; });
    }
    var text = out.map(function (l) { return l.text; }).join('\n');
    if (tone.polite) {
      POLITE.forEach(function (r) { text = text.replace(r[0], r[1]); });
      // 두 번 "진심으로"가 나오면 처음 것만 남긴다
      var first = text.indexOf('진심으로');
      if (first !== -1) text = text.slice(0, first + 4) + text.slice(first + 4).replace(/진심으로 /g, '');
    }
    return text;
  }

  // 초안 글을 만든다 (화면 없이 쓸 수 있는 순수 함수). 위험 리뷰면 null
  // options: attempt([다시 만들기] 횟수), greeting(7단계), tone({ short, polite, noApology })
  function compose(review, kind, options) {
    options = options || {};
    if (kind === '위험') return null;
    return applyTone(composeLines(review, kind, options.attempt || 0, options.greeting), options.tone);
  }

  // [사과 빼고]는 사과 문장이 있는 초안에서만 보인다
  function hasApology(review, kind, options) {
    if (kind === '위험') return false;
    options = options || {};
    return composeLines(review, kind, options.attempt || 0, options.greeting)
      .some(function (l) { return l.role === 'apology'; });
  }

  // 생성이 늦거나 실패했을 때 먼저 보여 줄 기본 틀 (P-05)
  function fallback(review) {
    return [nameOf(review) + ', 리뷰 남겨 주셔서 감사합니다.', BLANK].join('\n');
  }

  // 확인용: 지연·실패를 일부러 만든다 (사용자에게 보이는 기능 아님)
  var test = { delayMs: null, fail: false };

  // 초안을 만든다. 성공하면 글, 10초가 넘거나 실패하면 거절(reject)
  function generate(review, kind, options) {
    return new Promise(function (resolve, reject) {
      var delay = test.delayMs !== null ? test.delayMs
        : DELAY_MIN_MS + Math.floor(Math.random() * (DELAY_MAX_MS - DELAY_MIN_MS));
      var timer = setTimeout(function () { reject(new Error('timeout')); }, TIMEOUT_MS);
      setTimeout(function () {
        clearTimeout(timer);
        if (test.fail) { reject(new Error('fail')); return; }
        try { resolve(compose(review, kind, options)); } catch (e) { reject(e); }
      }, delay);
    });
  }

  var api = {
    BLANK: BLANK,
    TIMEOUT_MS: TIMEOUT_MS,
    compose: compose,
    hasApology: hasApology,
    fallback: fallback,
    generate: generate,
    test: test
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RRADrafts = api;
})(this);
