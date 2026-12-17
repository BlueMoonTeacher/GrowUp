<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/b162ce2d-c429-4ae9-9e43-06a9b56ec795

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Run the app:
   `npm run dev`

## 교과평어

**학생평가 → 세특 관리**에서 저장할 학기와 과목을 고릅니다. **자동 조합**은 AI 키 없이도 사용할 수 있습니다.

1. **평어 자료실**에서 영역과 평가 요소를 선택하고 수준별 예문을 한 줄에 한 문장씩 작성해 저장합니다. 같은 평가 계획을 쓰면 학기가 바뀌어도 내 자료실의 문장을 다시 쓸 수 있습니다.
2. **자동 조합**에서 공통 영역을 고릅니다. 기본은 2문장입니다. 나머지 영역은 학생별로 평가 요소의 평균 성취도가 높은 순서로 채웁니다. 평가 요소를 펼치면 반영할 항목을 직접 선택할 수 있습니다.
3. 미리보기에서 영역과 문장을 검토하고 저장할 학생을 선택합니다. 이미 작성된 평어는 건너뜁니다. 두 학기를 통합해도 저장은 처음 선택한 학기에만 합니다.

여러 과목을 조합하려면 **자동 조합 → 과목 선택 조합**에서 원하는 과목을 체크합니다. 각 과목의 **설정**에서 문장 수(1~4문장)와 공통 영역을 따로 정합니다. **미리보기**에서 과목을 바꿔 가며 문장을 고치고 저장할 학생을 선택한 뒤, 전체 건수를 확인하고 한 번에 저장합니다. 저장에 실패한 과목은 미리보기에서 다시 시도할 수 있습니다.

미리보기에서 **평가 근거 보기**를 켜면 문장별 출처와 성취 수준이 표시됩니다. 해당 줄을 펼치면 평가 요소와 기준을 확인할 수 있습니다.

**평어 목록**에서 학기를 고르고 **나이스용 복사**를 엽니다. 과목별 작성 인원과 빈 줄 수를 확인한 뒤 원하는 과목의 **복사**를 누릅니다. 나이스에서 같은 과목에 붙여넣고, 열어 둔 창에서 다음 과목을 복사합니다. 마지막으로 복사한 과목은 **복사됨**으로 표시됩니다.

학생 번호순으로 평어만 한 줄씩 복사합니다. 미작성 학생은 빈 줄로 남기며, 명단에 없는 번호는 건너뜁니다. 평어 안의 줄바꿈과 탭은 복사본에서만 공백으로 바뀝니다. 나이스에 붙여넣기 전에 두 명단의 순서와 인원이 같은지 확인하세요.

한 영역 안에서는 선택한 평가 결과를 모아 한 문장을 만듭니다. 미입력과 미실시는 제외합니다. 자료실에서 해당 수준 조합을 찾지 못하면 각 요소의 예문이나 평가 기준을 사용합니다. 근거가 부족한 영역은 생략합니다.

자료실의 **AI 예문 추가**를 선택하면 과목, 영역, 평가 요소, 성취기준, 수준별 평가 기준을 AI에 보냅니다. 전송 전에 평가 계획에 개인정보가 없는지 확인하세요. 평가 요소 1~3개에 대해 가능한 3·9·27가지 수준 조합을 모두 요청합니다. 각 학생에게 어떤 문장을 쓸지는 기기에서 결정하며, 학생 명단과 실제 평가 결과를 AI에 보내지 않습니다.

**전체 영역 생성**을 누르면 선택한 과목과 학기 범위에 포함된 모든 영역의 예상 비용이 표시됩니다. 평가 요소가 4개 이상인 영역은 요소별 예문을 만듭니다. 모든 수준에 예문이 있는 항목은 제외할 수 있습니다. **생성 시작**을 눌러야 AI 요청을 보냅니다. 중단하거나 오류가 발생하면 같은 창에서 **남은 항목 생성**으로 이어갈 수 있습니다. **결과 보기**에서 각 영역의 초안을 검토한 뒤 **자료실 저장**을 한 번 누르면 모든 영역의 변경사항을 저장합니다.

