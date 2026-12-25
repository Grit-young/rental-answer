# 운영

- 파이썬은 C:\\Users\\pc\\rental-venv 를 쓴다 (다른 프로그램 업데이트에 부품이 지워지지 않게)
- 홈페이지 코드를 빼려면 관리자 설정에서 rd-bridge 로 시작하는 두 줄 덩어리만 지운다 (넣기 전 원본 rental-ops/secure/script-backup-20261225)
- 상품 자료는 예약 작업 RentalKbDaily 가 매일 04:30 에 받고 이어서 이 앱을 다시 배포한다
- 컴퓨터가 켜져 있고 로그인되어 있어야 돈다
- 앱 화면 아래 '요금 기준' 날짜가 오래됐으면 rental-bridge 의 scrape_daily.log 를 본다
- 사은품 = 몰 고객사은품 + 10만원 이상이면 단독 1만원 (몰 global 스크립트와 같은 규칙)
- 홈페이지와 전체 대조 python scripts/verify_live.py (약 10분)
