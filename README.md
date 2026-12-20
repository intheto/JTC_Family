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
