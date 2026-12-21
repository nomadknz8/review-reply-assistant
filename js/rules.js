/*
 * 사장님 답글 비서 — 규칙 (AI 대신 규칙으로 처리하는 부분)
 * 1단계: 붙여 넣은 글을 리뷰 단위로 나눈다.
 * 2단계: 리뷰를 분류한다 (classify). 어떤 리뷰인지(칭찬·불만·문의·위험)와 배지(급함·확인 필요)를 정한다.
 *
 * 붙여넣기 형식
 * - 실제 배달 앱 복사 예 (2026-12-06 받음):
 *     * 5.0• 지난달 • 한집배달
 *     또 시켜 먹었네요... (본문)
 *   → 첫 줄 "* 5.0"이 별점, "지난달"이 날짜, "한집배달"은 배달 방식(버림). 닉네임은 복사되지 않음.
 *   → 본문 앞의 "수정됨"은 앱 표시라서 버림. 본문 중간 줄바꿈은 그대로 둠.
 * - 리뷰와 리뷰 사이는 빈 줄. 빈 줄이 없어도 "* 5.0" 같은 별점 머리줄에서 새 리뷰로 나눈다.
 * - 리뷰 앞쪽 짧은 줄에 닉네임 · 별점 · 날짜가 올 수 있다 (순서 무관, 한 줄에 섞여도 됨)
 * - 별점: * 5.0 / ★ 4.5 / ★★☆☆☆ / ⭐⭐ / 2점 / 별점 2 / 별점: 4.5 / 1.0(숫자만 있는 줄) / "1.0 본문…"(리뷰 맨 앞)
 * - 날짜: 2026.12.05 / 2026-12-05 / 12/05 / 12.05 / 오늘 / 어제 / 3일 전 / 6개월 전 / 지난달
 */
