# vendor/tesseract

캡처 화면에서 글자를 읽는 도구(Tesseract.js)를 휴대폰 브라우저 안에서 돌리기 위한 파일입니다.
앱이 실행 중에 외부 서버에 접속하지 않도록 npm 패키지에서 꺼내 저장소에 그대로 넣었습니다. 직접 고치지 않습니다.

| 파일 | 출처 (npm) | 라이선스 |
| --- | --- | --- |
| `tesseract.min.js`, `worker.min.js` | `tesseract.js@7.0.0` `dist/` | Apache-2.0 |
| `core/tesseract-core-*lstm.wasm.js` | `tesseract.js-core@7` | Apache-2.0 |
| `lang/kor.traineddata.gz` | `@tesseract.js-data/kor@1.0.0` `4.0.0_best_int/` | MIT (원본 데이터: tesseract-ocr/tessdata_best, Apache-2.0) |

업데이트할 때는 같은 경로의 파일을 새 버전으로 바꾸고 `js/ocr.js`의 경로가 맞는지 확인합니다.
