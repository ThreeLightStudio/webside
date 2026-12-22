# Webside

브라우저에서 보고 있는 글·영상 옆에 메모를 적는 Chrome 확장입니다.

- 단위는 **본 것(URL 하나)** 입니다. 프로젝트·세션·분류를 고르는 단계가 없습니다.
- 메모는 그 페이지 아래에 적은 순서대로 쌓입니다.
- 메모는 **이 브라우저에만** 저장됩니다. 어디로도 보내지 않고, 계정도 없습니다.

공식 웹사이트: [webside.threelight-studio.com/ko](https://webside.threelight-studio.com/ko) · English: [README.md](README.md)

## 쓰는 법

1. 툴바 아이콘을 누르거나 단축키(macOS `⌥L` = Option+L, Windows·Linux `Alt+L`)로 옆 칸을 엽니다. 같은 단축키로 닫습니다. 단축키가 비어 있거나 다른 확장과 겹치면 설정에서 알려 주고 `chrome://extensions/shortcuts` 옆에 3단계 안내를 열어 줍니다.
2. 적고 `⌘↵`(Windows·Linux는 `Ctrl+Enter`)로 저장합니다. 입력 칸은 그대로 남아 이어서 적을 수 있습니다.
3. 저장할 때 함께 붙는 것:
   - 페이지 주소와 제목
   - 페이지에서 **선택해 둔 문장** (최대 8,000자. 긴 인용은 세 줄로 접히고 **더 보기**로 펼칩니다)
   - 페이지에서 **보고 있던 자리**: 스크롤 위치, 화면 위쪽 글의 첫머리, 선택한 문장 앞뒤 몇 낱말. 옆 칸에서 메모를 누르면 페이지가 그 자리로 스크롤되고 인용한 문장이 잠깐 칠해집니다(영역 캡처만 있는 메모도 고른 요소로 돌아갑니다). 전체 메모에서 열면 인용한 문장에서 열리고, 인용이 없어도 사이트가 허용되어 있으면 저장된 자리로 스크롤합니다
   인용은 Webside를 연 탭에서 읽습니다. 다른 탭에서도 붙이려면 메모 화면의 **허용**으로 그 사이트만, 설정에서 모든 사이트를 허용합니다.
4. 문장 대신(또는 함께) 이미지를 붙이는 방법:
   - **영역 고르기**: 옆 칸 머리의 `⌖`를 누르거나 페이지에서 `⌥⇧L`(`Alt+Shift+L`)을 누릅니다. 마우스를 올리면 요소에 테두리가 생기고, `↑`/`↓`로 넓히거나 좁히고, 누르면 고릅니다. 끌면 영역을 고르고, `Esc`로 취소합니다.
   - **전체 페이지 캡처**: 옆 칸 머리의 전체 페이지 캡처 버튼을 누르거나 페이지에서 `⌥⇧P`(`Alt+Shift+P`)를 누릅니다. 긴 페이지는 A4 비율의 WebP 이미지 여러 장으로 나누어 담아 옆으로 넘겨 보거나 장별로 `×`로 뺄 수 있고(되돌리기 지원), 여러 장 뷰어에서 세로 연속으로 보거나 개별 복사·ZIP 전체 저장을 할 수 있습니다.
   - **이미지 붙여넣기**: 클립보드의 이미지를 메모 입력 칸에 바로 붙여넣을 수 있습니다. Chrome 웹 스토어나 PDF처럼 인용이 막힌 페이지에서도 쓸 수 있습니다.
   저장한 이미지를 누르면 새 탭에서 크게 열립니다. 영역 고르기와 전체 페이지 캡처는 Webside를 연 탭(또는 단축키로 연 탭)에서, 모든 사이트를 허용했다면 어디서나 찍을 수 있습니다. 한 사이트만 허용한 것으로는 찍을 수 없습니다.
5. 적은 글 없이 인용이나 이미지(고른 영역, 전체 페이지 캡처, 붙여넣은 이미지)만으로도 메모가 됩니다.
6. 탭을 바꾸면 옆 칸이 따라갑니다. 메모가 있는 페이지에서는 툴바 아이콘에 개수가 표시됩니다.
7. 돋보기 아이콘의 **전체 메모**는 메모를 날짜와 페이지로 묶어 보여 줍니다. 메모·인용·페이지 제목·주소에서 찾기, 기간별 복사, 그 줄에서 바로 고치기, 삭제(5초 동안 되돌리기)를 할 수 있습니다. 메모의 `⋯` 메뉴를 연 상태에서(옆 칸과 전체 메모 모두) `C` 복사, `E` 수정, `D` 삭제 단축키를 쓸 수 있습니다. 메모를 누르면 그 페이지가 열리며, 인용 문장이 남아 있으면 그 문장에서, 인용이 없어도 사이트가 허용되어 있으면 저장된 자리에서 엽니다. 지금 보고 있는 탭이면 새 탭을 열지 않고 그 자리로 스크롤합니다.
8. 처음 설치하면 3단계 빠른 시작·새 기능 가이드(`guide.html`)가 열리며, 빈 페이지나 설정 맨 위에서 언제든 다시 열 수 있습니다.

### 같은 페이지로 보는 기준

주소가 조금 달라도 같은 것을 보고 있으면 같은 페이지로 묶습니다([`src/normalizeUrl.ts`](src/normalizeUrl.ts)).

- YouTube 영상은 영상 ID 기준입니다. `watch?v=…&t=754s`, `youtu.be/…`, `/shorts/…`, `/embed/…`가 모두 같은 영상입니다.
- `utm_*`, `fbclid`, `gclid` 같은 추적 파라미터는 무시합니다.
- 해시(`#section`)는 무시합니다. 단, 해시 라우팅(`#/…`, `#!…`)은 유지합니다.
- `www.`와 끝의 `/`는 무시합니다.

## 메모 보관

메모는 이 브라우저 프로필 안에 있습니다. **확장을 지우면 메모도 함께 지워지고**, 자동으로 백업되는 것은 없습니다.

- **설정 → 파일로 내보내기**는 모든 메모를 `webside-notes-YYYY-MM-DD.zip` 파일로 씁니다. 안에는 `memos.json`과, 저장된 이미지(고른 영역, 전체 페이지 캡처, 붙여넣은 이미지)가 든 `images/`가 있습니다.
- **설정 → 파일에서 가져오기**는 아직 없는 메모만 더합니다. 있는 메모를 덮어쓰거나 지우지 않습니다. ZIP(500MB까지)과, 0.3 이전 판이 내보낸 `.json` 파일(50MB까지)을 읽습니다.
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
| `activeTab` + `scripting` | Webside를 연(아이콘이나 단축키) 탭에서 선택 문장 읽기, 영역 고르기, 전체 페이지 캡처 |
| 선택: 모든 사이트 또는 한 사이트 | 다른 탭에서 선택 문장 읽기. 설정에서 켜거나 메모 화면의 허용을 누를 때만 묻습니다. 다른 탭에서 머리 버튼으로 영역 고르기나 전체 페이지 캡처를 하려면 모든 사이트 허용이 필요합니다 |
| `clipboardWrite` | 메모와 이미지 복사 |

페이지 내용, 주소, 메모 어느 것도 브라우저 밖으로 나가지 않습니다. `chrome://` 페이지, Chrome 웹 스토어, PDF 뷰어처럼 스크립트 주입이 막힌 페이지에서는 인용을 쓸 수 없음을 안내하고, 주소·제목과 붙여넣은 이미지만 저장합니다.

## 저장 데이터

메모 한 건이 `chrome.storage.local`의 키 하나(`webside:memo:<id>`)입니다.

```ts
type PageMemo = {
  id: string
  url: string
  title?: string
  note: string             // 인용(selectedText나 capture)이 있으면 ''일 수 있습니다
  selectedText?: string
  capture?: MemoCapture    // 고른 요소·영역, 붙여넣은 이미지, 전체 페이지 캡처. src/picker/types.ts 참고
  position?: MemoPosition  // 메모를 적던 페이지 안 자리. src/memoPosition.ts 참고
  mediaTimeSeconds?: number  // 예전 값(영상 재생 시점). 더는 붙이거나 보여 주지 않으며, 내보내기에서 잃지 않도록 남겨 둡니다
  createdAt: string   // ISO 8601
  updatedAt?: string  // 고쳤을 때 기록합니다. createdAt은 바뀌지 않습니다
}
```

그 밖의 키: `webside:drafts`(페이지별 작성 중인 글), `webside:locale`, `webside:last-export`, `webside:guide-notice`, `webside:schema`.

`capture`에는 담은 것의 정보(`kind`: `'element' | 'region' | 'pasted' | 'fullpage'`, `title`, `headings`, 선택 항목 `element`·`rect`·`viewport`)가 있고, `imageId`로 이미지를 가리킵니다(여러 장 캡처는 `extraImages`에 추가 이미지를 담습니다). 이미지는 `chrome.storage.local`이 아니라 IndexedDB(`webside-images`)에 있어서, 메모 목록을 읽을 때 이미지는 읽지 않습니다. 메모가 없어진 이미지는 브라우저를 시작하거나 확장을 설치·업데이트할 때 지웁니다.

내보내는 파일은 ZIP입니다. 안의 `memos.json`은 `{ "format": "webside-notes", "version": 1, "exportedAt": "…", "memos": PageMemo[] }` 모양으로, 0.3 이전 판이 `.json` 파일 하나로 내보내던 것과 같습니다. 이미지는 `images/<imageId>.webp`입니다.

이 확장의 이전 판을 쓰던 설치는 처음 실행할 때 옮겨집니다. 메모를 새 키로 복사하고, 예전 기록은 건드리지 않고 그대로 둡니다.

## 개발

```bash
pnpm dev      # Vite 개발 서버: 확장 API 없이 화면만, localStorage 사용
pnpm verify   # typecheck + test + build
```

- `src/App.tsx`: 옆 칸과 옵션 페이지가 함께 쓰는 틀
- `src/screens/`: 메모 화면, 전체 메모, 설정, 단축키 안내
- `src/picker/`: 영역 고르기, 이미지 붙여넣기, 전체 페이지 캡처
- `src/viewer/`: 단일·여러 장 이미지 뷰어(`viewer.html`)
- `src/guide/`: 3단계 빠른 시작·새 기능 가이드(`guide.html`)
- `src/ui/`, `src/styles/tokens.css`: 컴포넌트와 디자인 토큰(밝은·어두운 테마)
- `src/store/`: 저장, 이전, 내보내기·가져오기
- `src/background.ts`: 아이콘 클릭, 단축키, 툴바 배지, 개발판 아이콘 표시
- `src/i18n/`: 한국어·영어 문장

## 이전 맥락

Webside는 [ThreeLightStudio/context-os](https://github.com/ThreeLightStudio/context-os)의 Chrome 확장에서 이어집니다. 그 프로젝트에는 동기화 서버와 다른 클라이언트도 있었습니다. 그 저장소는 보관 상태로 이전 이력을 담고 있고, 이 저장소는 기기에만 저장하는 확장에서 새로 시작합니다.

## 라이선스

[MIT](LICENSE). 라이선스는 코드에 적용됩니다. Webside 이름과 아이콘은 다른 제품에 쓰도록 허락한 것이 아닙니다.
