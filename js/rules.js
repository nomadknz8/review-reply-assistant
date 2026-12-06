/*
 * 사장님 답글 비서 — 규칙 (AI 대신 규칙으로 처리하는 부분)
 * 1단계: 붙여 넣은 글을 리뷰 단위로 나눈다.
 * 2단계에서 분류 규칙(급함 · 확인 필요 · 위험)을 이 파일에 더한다.
 *
 * 붙여넣기 형식
 * - 실제 배달 앱 복사 예 (2026-12-06 받음):
 *     * 5.0• 지난달 • 한집배달
 *     또 시켜 먹었네요... (본문)
 *   → 첫 줄 "* 5.0"이 별점, "지난달"이 날짜, "한집배달"은 배달 방식(버림). 닉네임은 복사되지 않음.
 *   → 본문 앞의 "수정됨"은 앱 표시라서 버림. 본문 중간 줄바꿈은 그대로 둠.
 * - 리뷰와 리뷰 사이는 빈 줄. 빈 줄이 없어도 "* 5.0" 같은 별점 머리줄에서 새 리뷰로 나눈다.
 * - 리뷰 앞쪽 짧은 줄에 닉네임 · 별점 · 날짜가 올 수 있다 (순서 무관, 한 줄에 섞여도 됨)
 * - 별점: * 5.0 / ★ 4.5 / ★★☆☆☆ / ⭐⭐ / 2점 / 별점 2 / 별점: 4.5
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
        if (rest && !restIsNickname) break;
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

  // 같은 리뷰인지 판단하는 열쇠: 닉네임 + 띄어쓰기를 정리한 본문
  function reviewKey(review) {
    return review.nickname + '|' + review.text.replace(/\s+/g, ' ').trim();
  }

  var api = { parseReviews: parseReviews, reviewKey: reviewKey, ocrLinesToText: ocrLinesToText };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RRARules = api;
})(this);
