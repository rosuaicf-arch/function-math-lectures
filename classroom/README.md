# 우리 반 학급관리 PRO

초등 담임용 학급관리 프로그램입니다. 출결, 평가, 과제·제출물, 누가기록, 학부모 리포트, 생기부 문구, 수업 도구가 들어 있습니다.

- `index.html`: 화면과 동작 전체. 브라우저에서 바로 열 수도 있습니다(기록은 브라우저에 저장).
- `fonts/`: Pretendard 글꼴 (SIL OFL 1.1)
- `desktop/`: Windows 프로그램(Electron). 파일 저장, 날마다 자동 백업, 비밀번호 암호화, PDF 저장을 맡습니다.

## exe 만들기

```
cd desktop
npm install
npm test
npm run dist     # dist/ 에 설치용 exe와 win-unpacked/(설치 없이 쓰는 폴더)
```

리눅스에서 만들 때는 Wine이 필요합니다. 만든 exe에 `--selftest`를 붙여 실행하면 자료 폴더의 `selftest.log`에 점검 결과와 반응 속도가 남습니다. `node heavy.js 폴더`로 1년치 가짜 자료를 만들고 `CLASSROOM_DATA=폴더`로 실행하면 자료가 많을 때의 속도를 잴 수 있습니다.