여러 과목을 함께 처리하려면 **과목 선택 생성**에서 원하는 과목을 체크합니다. 과목별 비용과 선택한 과목의 예상 총비용을 확인하고 **생성 시작**을 누릅니다. 총비용은 원 단위로 반올림하기 전에 합산합니다. **결과 보기**로 돌아오면 과목을 바꿔 가며 초안을 검토하고 한 번에 저장할 수 있습니다. 저장이 안 된 과목은 초안으로 남습니다.

## AI 설정과 비용

로그인 후 **메뉴 → 설정 → AI 설정**에서 필요한 서비스의 개인 API 키를 등록하고 작업별 모델을 선택한 뒤 저장합니다. [OpenAI API 키](https://platform.openai.com/api-keys)는 ChatGPT 구독과 별도로 결제됩니다. 새 키를 저장한 뒤 다시 설정을 열면 연결을 확인할 수 있습니다. 연결 확인도 과금 대상이 될 수 있습니다.

- 기존 사용자는 작업별 모델을 선택하기 전까지 저장한 Gemini 모델을 그대로 사용합니다. 키를 추가해도 자동으로 서비스가 바뀌지 않습니다.
- **추천 조합**은 교과평어·세특에 GPT-6.1 Terra, 행동특성 및 종합의견과 표현 순화에 GPT-6.2 Sol, 평가계획서·명단·일정 분석에 Gemini 4 Hydrogen을 지정합니다. **모두 Gemini 기본**을 누르면 각 작업이 Gemini 기본 모델을 따릅니다.
- **결과 비교**에서 가상 학생의 교과평어나 행동특성 및 종합의견을 두 모델로 생성합니다. 비교 버튼을 한 번 누르면 모델별로 한 번씩 요청합니다. 결과는 설정 창에서만 보여 줍니다.
- **사용량**은 이 기능 도입 후 GrowUp에서 호출한 요청 중 사용량 정보가 있는 건을 모델별로 누적합니다. 연결 확인, 비교 및 토큰이 소비된 미완료 응답도 포함될 수 있습니다. 집계에는 요청·응답 본문을 저장하지 않습니다.
- 실행 전 비용은 작업별로 가정한 분량과 추론 500토큰 기준입니다. 실행 후 추정액은 제공자가 보고한 토큰 수와 요청 시점의 앱 단가를 사용합니다. 단가는 `constants/aiPricing.js`에서 관리하며 1달러당 1,400원으로 표시합니다. 무료 한도, 할인, 세금, 환율, 집계 누락 등으로 청구액과 차이가 생길 수 있습니다. [OpenAI 요금](https://developers.openai.com/api/docs/pricing)과 [Gemini 요금](https://aistudio.google.com/docs/pricing)을 확인하세요.

### 자료 처리

작업에 사용되는 자료는 선택한 서비스로 전송됩니다. 학교의 자료 처리 기준을 먼저 확인하고 불필요한 식별 정보나 민감정보는 제거하세요. 특히 학생 명단을 추출할 때는 첨부 원본이 전송됩니다. 무료 Gemini 키로 학생 자료를 처리하지 마세요. [OpenAI의 데이터 처리 안내](https://developers.openai.com/api/docs/guides/your-data)와 [Gemini 약관](https://ai.google.dev/gemini-api/terms)을 확인하세요.

- OpenAI 요청은 Responses API에 `store: false`로 전송합니다. 서비스 제공자의 별도 보관 정책은 적용될 수 있습니다.

- 모델을 처음 설정할 때는 `gemini-4-hydrogen`을 기본으로 사용합니다. 기존 선택은 유지합니다.
- AI 설정을 열면 저장한 Gemini 키로 [Google 모델 목록](https://aistudio.google.com/api-reference/models)을 조회합니다. 목록에는 앱에서 지원하는 범용 모델 중 `generateContent`를 제공하는 모델을 표시합니다. 조회가 실패하면 기본 목록을 사용합니다.
- [Google이 자동으로 연결하는 이전 모델](https://aistudio.google.com/docs/deprecations)은 설정에서 화살표로 표시합니다. 연결 확인은 선택한 모델에만 짧은 테스트 요청을 보냅니다.
- 교사 API 키는 Cloud Run API가 Firebase ID 토큰을 확인한 뒤 Cloud KMS로 암호화합니다.
- 암호문은 `_privateGeminiCredentials/{uid}`와 `_privateOpenAICredentials/{uid}`에 따로 저장합니다. `_privateAiUsage/{uid}/models/{model}`에는 사용량과 비용만 집계합니다. 클라이언트는 Firestore 규칙에 따라 이 경로들에 직접 접근할 수 없습니다.
- 모델 목록 조회와 AI 호출 시에만 서버 메모리에서 키를 복호화하며 프롬프트·응답·키를 서버 로그에 기록하지 않습니다.

## Deployment projects

- [서울 운영 서비스](https://v1-01-30846565412.asia-northeast3.run.app)는 `gen-lang-client-0151365128` 프로젝트의 Cloud Run `v1-01`입니다. 서울 리전 코드는 `asia-northeast3`입니다.
- GitHub `main` 자동 배포는 기존 Cloud Build 트리거의 인라인 설정을 사용합니다. `_DEPLOY_REGION`은 `asia-northeast3`, `_AR_HOSTNAME`은 `asia-northeast3-docker.pkg.dev`입니다. 수동 배포는 `./deploy.ps1`로 실행합니다.
- Firebase 프로젝트는 `forstudents-e1117`입니다. 기존 Firestore와 KMS는 그대로 사용하고, 새 업로드와 다운로드는 서울 버킷 `gs://forstudents-e1117-growup-seoul`을 사용합니다. 저장소 규칙 배포 명령은 `npx -y firebase-tools@latest deploy --only storage:seoul --project forstudents-e1117`입니다.
- 미국 기본 버킷은 `storage:legacy` 대상입니다. 기존 자료는 읽기 전용으로 보존합니다. 일정의 기존 첨부파일 URL은 화면에서만 서울 주소로 변환합니다. 파일을 다시 복사할 때는 경로, 다운로드 토큰 등 메타데이터와 체크섬을 대조하고 서울의 새 파일을 덮어쓰지 마세요.
- `us-west1`의 동명 서비스는 `node services/legacyRedirect.mjs`로 구 주소의 페이지 요청을 서울로 연결합니다. 기존 탭의 API 요청은 재전송하지 않으므로 새로고침이 필요합니다. 새 주소에서는 같은 Google 계정으로 로그인해야 하며 브라우저에만 저장된 설정은 별개입니다.

### 개인 API 키 저장에 필요한 Cloud KMS 설정

KMS 키가 있는 Firebase 프로젝트뿐 아니라 **호출하는 Cloud Run 프로젝트**에서도
Cloud KMS API가 활성화되어 있어야 합니다. 런타임 계정에 암호화 권한이 있어도
호출 프로젝트의 API가 비활성화되어 있으면 키 저장과 AI 호출이 실패합니다.

```sh
gcloud services enable cloudkms.googleapis.com --project=gen-lang-client-0151365128
gcloud services enable cloudkms.googleapis.com --project=forstudents-e1117
```

런타임 계정은 `cloudrun.service.yaml`에 지정하며, Firebase 프로젝트의
`roles/datastore.user`와 해당 KMS 키의 `roles/cloudkms.cryptoKeyEncrypterDecrypter`가 필요합니다.
키 저장 실패 로그는 `gemini-key-save-failure` 또는 `openai-key-save-failure`의 `phase` (`encrypt` / `store`)와
상태 코드만 기록합니다. 실제 키나 요청 본문은 기록하지 않습니다.
