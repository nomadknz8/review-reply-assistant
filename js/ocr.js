/*
 * 사장님 답글 비서 — 캡처 화면 글자 인식
 * Tesseract.js를 휴대폰 브라우저 안에서 돌린다. 캡처 이미지는 밖으로 보내지 않고 저장하지도 않는다 (PRD P-04).
 * 필요한 파일은 모두 vendor/tesseract/ 에 있어 실행 중 외부 서버에 접속하지 않는다.
 * 도구는 사장님이 처음 캡처를 불러올 때 한 번만 불러온다 (첫 화면을 느리게 하지 않게).
 */
(function (root) {
  'use strict';

  var BASE = 'vendor/tesseract/';
  var scriptPromise = null;
  var workerPromise = null;
  var progressHandler = null;

  function loadScript() {
    if (root.Tesseract) return Promise.resolve();
    if (scriptPromise) return scriptPromise;
    scriptPromise = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = BASE + 'tesseract.min.js';
      s.onload = function () { resolve(); };
      s.onerror = function () { scriptPromise = null; reject(new Error('script')); };
      document.head.appendChild(s);
    });
    return scriptPromise;
  }

  function getWorker() {
    if (workerPromise) return workerPromise;
    workerPromise = loadScript().then(function () {
      return root.Tesseract.createWorker('kor', 1 /* LSTM */, {
        workerPath: BASE + 'worker.min.js',
        corePath: BASE + 'core',
        langPath: BASE + 'lang',
        workerBlobURL: false,
        logger: function (m) { if (progressHandler) progressHandler(m); }
      });
    }).catch(function (err) {
      workerPromise = null; // 다음에 다시 시도할 수 있게
      throw err;
    });
    return workerPromise;
  }

  // 인식 결과를 줄 목록으로 바꾼다: [{ text, confidence, x0, x1 }]
  function toLines(data) {
    var lines = [];
    (data.blocks || []).forEach(function (block) {
      (block.paragraphs || []).forEach(function (para) {
        (para.lines || []).forEach(function (line) {
          lines.push({
            text: line.text,
            confidence: line.confidence,
            x0: line.bbox ? line.bbox.x0 : 0,
            x1: line.bbox ? line.bbox.x1 : 0
          });
        });
      });
    });
    return lines;
  }

  /*
   * 이미지 한 장을 읽는다.
   * onProgress({ stage: 'prepare' | 'read', progress: 0~1 })
   * 돌려주는 값: [{ text, confidence, x0, x1 }]
   */
  function readImage(image, onProgress) {
    progressHandler = function (m) {
      if (!onProgress) return;
      var stage = m.status === 'recognizing text' ? 'read' : 'prepare';
      onProgress({ stage: stage, progress: typeof m.progress === 'number' ? m.progress : 0 });
    };
    return getWorker().then(function (worker) {
      return worker.recognize(image, {}, { text: true, blocks: true });
    }).then(function (result) {
      progressHandler = null;
      return toLines(result.data);
    }, function (err) {
      progressHandler = null;
      throw err;
    });
  }

  root.RRAOcr = {
    readImage: readImage,
    isReady: function () { return !!workerPromise; }
  };
})(this);
