/*
 * 사장님 답글 비서 — 브라우저 저장소 (localStorage)
 * 서버 없이 이 휴대폰 브라우저 안에만 저장한다 (project.md 3장).
 * 저장이 막힌 브라우저(사생활 보호 모드 등)에서도 화면은 계속 동작하도록 메모리에 함께 들고 있는다.
 */
(function (root) {
  'use strict';

  var KEYS = {
    started: 'rra.started',  // 첫 실행 안내를 봤는지
    reviews: 'rra.reviews',  // 가져온 리뷰 목록
    shop: 'rra.shop',        // 가게 정보 (7단계): 이름·인사말·맺음말·말투 예시·메뉴
    events: 'rra.events'     // 사용 기록 (9단계): [{ type, at, ...값 }]
  };
  var EVENTS_LIMIT = 500;    // (예시) 남겨 둘 사용 기록 수

  // 사용 기록 종류 (PRD 3장). 나중에 GA 이벤트·Firestore 문서로 그대로 옮길 수 있는 모양이다.
  // 리뷰 글·닉네임·답글 내용은 넣지 않는다 (reviewId는 이 휴대폰 안에서만 쓰는 번호)
  //  - import      { count, duplicates }   리뷰를 가져옴 (count: 새로 가져온 수)
  //  - copy        { reviewId, edit, kind } 답글을 복사함. edit: as-is · partial · rewritten
  //  - move_urgent { reviewId }            [급함으로 옮기기]

  var memory = {};

  function read(key) {
    try {
      var raw = localStorage.getItem(key);
      if (raw !== null) return JSON.parse(raw);
    } catch (e) { /* 저장소를 못 쓰면 메모리 값 사용 */ }
    return Object.prototype.hasOwnProperty.call(memory, key) ? memory[key] : null;
  }

  function write(key, value) {
    memory[key] = value;
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
  }

  root.RRAStore = {
    hasStarted: function () { var v = read(KEYS.started); return v === true || v === 1; }, // 1: 0단계에서 저장한 값
    markStarted: function () { write(KEYS.started, true); },
    getReviews: function () {
      var list = read(KEYS.reviews);
      return Array.isArray(list) ? list : [];
    },
    saveReviews: function (list) { return write(KEYS.reviews, list); },
    getShop: function () {
      var shop = read(KEYS.shop);
      return shop && typeof shop === 'object' ? shop : {};
    },
    saveShop: function (shop) { return write(KEYS.shop, shop); },
    getEvents: function () {
      var list = read(KEYS.events);
      return Array.isArray(list) ? list : null; // null: 아직 한 번도 기록하지 않음
    },
    logEvent: function (type, values) {
      var list = (read(KEYS.events) || []).concat([Object.assign({ type: type, at: new Date().toISOString() }, values || {})]);
      return write(KEYS.events, list.slice(-EVENTS_LIMIT));
    },
    saveEvents: function (list) { return write(KEYS.events, list.slice(-EVENTS_LIMIT)); }
  };
})(this);
