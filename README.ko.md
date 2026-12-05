# Webside

브라우저에서 보고 있는 글·영상 옆에 메모를 적는 Chrome 확장입니다.

- 단위는 **본 것(URL 하나)** 입니다. 프로젝트·세션·분류를 고르는 단계가 없습니다.
- 메모는 그 페이지 아래에 적은 순서대로 쌓입니다.
- 메모는 **이 브라우저에만** 저장됩니다. 어디로도 보내지 않고, 계정도 없습니다.

English: [README.md](README.md)

## 쓰는 법

1. 툴바 아이콘을 누르거나 단축키(macOS `⌥L` = Option+L, Windows·Linux `Alt+L`)로 옆 칸을 엽니다. 같은 단축키로 닫습니다. 다른 확장과 겹치면 `chrome://extensions/shortcuts`에서 바꿉니다.
2. 적고 `⌘↵`(Windows·Linux는 `Ctrl+Enter`)로 저장합니다. 입력 칸은 그대로 남아 이어서 적을 수 있습니다.
3. 저장할 때 함께 붙는 것:
   - 페이지 주소와 제목
   - 페이지에서 **선택해 둔 문장** (최대 8,000자)
   인용은 Webside를 연 탭에서 읽습니다. 다른 탭에서도 붙이려면 메모 화면의 **허용**으로 그 사이트만, 설정에서 모든 사이트를 허용합니다.
4. 탭을 바꾸면 옆 칸이 따라갑니다. 메모가 있는 페이지에서는 툴바 아이콘에 개수가 표시됩니다.
5. 돋보기 아이콘의 **전체 메모**는 메모를 날짜와 페이지로 묶어 보여 줍니다. 메모·인용·페이지 제목·주소에서 찾기, 기간별 복사, 그 줄에서 바로 고치기, 삭제(5초 동안 되돌리기)를 할 수 있습니다. 메모를 누르면 그 페이지가 열립니다.

### 같은 페이지로 보는 기준

주소가 조금 달라도 같은 것을 보고 있으면 같은 페이지로 묶습니다([`src/normalizeUrl.ts`](src/normalizeUrl.ts)).

- YouTube 영상은 영상 ID 기준입니다. `watch?v=…&t=754s`, `youtu.be/…`, `/shorts/…`, `/embed/…`가 모두 같은 영상입니다.
- `utm_*`, `fbclid`, `gclid` 같은 추적 파라미터는 무시합니다.
- 해시(`#section`)는 무시합니다. 단, 해시 라우팅(`#/…`, `#!…`)은 유지합니다.
- `www.`와 끝의 `/`는 무시합니다.

## 메모 보관

메모는 이 브라우저 프로필 안에 있습니다. **확장을 지우면 메모도 함께 지워지고**, 자동으로 백업되는 것은 없습니다.

- **설정 → 파일로 내보내기**는 모든 메모를 `webside-notes-YYYY-MM-DD.json` 파일로 씁니다.
- **설정 → 파일에서 가져오기**는 아직 없는 메모만 더합니다. 있는 메모를 덮어쓰거나 지우지 않습니다.
- 메모가 늘었는데 마지막 내보내기에서 30일이 넘으면 설정 화면에서 알려 줍니다.

인터넷 사용 기록을 삭제해도 확장의 저장소는 지워지지 않습니다.

## 설치

[Chrome 웹 스토어](https://chromewebstore.google.com/detail/webside/jfjoeadafnajolphnlmapehjdimpklok)에서 설치합니다.

스토어판과 소스에서 로드한 확장은 서로 다른 설치이고 저장소도 따로입니다. 메모를 옮기려면 설정에서 내보내기 한 뒤 다른 쪽에서 가져오기 합니다.

## 소스에서 설치

```bash
pnpm install
pnpm build
```

`chrome://extensions`에서 개발자 모드를 켜고 `dist` 폴더를 "압축해제된 확장 프로그램"으로 로드합니다.

확장 ID는 `public/manifest.json`의 공개 `key`로 고정되어 있어, 어느 경로에서 로드해도 Chrome이 같은 저장소를 유지합니다. 짝이 되는 개인 키는 저장소에 두지 않습니다.

## 권한

| 권한 | 쓰는 곳 |
| --- | --- |
| `storage`, `unlimitedStorage` | 메모, 작성 중인 글, 설정. `unlimitedStorage`는 확장 저장소의 10MB 한도를 없앱니다. |
| `tabs` | 보고 있는 탭의 주소와 제목 |
| `sidePanel` | 옆 칸 |
| `activeTab` + `scripting` | Webside를 연(아이콘이나 단축키) 탭에서 선택 문장 읽기 |
| 선택: 모든 사이트 또는 한 사이트 | 다른 탭에서 선택 문장 읽기. 설정에서 켜거나 메모 화면의 허용을 누를 때만 묻습니다 |
| `clipboardWrite` | 메모 복사 |

페이지 내용, 주소, 메모 어느 것도 브라우저 밖으로 나가지 않습니다. `chrome://` 페이지, Chrome 웹 스토어, PDF 뷰어처럼 스크립트 주입이 막힌 페이지에서는 주소와 제목만 붙여 저장합니다.

## 저장 데이터

메모 한 건이 `chrome.storage.local`의 키 하나(`webside:memo:<id>`)입니다.

```ts
type PageMemo = {
  id: string
  url: string
  title?: string
  note: string
  selectedText?: string
  mediaTimeSeconds?: number  // 예전 값(영상 재생 시점). 더는 붙이거나 보여 주지 않으며, 내보내기에서 잃지 않도록 남겨 둡니다
  createdAt: string   // ISO 8601
  updatedAt?: string  // 고쳤을 때 기록합니다. createdAt은 바뀌지 않습니다
}
```

그 밖의 키: `webside:drafts`(페이지별 작성 중인 글), `webside:locale`, `webside:last-export`, `webside:schema`.

내보내는 파일은 `{ "format": "webside-notes", "version": 1, "exportedAt": "…", "memos": PageMemo[] }` 모양입니다.

이 확장의 이전 판을 쓰던 설치는 처음 실행할 때 옮겨집니다. 메모를 새 키로 복사하고, 예전 기록은 건드리지 않고 그대로 둡니다.

## 개발

```bash
pnpm dev      # Vite 개발 서버: 확장 API 없이 화면만, localStorage 사용
pnpm verify   # typecheck + test + build
```

- `src/App.tsx`: 옆 칸과 옵션 페이지가 함께 쓰는 틀
- `src/screens/`: 메모 화면, 전체 메모, 설정
- `src/ui/`, `src/styles/tokens.css`: 컴포넌트와 디자인 토큰(밝은·어두운 테마)
- `src/store/`: 저장, 이전, 내보내기·가져오기
- `src/background.ts`: 아이콘 클릭과 단축키, 툴바 배지
- `src/i18n/`: 한국어·영어 문장

## 이전 맥락

Webside는 [ThreeLightStudio/context-os](https://github.com/ThreeLightStudio/context-os)의 Chrome 확장에서 이어집니다. 그 프로젝트에는 동기화 서버와 다른 클라이언트도 있었습니다. 그 저장소는 보관 상태로 이전 이력을 담고 있고, 이 저장소는 기기에만 저장하는 확장에서 새로 시작합니다.

## 라이선스

[MIT](LICENSE). 라이선스는 코드에 적용됩니다. Webside 이름과 아이콘은 다른 제품에 쓰도록 허락한 것이 아닙니다.