(function (root) {
  'use strict';

  var NICKNAME_MAX = 15;   // 닉네임으로 볼 줄의 최대 글자 수
  var META_LINE_MAX = 30;  // 별점·날짜가 든 줄로 볼 최대 글자 수 (리뷰 본문 속 "2점"과 헷갈리지 않게)

  var DATE_PATTERNS = [
    /\d{4}\s*[.\-/년]\s*\d{1,2}\s*[.\-/월]\s*\d{1,2}\s*[.일]?/,
    /(?:^|\s)\d{1,2}[./]\d{1,2}(?=\s|$)/,
    /(?:오늘|어제|그저께|그제)/,
    /\d+\s*(?:분|시간|일|주|개월|달|년)\s*전/,
    /(?:지난|저번|이번)\s*(?:주|달|해)|재작년|작년|올해/
  ];

  // 별점 머리줄: "* 5.0", "★ 4.5" (기호 하나 + 숫자) 또는 "5.0 •" (소수 + 구분점)
  var HEADER_SYMBOL = /^[*★⭐]\s*([0-5](?:\.\d)?)(?![\d./\-])/;
  var HEADER_DECIMAL = /^([0-5]\.\d)(?=\s*[•·ㆍ])/;
  // 숫자만 있는 별점 줄: "1.0", "4.5", "2점" (소수점 없는 "2"는 수량일 수 있어 읽지 않음)
  var BARE_RATING = /^([0-5]\.\d|[0-5](?:\.\d)?\s*점)$/;
  // 리뷰 맨 앞에 붙은 별점: "1.0 황당하게도…", "1점 맛없어요" (뒤에 띄어쓰기가 있어야 함. "2.5인분"은 아님)
  var LEAD_RATING = /^([0-5]\.\d|[0-5](?:\.\d)?\s*점)\s+(?=\S)/;
  // 배달 앱이 붙이는 배달 방식 표시 (한집배달, 알뜰배달, 포장 등)는 닉네임이 아니다
  var DELIVERY_TAG = /(?:^|\s)\S*(?:배달|포장|픽업)(?=\s|$)/g;

  function isHeaderLine(line) {
    return HEADER_SYMBOL.test(line) || HEADER_DECIMAL.test(line);
  }

  function clampStars(n) {
    if (isNaN(n) || n < 0 || n > 5) return null;
    return Math.round(n * 10) / 10;
  }

  // 한 줄에서 별점을 찾아 { stars, rest }로 돌려준다. 없으면 null
  function takeStars(line) {
    var b = line.match(BARE_RATING);
    if (b) return { stars: clampStars(parseFloat(b[1])), rest: ' ' };
    var h = line.match(HEADER_SYMBOL) || line.match(HEADER_DECIMAL);
    if (h) return { stars: clampStars(parseFloat(h[1])), rest: line.replace(h[0], ' ') };
    var m = line.match(/[★☆⭐]+/);
    if (m) {
      var filled = (m[0].match(/[★⭐]/g) || []).length;
      var stars = clampStars(filled);
      // "★★★★☆ 4" 처럼 별점 숫자가 바로 붙은 경우 숫자도 함께 지운다.
      // 단, "★★ 12/04"의 날짜 숫자는 지우지 않는다 (숫자 뒤에 숫자·구분 기호가 오면 날짜)
      var rest = line.replace(/[★☆⭐]+(?:\s*\d(?:\.\d)?(?![\d./\-])\s*점?)?/, ' ');
      return { stars: stars, rest: rest };
    }
    m = line.match(/별점\s*[:：]?\s*(\d(?:\.\d)?)\s*점?/);
    if (m) return { stars: clampStars(parseFloat(m[1])), rest: line.replace(m[0], ' ') };
    m = line.match(/(?:^|\s)(\d(?:\.\d)?)\s*점(?=\s|$|[,·|/])/);
    if (m) return { stars: clampStars(parseFloat(m[1])), rest: line.replace(m[0], ' ') };
    return null;
  }

  function takeDate(line) {
    for (var i = 0; i < DATE_PATTERNS.length; i++) {
      var m = line.match(DATE_PATTERNS[i]);
      if (m) return { date: m[0].trim(), rest: line.replace(m[0], ' ') };
    }
    return null;
  }

  function cleanRest(s) {
    return s.replace(/[·•‧ㆍ|,/*]+/g, ' ').replace(/(^|\s)[.:;~\-]+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function looksLikeNickname(line) {
    if (line.length > NICKNAME_MAX) return false;
    if (/[.!?~…。]$/.test(line)) return false;     // 문장처럼 끝나면 본문
    if ((line.match(/\s/g) || []).length > 1) return false; // 띄어쓰기 2번 이상이면 본문
    return true;
  }

  // 덩어리 하나(여러 줄)를 리뷰 하나로 바꾼다. 본문이 없으면 null
  function parseBlock(lines) {
    var review = { nickname: null, stars: null, date: null, text: '' };
    var i = 0;
    lines = lines.slice();

    // 본문이 시작되는 줄 맨 앞에 별점이 붙어 있으면 별점으로 읽고 본문에서 뗀다
    function takeLeadRating() {
      if (review.stars !== null || i >= lines.length) return;
      var m = lines[i].match(LEAD_RATING);
      if (!m) return;
      review.stars = clampStars(parseFloat(m[1]));
      lines[i] = lines[i].slice(m[0].length);
    }

    // 앞쪽의 정보 줄(닉네임·별점·날짜)을 읽는다.
    // 마지막 줄은 별점·날짜만 있는 줄일 때만 정보로 읽는다 ("맛있어요" 한 줄짜리 리뷰를 닉네임으로 오해하지 않게)
    while (i < lines.length) {
      var line = lines[i];
      var isLast = i === lines.length - 1;
      if (line === '수정됨') { i++; continue; } // 앱의 '수정됨' 표시만 있는 줄
      var rest = line;
      var stars = null;
      var date = null;

      if (line.length <= META_LINE_MAX) {
        if (review.stars === null) {
          var s = takeStars(rest);
          if (s) { stars = s.stars; rest = s.rest; }
        }
        if (review.date === null) {
          var d = takeDate(rest);
          if (d) { date = d.date; rest = d.rest; }
        }
      }
      var found = stars !== null || date !== null;
      if (found) rest = rest.replace(DELIVERY_TAG, ' ');
      rest = cleanRest(rest);

      if (found) {
        // 남은 글자가 문장이면(또는 마지막 줄에 글자가 남으면) 이 줄부터 본문이다.
        // 이때 찾은 별점·날짜는 본문 속 표현("2점 드립니다")일 수 있으므로 버린다.
        var restIsNickname = rest && !isLast && review.nickname === null && looksLikeNickname(rest);
        if (rest && !restIsNickname) { takeLeadRating(); break; }
        if (stars !== null) review.stars = stars;
        if (date !== null) review.date = date;
        if (restIsNickname) review.nickname = rest;
        i++;
        continue;
      }
      if (!isLast && review.nickname === null && looksLikeNickname(line)) {
        review.nickname = line;
        i++;
        continue;
      }
      takeLeadRating();
      break;
    }

    review.text = lines.slice(i).join('\n').replace(/^수정됨\s*/, '').trim();
    if (!review.text) return null;
    if (!review.nickname) review.nickname = '손님';
    return review;
  }

  // 빈 줄 없이 이어 붙은 리뷰를 별점 머리줄에서 나눈다.
  // 단, 덩어리 첫 줄이 닉네임이고 둘째 줄이 머리줄이면 같은 리뷰로 둔다 ("닉네임 / * 5.0 / 본문")
  function splitAtHeaders(lines) {
    var parts = [];
    var current = [];
    lines.forEach(function (line, i) {
      var keepWithNickname = i === 1 && looksLikeNickname(lines[0]) && !isHeaderLine(lines[0]);
      if (i > 0 && isHeaderLine(line) && !keepWithNickname) {
        parts.push(current);
        current = [];
      }
      current.push(line);
    });
    parts.push(current);
    return parts;
  }

  // 붙여 넣은 글 전체 → { reviews: [...], skipped: 본문이 없어 건너뛴 덩어리 수 }
  function parseReviews(input) {
    var blocks = String(input || '')
      .replace(/\r\n?/g, '\n')
      .split(/\n[ \t　]*\n/);
    var reviews = [];
    var skipped = 0;

    blocks.forEach(function (block) {
      var lines = block.split('\n')
        .map(function (l) { return l.replace(/[ \t　]+/g, ' ').trim(); })
        .filter(Boolean);
      if (!lines.length) return;
      splitAtHeaders(lines).forEach(function (part) {
        var review = parseBlock(part);
        if (review) reviews.push(review);
        else skipped++;
      });
    });

    return { reviews: reviews, skipped: skipped };
  }

  // ---------- 캡처 화면에서 읽은 글 정리 ----------
  // 글자 인식(js/ocr.js)이 돌려준 줄 목록을 붙여넣기 칸에 넣을 글로 바꾼다.
  // lines: [{ text, confidence(0~100), x0, x1 }] (화면 위에서 아래 순서)
  // 돌려주는 값: { text, reviews: 찾은 리뷰 수, lowConfidence: 흐릿하게 읽힌 줄 수 }
  //
  // 실제 배달 앱 캡처(2026-12-06 받음) 기준 화면 구성:
  //   [프로필 사진] 닉네임 >                       ← 사진에서 엉뚱한 글자가 앞에 붙기도 함
  //   평균 4.4 · 리뷰 44                          ← 손님 정보 (버림)
  //   ★2.0 · 지난달 · 알뜰배달                    ← 별점 줄 (별 아이콘은 못 읽고, 구분점이 '.'으로 읽히거나 빠지기도 함)
  //   본문 …
  //   레드콤보 >                                   ← 메뉴 태그 (버림)
  //   [가게 아이콘] 사장님 지난달 / 답글 …        ← 이미 달린 사장님 답글 (버림)
  var LOW_CONFIDENCE = 60;
  var OCR_NUMBER = /([0-5]\.\d)/;
  var OCR_DELIVERY = /[\uAC00-\uD7A3A-Za-z0-9]*(?:배달|포장|픽업)/;
  var OCR_NOISE = [
    /^\d{1,2}:\d{2}(?!\d)/,                         // 휴대폰 상태 표시줄 시각 "9:41"
    /^리뷰\s*[\d,]+\s*개/,                           // "리뷰 23개" 같은 화면 제목
    /평균\s*[\d.]+/,                                 // 손님 정보 "평균 4.4 · 리뷰 44"
    /^[^\s/]+\/\d+/                                  // 메뉴 태그 "반반치킨/1(...)"
  ];
  var MENU_CHIP = /^.{1,20}?\s*[>〉›]$/;            // 메뉴 태그 "레드콤보 >"
  var CHEVRON_END = /[\s.·…]*[>〉›»]+[\s.·…]*$/;    // 닉네임 끝의 ">" 와 "…" 메뉴

  function isHangul(ch) { return /[\uAC00-\uD7A3]/.test(ch || ''); }

  // 별점 줄: 0.0~5.0 숫자 뒤에 날짜나 배달 방식이 오는 줄 (손님 정보 "평균 4.4 · 리뷰 44"는 제외)
  function parseOcrHeader(text) {
    if (/평균|리뷰\s*\d/.test(text)) return null;
    var m = text.match(OCR_NUMBER);
    if (!m) return null;
    var rest = text.slice(text.indexOf(m[0]) + m[0].length);
    var date = null;
    for (var i = 0; i < DATE_PATTERNS.length; i++) {
      var d = rest.match(DATE_PATTERNS[i]);
      if (d) { date = d[0].trim(); break; }
    }
    var delivery = rest.match(OCR_DELIVERY);
    if (!date && !delivery && !/^\s*[·•ㆍ]/.test(rest)) return null;
    return '* ' + m[1] + (date ? ' · ' + date : '') + (delivery ? ' · ' + delivery[0] : '');
  }

  // 사장님 답글 머리줄: 짧은 줄에 '사장님'이 있음 ("사장님 지난달", "1소; 사장님", "사장님 답글")
  function isOwnerReplyStart(text) {
    if (/^사장님\s*(?:답글|댓글)/.test(text)) return true;
    return text.length <= 15 && /(?:^|[^\uAC00-\uD7A3])사장님(?:$|\s)/.test(text);
  }

  // 닉네임 줄 정리: 프로필 사진에서 나온 글자(큰 빈칸 앞)와 끝의 ">"·"…"를 뗀다
  function cleanNickname(raw) {
    var parts = String(raw).trim().split(/\s{2,}/);
    return parts[parts.length - 1].replace(CHEVRON_END, '').trim();
  }

  // 화면 폭 때문에 줄이 바뀐 곳은 이어 붙이고, 실제 줄바꿈은 남긴다
  function joinBodyLines(lines) {
    if (!lines.length) return '';
    var right = Math.max.apply(null, lines.map(function (l) { return l.x1 || 0; }));
    var out = lines[0].text;
    for (var i = 1; i < lines.length; i++) {
      var prev = lines[i - 1];
      var wrapped = right > 0 && (prev.x1 || 0) >= right * 0.85;
      if (!wrapped) out += '\n';
      else if (isHangul(prev.text.slice(-1)) && isHangul(lines[i].text.charAt(0))) out += ''; // 단어 중간에서 잘림
      else out += ' ';
      out += lines[i].text;
    }
    return out;
  }

  function ocrLinesToText(rawLines) {
    var lines = (rawLines || []).map(function (l) {
      var raw = String(l.text || '').replace(/ㆍ/g, '·');
      return {
        raw: raw,
        text: raw.replace(/\s+/g, ' ').trim(),
        confidence: typeof l.confidence === 'number' ? l.confidence : 100,
        x0: l.x0 || 0,
        x1: l.x1 || 0
      };
    }).filter(function (l) {
      if (!l.text) return false;
      if (l.text.length < 2 && !isHangul(l.text)) return false; // 한 글자 줄은 한글일 때만 (줄바꿈으로 남은 "판")
      return !OCR_NOISE.some(function (re) { return re.test(l.text); });
    });

    var headers = [];
    var headerText = {};
    lines.forEach(function (l, i) {
      var h = parseOcrHeader(l.text);
      if (h) { headers.push(i); headerText[i] = h; }
    });

    // 별점 줄을 못 찾으면 읽은 글을 그대로 넘긴다 (사장님이 칸에서 정리)
    if (!headers.length) {
      return {
        text: joinBodyLines(lines),
        reviews: 0,
        lowConfidence: lines.filter(function (l) { return l.confidence < LOW_CONFIDENCE; }).length
      };
    }

    // 리뷰 시작: 별점 줄 바로 앞 줄이 닉네임처럼 보이면 그 줄부터
    var starts = headers.map(function (h) {
      var prev = lines[h - 1];
      var prevIsHeader = headers.indexOf(h - 1) !== -1;
      return prev && !prevIsHeader && prev.text.length <= 30 && !/[.!?~]$/.test(prev.text) ? h - 1 : h;
    });

    var blocks = [];
    var low = 0;
    starts.forEach(function (start, k) {
      var h = headers[k];
      var end = k + 1 < starts.length ? starts[k + 1] : lines.length;
      var out = [];
      var counted = [lines[h]];
      if (start < h) {
        var nick = cleanNickname(lines[start].raw);
        if (nick) { out.push(nick); counted.push(lines[start]); }
      }
      out.push(headerText[h]);

      var body = [];
      for (var i = h + 1; i < end; i++) {
        var t = lines[i].text;
        if (body.length && isOwnerReplyStart(t)) break; // 사장님 답글부터는 리뷰가 아님
        if (MENU_CHIP.test(t)) continue;                // 메뉴 태그
        body.push(lines[i]);
      }
      counted.concat(body).forEach(function (l) { if (l.confidence < LOW_CONFIDENCE) low++; });
      var text = joinBodyLines(body);
      if (text) out.push(text);
      blocks.push(out.join('\n'));
    });

    return { text: blocks.join('\n\n'), reviews: blocks.length, lowConfidence: low };
  }


  // ---------- 2단계: 분류 (규칙 먼저, AI 보조는 단어 점수로 흉내) ----------
  // 숫자 기준은 PRD의 (예시) 값이다. 실제 사장님 반응을 보고 바꾼다.
  var URGENT_MAX_STARS = 2; // (예시) 이 점수 이하는 항상 '급함'
  var HIGH_MIN_STARS = 4;   // (예시) 이 점수 이상인데 불만 표현이 있으면 '확인 필요'

  // 협박·욕설·신고 (PRD P-06). 6단계에서 이 리뷰에는 초안을 만들지 않는다
  var RISK_WORDS = /신고|고소|고발|소송|민원|식약처|구청|위생과|가만\s*안|죽여|죽을\s*줄|씨발|시발|ㅅㅂ|ㅆㅂ|개새|병신|ㅂㅅ|미친놈|꺼져|좆/;
  var RISK_REASON = '이 리뷰는 직접 확인이 필요해요';

  // 사장님 판단이 꼭 필요한 내용 (DESIGN.md 3번: 환불·위생·알레르기)
  var SENSITIVE_TOPICS = [
    { re: /이물질|머리카락|머리\s*카락|벌레|비닐|철사|플라스틱|쇳조각|털이\s*나|털\s*나왔/, reason: '음식 이물질 언급 — 사실 확인 후 답해 주세요' },
    { re: /위생|더럽|더러|곰팡|상했|상한|쉰내|쉰\s*맛|썩/, reason: '위생 언급 — 사실 확인 후 답해 주세요' },
    { re: /알레르기|알러지|두드러기|가려웠|가렵|배탈|설사|토했|구토|식중독|응급실|병원/, reason: '몸 상태(알레르기·배탈) 언급 — 사실 확인 후 답해 주세요' },
    { re: /환불|보상|돈\s*돌려|취소해\s*주/, reason: '환불·보상 요청 — 약속하기 전에 직접 판단해 주세요' }
  ];

  // 불만 표현 (부정어). 별점이 높아도 이 말이 있으면 다시 본다
  var NEGATIVE_WORDS = /눅눅|식었|식어서|식어\s*있|차가웠|차갑|불어서|불었|퍼졌|짰|짜요|짜게|짜네|싱거|적어|적었|적네|적음|별로|실망|아쉽|아쉬웠|늦|안\s*왔|안\s*와서|안왔|빠졌|누락|다른\s*메뉴|잘못\s*왔|최악|맛없|맛이\s*없|불친절|퍽퍽|질기|질겼|탔어|탄\s*맛|새서|새고|샜|젖었|비싸|덜\s*익|덜\s*데워|안\s*받|ㅠ|ㅜ|ㅡㅡ|다시는|안\s*시켜|그닥|비려|비린|딱딱|느끼|돈\s*아까|성의\s*없|불만|전화도\s*안/;
  var POSITIVE_WORDS = /맛있|맛나|최고|친절|좋아|좋았|좋네|좋고|좋습|감사|번창|추천|단골|또\s*시|재주문|만족|훌륭|대박|짱|잘\s*먹|넉넉|많아요|많고|빠르|빨리\s*왔|따뜻|바삭|찰떡|미쳤|무난|딱\s*좋/;
  var QUESTION_WORDS = /\?|？|되나요|있나요|하나요|인가요|언제|가능한가|궁금/;

  function countMatches(re, text) {
    var g = new RegExp(re.source, 'g');
    return (text.match(g) || []).length;
  }

  // 리뷰 하나를 분류한다.
  // 돌려주는 값: { kind: 칭찬|불만|문의|위험, badge: 'urgent'|'check'|null, reason: 이유 한 줄|null, confused: AI가 헷갈렸는지 }
  // 사장님이 [급함으로 옮기기]를 누른 리뷰(ownerUrgent)와 직접 고른 종류(ownerKind)는 규칙보다 사장님 결정을 따른다.
  function classify(review) {
    var text = review.text || '';
    var stars = (review.stars === null || review.stars === undefined) ? null : review.stars;

    var risk = RISK_WORDS.test(text);
    var topic = null;
    for (var i = 0; i < SENSITIVE_TOPICS.length; i++) {
      if (SENSITIVE_TOPICS[i].re.test(text)) { topic = SENSITIVE_TOPICS[i].reason; break; }
    }
    var topicReason = risk ? RISK_REASON : topic;

    var neg = countMatches(NEGATIVE_WORDS, text);
    var pos = countMatches(POSITIVE_WORDS, text);
    var question = QUESTION_WORDS.test(text);

    // 내용 분류 (가짜 AI 보조: 칭찬 단어와 불만 단어 점수 비교)
    var kind;
    var confused = false; // 별점과 글 내용이 어긋나 AI가 헷갈린 경우
    if (risk) kind = '위험';
    else if (topic || neg > pos) kind = '불만';
    else if (pos > neg) kind = '칭찬';
    else if (question) kind = '문의';
    else if (stars !== null && stars <= URGENT_MAX_STARS) kind = '불만';
    else if (stars !== null && stars >= HIGH_MIN_STARS) kind = '칭찬';
    else if (neg > 0) kind = '불만';   // 칭찬과 불만이 섞인 3점대 리뷰는 불만 쪽으로 본다
    else kind = '칭찬';

    // 사장님이 고른 종류(3단계, 예외 ①)는 규칙보다 우선
    var KINDS = ['칭찬', '불만', '문의', '위험'];
    if (KINDS.indexOf(review.ownerKind) !== -1) {
      kind = review.ownerKind;
      if (kind === '위험' && !risk) { risk = true; topicReason = RISK_REASON; }
    }

    var badge = null;
    var reason = null;
    if (review.ownerUrgent) {
      badge = 'urgent'; reason = topicReason;
    } else if (stars !== null && stars <= URGENT_MAX_STARS) {
      badge = 'urgent'; reason = topicReason;                      // ① 낮은 별점은 급함 고정
    } else if (stars === null) {
      badge = 'check'; reason = topicReason || '별점이 없어서 급한지 알 수 없어요'; // ②
    } else if (topicReason) {
      badge = 'check'; reason = topicReason;                       // ③ ④ 위생·환불·위험
    } else if (stars >= HIGH_MIN_STARS && neg > 0) {
      badge = 'check'; reason = '별점은 높지만 불만 표현이 있어요'; confused = true; // ⑤
    } else if (stars < HIGH_MIN_STARS && neg > 0) {
      badge = 'urgent';                                            // ⑥ 3점대 불만
    }
    return { kind: kind, badge: badge, reason: reason, confused: confused };
  }

  var BADGE_RANK = { urgent: 0, check: 1 };

  // 급한 순으로 정렬한 새 배열을 돌려준다: 급함 → 확인 필요 → 나머지.
  // 같은 칸 안에서는 별점이 낮은 리뷰 먼저, 별점이 같으면 최근에 가져온 리뷰 먼저.
  function sortByUrgency(list) {
    return list.map(function (review, index) {
      var c = classify(review);
      return { review: review, c: c, index: index };
    }).sort(function (a, b) {
      var ra = a.c.badge ? BADGE_RANK[a.c.badge] : 2;
      var rb = b.c.badge ? BADGE_RANK[b.c.badge] : 2;
      if (ra !== rb) return ra - rb;
      var sa = a.review.stars === null || a.review.stars === undefined ? 2.5 : a.review.stars;
      var sb = b.review.stars === null || b.review.stars === undefined ? 2.5 : b.review.stars;
      if (sa !== sb) return sa - sb;
      var pa = a.review.pastedAt || '', pb = b.review.pastedAt || '';
      if (pa !== pb) return pa < pb ? 1 : -1;
      return a.index - b.index;
    }).map(function (x) { return { review: x.review, classification: x.c }; });
  }


  // ---------- 6단계: 초안 안전장치 (PRD P-01, US-05) ----------
  // 초안(또는 사장님이 고친 답글)에서 손님이 오해할 수 있는 문장을 찾는다. 글은 바꾸지 않고 표시만 한다.
  var PROMISE_WORDS = /다음\s*(?:주문|번|엔|에는|에|부터)?[^.!?]{0,20}(?:챙겨\s*드|드릴게|드리겠|해\s*드릴|넣어\s*드)|서비스로?\s*(?:챙겨|드릴|드리|넣어)|할인|환불|보상|쿠폰|무료|공짜|덤으로|약속(?:드|할|하겠)/;
  var FOOD_WORDS = ['김밥', '떡볶이', '순대', '라면', '쫄면', '볶음밥', '튀김', '치킨', '피자', '햄버거', '족발', '보쌈',
    '짜장면', '짬뽕', '탕수육', '돈가스', '초밥', '국밥', '찌개', '파스타', '샐러드', '만두', '어묵', '오뎅', '라볶이',
    '치킨무', '단무지', '콜라', '사이다', '음료'];
  var DATE_WORDS = /내일|모레|글피|다음\s*주|이번\s*주|다음\s*달|주말|[월화수목금토일]요일|\d+\s*(?:월|일|시)(?![가-힣])/g;
  var PERSONAL_WORDS = /0\d{1,2}[-\s.]?\d{3,4}[-\s.]?\d{4}|[가-힣]+(?:로|길)\s*\d+(?:-\d+)?|[가-힣]+동\s*\d+(?:-\d+)?(?:번지)?/g;
  var SAFE_SENTENCE = '말씀해 주신 부분은 꼼꼼히 확인하겠습니다.';

  function topicJosa(text) {
    var code = text.charCodeAt(text.length - 1);
    var batchim = code >= 0xAC00 && code <= 0xD7A3 && (code - 0xAC00) % 28 !== 0;
    return batchim ? '은' : '는';
  }

  // 초안 글을 문장으로 나눈다 (줄 단위, 위치 포함). 화면의 문장 나누기와 같다
  function splitSentences(text) {
    var out = [];
    var offset = 0;
    text.split('\n').forEach(function (line, li) {
      if (li > 0) offset += 1;
      (line.match(/[^.!?]+[.!?]*\s*|[.!?]+\s*/g) || []).forEach(function (raw) {
        var trimmed = raw.replace(/\s+$/, '');
        out.push({ text: trimmed, start: offset, end: offset + trimmed.length, line: li });
        offset += raw.length;
      });
    });
    return out;
  }

  // 돌려주는 값: [{ type, start, end, sentence, word, reason, replacement, key }]
  // keep: 사장님이 [그대로 두기]를 고른 열쇠 목록 (다시 표시하지 않는다)
  // menu: 가게 정보에 적은 우리 가게 메뉴 (7단계). 흔한 음식 이름 목록에 더해 본다
  function checkDraft(text, review, keep, menu) {
    keep = keep || [];
    var foods = FOOD_WORDS.concat((menu || []).filter(function (m) { return m && FOOD_WORDS.indexOf(m) === -1; }))
      .sort(function (a, b) { return b.length - a.length; }); // 긴 이름 먼저 (예: 반반치킨 > 치킨)
    var reviewText = (review && review.text) || '';
    var issues = [];
    splitSentences(text || '').forEach(function (s) {
      if (!s.text) return;
      var quote = s.text.replace(/[.!?]+$/, '');
      var add = function (type, word, reason, replacement) {
        var key = type + '|' + s.text;
        if (keep.indexOf(key) !== -1) return;
        issues.push({ type: type, start: s.start, end: s.end, sentence: s.text, word: word,
          reason: reason, replacement: replacement, key: key });
      };
      if (PROMISE_WORDS.test(s.text)) {
        add('promise', null, "'" + quote + "'" + topicJosa(quote.replace(/['"]$/, '')) + ' 손님이 약속으로 읽을 수 있어요.', SAFE_SENTENCE);
        return; // 같은 문장에 여러 표시를 겹치지 않는다
      }
      var personal = s.text.match(PERSONAL_WORDS);
      if (personal) {
        var cleaned = s.text;
        personal.forEach(function (w) { cleaned = cleaned.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&') + '\\s*(?:으로|로|에서|에|은|는|이|가)?\\s*'), ''); });
        add('personal', personal[0], '전화번호·주소 같은 개인정보는 답글에 넣지 않아요.', cleaned.replace(/\s{2,}/g, ' ').trim() || SAFE_SENTENCE);
        return;
      }
      for (var i = 0; i < foods.length; i++) {
        var food = foods[i];
        if (s.text.indexOf(food) !== -1 && reviewText.indexOf(food) === -1 &&
            (review && review.nickname || '').indexOf(food) === -1) {
          add('menu', food, "'" + food + "'" + topicJosa(food) + ' 리뷰에 없는 메뉴예요. 맞는지 확인해 주세요.', s.text.split(food).join('음식'));
          return;
        }
      }
      var nick = (review && review.nickname) || '';
      var scan = nick ? s.text.split(nick).join(' ') : s.text; // 닉네임 속 낱말(예: 주말알바생)은 날짜가 아니다
      var dates = (scan.match(DATE_WORDS) || []).filter(function (d) { return reviewText.indexOf(d) === -1; });
      if (dates.length) {
        var noDate = s.text;
        dates.forEach(function (d) { noDate = noDate.replace(new RegExp(d.replace(/\s+/g, '\\s*') + '\\s*(?:부터|까지|에는|에|엔)?\\s*'), ''); });
        add('date', dates[0], "'" + dates[0] + "'" + topicJosa(dates[0]) + ' 리뷰에 없는 날짜예요. 맞는지 확인해 주세요.', noDate.trim() || SAFE_SENTENCE);
      }
    });
    return issues;
  }

  // 같은 리뷰인지 판단하는 열쇠: 닉네임 + 띄어쓰기를 정리한 본문
  function reviewKey(review) {
    return review.nickname + '|' + review.text.replace(/\s+/g, ' ').trim();
  }

  var api = {
    parseReviews: parseReviews, reviewKey: reviewKey, ocrLinesToText: ocrLinesToText,
    classify: classify, sortByUrgency: sortByUrgency,
    checkDraft: checkDraft, splitSentences: splitSentences
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RRARules = api;
})(this);
