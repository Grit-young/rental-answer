# 렌탈 상담 (휴대폰 앱)

전화 상담 중에 상품 이름을 넣으면 월 요금 사은품 읽을 말 걱정 답변 접수 순서를 보여 주는 설치형 웹앱

- 주소 https://grit-young.github.io/rental-answer/
- 자료 렌탈다이렉트 몰의 공개 상품 정보만 (수수료와 내부 자료 제외)
- 고객이 적은 이름 연락처 주소는 저장하거나 보내지 않는다 (화면을 닫으면 사라진다)

## 폴더

- src 화면과 상담 문장 (find.js 는 찾기와 좁히기)
- store 홈페이지 관리자 설정(기본 설정 > 로고 및 SEO 설정의 head / body 스크립트)에 넣은 코드
- scripts build.py 만들기와 올리기 / check.py 올리기 전 점검
- docs 운영 방법
- public 만들어진 결과 (저장소에는 올리지 않고 gh-pages 가지로 배포)

## 명령

    python scripts/build.py          만들기
    python scripts/check.py          점검
    python scripts/build.py --push   만들고 점검 뒤 배포
