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
    shop: 'rra.shop'         // 가게 정보 (7단계): 이름·인사말·맺음말·말투 예시·메뉴
  };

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
    saveShop: function (shop) { return write(KEYS.shop, shop); }
  };
})(this);
