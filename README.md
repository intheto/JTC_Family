# 우리집 오늘

한 가족 다섯 명이 각자 로그인하는 한국어 가족 플래너입니다.

## 로컬 실행

Node.js 22.12 이상에서 `npm ci`를 실행하세요. `.env.example`을 `.env.local`로 복사하고 Supabase URL과 publishable key를 넣은 뒤 `npm run dev`로 실행합니다. `npm run build`는 타입 검사 후 배포 파일을 만듭니다.

## 독립 설치

이 앱은 한 가족 전용입니다. 신규 가입을 제한하는 Auth 트리거가 있으므로 기존 서비스와 분리된 빈 Supabase 프로젝트에만 설치하세요.

1. supabase/migrations의 SQL을 순서대로 적용합니다.
2. 충분히 긴 난수 FAMILY_PEPPER를 생성해 Supabase Edge Function의 비밀 값으로 등록합니다. family-login은 함수 내부에서 직접 인증하며 JWT 사전 검증을 끄고 배포합니다.
3. 관리용 로컬 환경에서만 VITE_SUPABASE_URL, SUPABASE_SECRET_KEY, FAMILY_PEPPER를 설정한 뒤 `node scripts/provision.mjs`의 표준 입력으로 이름과 4자리 PIN 문자열 쌍 다섯 개를 JSON 배열로 전달합니다. 순서는 아빠, 엄마, 큰아들, 작은아들, 막내딸입니다. 다시 실행하면 모든 프로필의 로그인 정보가 갱신됩니다.
4. Vercel에서 GitHub 저장소를 가져오고 프로덕션에 .env.example의 두 공개 환경 변수만 등록합니다. main 브랜치에 push하면 프런트엔드가 자동 배포됩니다. DB 변경과 Edge Function은 별도 배포합니다.

실명과 PIN, 관리 키를 소스나 이슈에 기록하지 마세요. PIN은 계정별로 30분에 5회까지 시도할 수 있고 성공하면 횟수가 초기화됩니다. 기기를 공유할 때는 사용 후 로그아웃하세요.

## 사용 흐름

- 부모는 일정에서 날짜를 선택해 학교·학원 일정을 추가합니다. 매주 반복을 선택하면 종료일까지 적용되며, 반복 일정의 편집과 삭제는 전체에 적용됩니다. 일자는 한국 시간 기준입니다.
- 숙제는 부모가 지정하고 아이가 완료를 표시합니다. 가족 소식에는 다섯 명이 함께 볼 글을 올릴 수 있습니다.
- 독서에서 부모가 책을 추가합니다. 아이는 책을 열어 완독을 체크하고 공책 사진에서 인식된 글을 수정해 제출합니다. 직접 입력도 가능합니다. 제출한 글은 잠기며, 부모 한 명이 읽고 확인할 때 한 번 적립됩니다.
- 지갑에서 게임 시간이나 용돈을 신청합니다. 신청액은 지급 전까지 사용 가능 금액에서 제외되고, 지급하면 잔액에서 차감됩니다. 거절하면 예약이 해제됩니다. 교환은 가족끼리 직접 이행합니다.

## 기기 내 글자 인식

감상문 작성 시에만 별도 페이지에서 PaddleOCR.js와 ONNX Runtime Web을 불러옵니다. 사진은 네트워크로 전송하지 않고 변환 후 처리 페이지를 제거합니다. 기기 사진첩 원본은 앱이 지우지 않습니다. 첫 실행은 수십 MB를 내려받으므로 Wi-Fi를 권합니다. 필체와 조명에 따라 결과에 오류가 있을 수 있습니다.

PaddlePaddle의 [글자 영역 감지 모델](https://huggingface.co/PaddlePaddle/PP-OCRv5_mobile_det_onnx/tree/e6f4fa85f00e168c862bc462aebca69eef9b3d3d)과 [한국어 인식 모델](https://huggingface.co/PaddlePaddle/korean_PP-OCRv5_mobile_rec_onnx/tree/5c6f574b8e2230adf4287b33e736d71b9fabd28e)을 사용합니다. 원본 inference.onnx와 inference.yml을 변경 없이 tar로 묶었습니다. 라이선스는 [Apache 2.0](public/models/LICENSE.txt)입니다.
