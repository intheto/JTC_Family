# 우리집 오늘

한 가족 다섯 명이 각자 로그인하는 한국어 가족 플래너입니다.

## 로컬 실행

Node.js 22.12 이상에서 `npm ci`를 실행하세요. `.env.example`을 `.env.local`로 복사하고 Supabase URL과 publishable key를 넣은 뒤 `npm run dev`로 실행합니다. `npm run build`는 타입 검사 후 배포 파일을 만듭니다.

## 독립 설치

이 앱은 한 가족 전용입니다. 신규 가입을 제한하는 Auth 트리거가 있으므로 기존 서비스와 분리된 빈 Supabase 프로젝트에만 설치하세요.

1. supabase/migrations의 SQL을 순서대로 적용합니다.
2. 충분히 긴 난수 FAMILY_PEPPER를 생성해 Supabase Edge Function의 비밀 값으로 등록합니다. family-login은 함수 내부에서 직접 인증하며 JWT 사전 검증을 끄고 배포합니다.
3. 아래 책 검색 설정에 따라 `book-search` Edge Function을 배포합니다.
4. 관리용 로컬 환경에서만 VITE_SUPABASE_URL, SUPABASE_SECRET_KEY, FAMILY_PEPPER를 설정한 뒤 `node scripts/provision.mjs`의 표준 입력으로 이름과 4자리 PIN 문자열 쌍 다섯 개를 JSON 배열로 전달합니다. 순서는 아빠, 엄마, 큰아들, 작은아들, 막내딸입니다. 다시 실행하면 모든 프로필의 로그인 정보가 갱신됩니다.
5. Vercel에서 GitHub 저장소를 가져오고 프로덕션에 .env.example의 두 공개 환경 변수만 등록합니다. main 브랜치에 push하면 프런트엔드가 자동 배포됩니다. DB 변경과 Edge Function은 별도 배포합니다.

실명과 PIN, 관리 키를 소스나 이슈에 기록하지 마세요. PIN은 계정별로 30분에 5회까지 시도할 수 있고 성공하면 횟수가 초기화됩니다. 기기를 공유할 때는 사용 후 로그아웃하세요.

## 사용 흐름

- 부모는 일정에서 날짜를 선택해 학교·학원 일정을 추가합니다. 매주 반복을 선택하면 종료일까지 적용되며, 반복 일정의 편집과 삭제는 전체에 적용됩니다. 일자는 한국 시간 기준입니다.
- 숙제는 부모가 지정하고 아이가 완료를 표시합니다. 가족 소식에는 다섯 명이 함께 볼 글을 올릴 수 있습니다.
- 독서의 **책 추가**에서 부모와 아이 모두 **도서 검색** 또는 **직접 입력**으로 책을 등록할 수 있습니다. 검색할 때는 제목을 입력하고 필요하면 출판사로 결과를 좁힙니다. 직접 입력할 때는 제목과 출판사를 적습니다. 아이는 자기 책장에 등록하고 부모는 자녀를 여러 명 선택할 수 있습니다.
- 아이는 책을 열어 완독을 체크하고 공책 사진에서 인식된 글을 수정해 제출합니다. 직접 입력도 가능합니다. 제출한 글은 잠기며, 부모 한 명이 읽고 확인할 때 한 번 적립됩니다.
- 지갑에서 게임 시간이나 용돈을 신청합니다. 신청액은 지급 전까지 사용 가능 금액에서 제외되고, 지급하면 잔액에서 차감됩니다. 거절하면 예약이 해제됩니다. 교환은 가족끼리 직접 이행합니다.

## 책 검색 설정

기존 설치는 프런트엔드 배포 전에 `supabase/migrations/20261221125621_book_registration.sql`까지 누락된 마이그레이션을 순서대로 적용합니다. `book-search`는 요청자의 액세스 토큰을 그대로 사용해 `members`에서 가족 구성원인지 확인합니다. Edge Function 자체에서 인증하므로 `supabase functions deploy book-search --no-verify-jwt`로 대상 프로젝트에 배포합니다.

[카카오디벨로퍼스](https://developers.kakao.com/console/app)에서 앱을 생성한 뒤 **앱 → 플랫폼 키 → REST API 키**를 복사합니다. Supabase의 **Edge Functions → Secrets**에 `KAKAO_REST_API_KEY`로 저장하면 [Daum 책 검색](https://developers.kakao.com/docs/ko/daum-search/dev-guide)을 사용합니다. 키를 프런트엔드 환경 변수나 저장소에 넣지 마세요. 키가 없으면 [Open Library](https://openlibrary.org/dev/docs/api/search)를 사용합니다. 국내 도서나 판본 정보가 부족할 수 있습니다.

외부 검색에는 입력한 제목과 출판사만 전달합니다. 검색 결과에 표지가 있으면 이미지 주소를 저장합니다. 직접 입력하거나 표지가 없으면 책장에서 제목과 출판사로 표지를 만듭니다. 이전에 등록한 책의 표지는 유지됩니다.

## 기기 내 글자 인식

감상문을 인식할 때만 별도 페이지에서 PaddleOCR.js와 ONNX Runtime Web을 불러옵니다. 감상문 사진은 네트워크로 전송하지 않고 글자로 변환한 후 처리 페이지를 제거합니다. 기기 사진첩 원본은 앱이 지우지 않습니다. 첫 실행은 수십 MB를 내려받으므로 Wi-Fi를 권합니다. 필체와 조명에 따라 결과에 오류가 있을 수 있습니다.

PaddlePaddle의 [글자 영역 감지 모델](https://huggingface.co/PaddlePaddle/PP-OCRv5_mobile_det_onnx/tree/e6f4fa85f00e168c862bc462aebca69eef9b3d3d)과 [한국어 인식 모델](https://huggingface.co/PaddlePaddle/korean_PP-OCRv5_mobile_rec_onnx/tree/5c6f574b8e2230adf4287b33e736d71b9fabd28e)을 사용합니다. 원본 inference.onnx와 inference.yml을 변경 없이 tar로 묶었습니다. 라이선스는 [Apache 2.0](public/models/LICENSE.txt)입니다.
