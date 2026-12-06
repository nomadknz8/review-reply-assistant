/*
 * 사장님 답글 비서 — 규칙 (AI 대신 규칙으로 처리하는 부분)
 * 1단계: 붙여 넣은 글을 리뷰 단위로 나눈다.
 * 2단계에서 분류 규칙(급함 · 확인 필요 · 위험)을 이 파일에 더한다.
 *
 * 붙여넣기 형식 가정 (실제 배달 앱 원문을 받으면 다듬는다)
 * - 리뷰와 리뷰 사이는 빈 줄
 * - 리뷰 앞쪽 짧은 줄에 닉네임 · 별점 · 날짜가 올 수 있다 (순서 무관, 한 줄에 섞여도 됨)
 * - 별점: ★★☆☆☆ / ⭐⭐ / 2점 / 별점 2 / 별점: 4.5
 * - 날짜: 2026.12.05 / 2026-12-05 / 12/05 / 12.05 / 오늘 / 어제 / 3일 전
 */
(function (root) {
  'use strict';

  var NICKNAME_MAX = 15;   // 닉네임으로 볼 줄의 최대 글자 수
  var META_LINE_MAX = 30;  // 별점·날짜가 든 줄로 볼 최대 글자 수 (리뷰 본문 속 "2점"과 헷갈리지 않게)

  var DATE_PATTERNS = [
    /\d{4}\s*[.\-/년]\s*\d{1,2}\s*[.\-/월]\s*\d{1,2}\s*[.일]?/,
    /(?:^|\s)\d{1,2}[./]\d{1,2}(?=\s|$)/,
    /(?:오늘|어제|그저께|그제)/,
    /\d+\s*(?:분|시간|일|주|개월|달|년)\s*전/
  ];

  function clampStars(n) {
    if (isNaN(n) || n < 0 || n > 5) return null;
    return Math.round(n * 10) / 10;
  }

  // 한 줄에서 별점을 찾아 { stars, rest }로 돌려준다. 없으면 null
  function takeStars(line) {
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
    return s.replace(/[·|,/]+/g, ' ').replace(/\s+/g, ' ').trim();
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
      rest = cleanRest(rest);
      var found = stars !== null || date !== null;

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

    review.text = lines.slice(i).join('\n').trim();
    if (!review.text) return null;
    if (!review.nickname) review.nickname = '손님';
    return review;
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
      var review = parseBlock(lines);
      if (review) reviews.push(review);
      else skipped++;
    });

    return { reviews: reviews, skipped: skipped };
  }

  // 같은 리뷰인지 판단하는 열쇠: 닉네임 + 띄어쓰기를 정리한 본문
  function reviewKey(review) {
    return review.nickname + '|' + review.text.replace(/\s+/g, ' ').trim();
  }

  var api = { parseReviews: parseReviews, reviewKey: reviewKey };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RRARules = api;
})(this);
