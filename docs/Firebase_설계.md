# Firebase 로그인 · 저장 설계 (설계만 — 코드는 확인 후)

> 이 문서는 **설계안**이에요. 게임 코드는 아직 하나도 바꾸지 않았어요.
> 확인해 주시면 이대로 만들고, 바꿀 곳이 있으면 말씀해 주세요.
> 사용자 결정: **로그인은 이메일 + 비밀번호만** (Google 로그인은 넣지 않음).

---

## 0. 한눈에 보기

| 항목 | 지금 | Firebase 적용 후 |
|---|---|---|
| 계정 | 이 브라우저 안에만 있음 (`apexFootball.accounts.v1`) | Firebase 서버 계정 (이메일 + 비밀번호) — 어느 컴퓨터에서나 같은 계정 |
| 구단 데이터 | 브라우저 localStorage | Firestore(서울 서버) `users/{내 uid}` 문서 1개 + 브라우저에 사본 |
| 비밀번호 | 간단한 해시로 브라우저에 저장 | Firebase가 관리 (게임은 비밀번호를 저장하지 않음) |
| 인터넷 없을 때 | 상관없음 | 브라우저 사본으로 계속 플레이 → 인터넷이 돌아오면 서버에 올림 |
| 설정(볼륨 · 키 배치) | `apexFootball.settings.v2` | **그대로 브라우저에만** (컴퓨터마다 다를 수 있어서) |

---

## 1. 화면 흐름

인트로(Enter) 다음에 나오는 지금 로그인 화면(`#login`)을 바꿉니다.

```
[인트로] ─Enter→ [로그인 화면]
                   ├ 이메일 · 비밀번호 → [로그인] ──성공→ (서버에서 구단 불러오기) → [홈]
                   │                              └실패→ 화면 안에 이유 표시 (아래 표)
                   ├ [회원가입] → [회원가입 화면] 이메일 · 비밀번호 · 비밀번호 확인
                   │                └ 성공 → [구단 창단] (지금과 같음) → [홈]
                   ├ [비밀번호를 잊었어요] → 이메일 입력 → [재설정 메일 보내기]
                   │                └ "메일을 보냈어요. 메일의 링크에서 새 비밀번호를 정하세요"
                   └ (인터넷이 없을 때만) [오프라인으로 계속] → 이 브라우저 사본으로 [홈]

[홈] 오른쪽 위 「로그아웃」 → 저장 중인 것 마저 올림 → [로그인 화면]
```

- **자동 로그인**: 한 번 로그인하면 다음에 열 때 자동으로 로그인(Firebase가 브라우저에 로그인 상태를 기억). 인트로에서 Enter를 누르면 로그인 화면 없이 바로 홈.
- **구단 이름 = 화면에 보이는 이름**: 이메일은 화면에 안 보여 줌(감독 이름 자리에는 지금처럼 구단 · 닉네임). 닉네임은 회원가입 때 받음(지금의 '아이디' 자리).
- 로그인 실패 메시지 (한국어로 바꿔서 보여 줌):

| Firebase 오류 | 보여 줄 말 |
|---|---|
| `auth/invalid-credential` · `wrong-password` · `user-not-found` | 이메일 또는 비밀번호가 맞지 않아요 |
| `auth/email-already-in-use` | 이미 가입된 이메일이에요 — 로그인하거나 비밀번호 찾기를 써 주세요 |
| `auth/weak-password` | 비밀번호는 6자 이상으로 해 주세요 (Firebase 최소 6자) |
| `auth/invalid-email` | 이메일 모양이 아니에요 |
| `auth/too-many-requests` | 너무 여러 번 틀렸어요. 잠시 뒤 다시 해 주세요 |
| `auth/network-request-failed` | 인터넷에 연결되지 않았어요 — 「오프라인으로 계속」을 누를 수 있어요 |

- 이메일 인증(가입 확인 메일)은 **안 넣음**(넣으면 메일을 확인해야 플레이 가능 — 원하시면 추가).

---

## 2. 데이터를 어디에 · 어떻게 저장하나

### 2-1. Firestore 구조

```
users (컬렉션)
 └ {uid}            ← Firebase가 정해 주는 내 계정 번호. 문서 1개 = 내 구단 전체
     ├ nick:      "감독 닉네임"
     ├ schema:    1                ← 저장 모양 버전 (나중에 모양을 바꿀 때 씀)
     ├ rev:       37               ← 저장할 때마다 +1 (두 곳에서 동시에 저장할 때 구별)
     ├ updatedAt: 서버 시각
     └ setup:     { …지금 saveSetup()이 저장하는 userSetup 그대로… }
                   (colorId · clubName · formation · roster · train · lineup · inv · coins · scoins · season · apc · tactics · dexSeen · club · tut · ctut …)
```

- **문서 1개로 충분한 이유**: 실제로 재 보니 새 계정 약 6.7KB · 카드 200장 계정 약 33KB. Firestore 문서 한도는 1MiB(약 1,000KB)라 카드 수천 장까지 여유가 있음.
- 나눠 저장(카드마다 문서 1개)하면 읽기 · 쓰기 횟수가 카드 수만큼 늘어 무료 한도에 금방 닿음 → **나누지 않음**.

### 2-2. 언제 저장하나 (무료 한도 안에서)

지금 게임은 `saveSetup()`을 아주 자주 부름(파일 10곳 · 45번 — 버튼 하나 누를 때마다). 그때마다 서버에 쓰면 금방 한도에 닿으므로:

1. `saveSetup()`은 지금처럼 **브라우저 사본(localStorage)에 바로 저장** (빠름 · 무료).
2. 서버에는 **모아서 한 번에** 씀:
   - 마지막 변경 뒤 **8초** 동안 더 바뀐 게 없으면 1번 씀 (`CLOUD_SAVE_DEBOUNCE_MS`) — 임의로 정한 값
   - 계속 바뀌어도 **최소 30초 간격** (`CLOUD_SAVE_MIN_GAP_MS`) — 임의로 정한 값
   - **바로 씀**: 경기 끝(보상 받은 뒤) · 선수팩 · 상자 개봉 · 상점 구매 · 강화 · 한계 돌파 · 로그아웃 · 탭을 닫거나 다른 탭으로 갈 때(`visibilitychange`)
   - 경기 중에는 안 씀 (경기 끝에 한 번)
3. 읽기는 **로그인할 때 1번**만 (그 뒤엔 브라우저 사본을 씀).

예상 사용량(한 사람이 하루 2시간 플레이): 쓰기 약 60~150번 · 읽기 약 2~5번.

### 2-3. 무료(Spark) 요금제로 충분한가

| Firestore Spark 무료 한도 (하루) | 한 사람 하루 사용(예상) | 하루에 버틸 수 있는 사람 수 |
|---|---|---|
| 쓰기 20,000번 | 60~150번 | **약 130~330명** |
| 읽기 50,000번 | 2~5번 | 1만 명 이상 |
| 저장 공간 1GiB | 계정당 7~40KB | 2만 명 이상 |

- 친구 · 반 친구들이 쓰는 정도(수십 명)면 **충분**해요. 한도를 넘으면 그날은 서버 저장이 막히고(다음 날 풀림) 게임은 브라우저 사본으로 계속 됨 — 돈이 나가지 않음(Spark는 카드 등록이 없어서 자동 결제 안 됨).
- 이메일/비밀번호 로그인 자체는 무료. 비밀번호 재설정 메일은 하루 보낼 수 있는 수에 한도가 있음(정확한 수는 Firebase 콘솔 → Authentication → 사용량 · 설정에서 확인).
- 한도의 정확한 숫자는 Firebase가 바꿀 수 있어서, 만들 때 콘솔의 「사용량」에서 한 번 더 확인할게요.

---

## 3. 인터넷이 없을 때 · 처음 실행할 때

| 상황 | 동작 |
|---|---|
| 처음 실행 + 인터넷 없음 | Firebase를 못 불러옴 → 로그인 화면에 "인터넷에 연결되지 않았어요" + **「오프라인으로 계속」**(이 브라우저에 예전 계정 데이터가 있으면 그걸로, 없으면 오프라인 구단을 새로 만듦) |
| 로그인한 뒤 플레이 중 인터넷이 끊김 | 계속 플레이 (브라우저 사본에 저장) · 홈 위에 작은 표시 「☁ 오프라인 — 나중에 저장됨」 |
| 인터넷이 다시 연결됨 | 모아 둔 변경을 서버에 1번 씀 → 표시 「☁ 저장됨」 |
| 로그인할 때 서버 데이터와 브라우저 사본이 다름 | `rev`(저장 번호)와 `updatedAt`을 비교해 **더 최근 것**을 씀. 둘 다 바뀌었으면(다른 컴퓨터에서도 플레이) 창을 띄워 고르게 함: "이 컴퓨터 데이터(코인 N · 카드 N장 · 마지막 저장 시각)" / "서버 데이터(…)" |
| 다른 컴퓨터에서 동시에 열기 | 저장할 때 서버 `rev`가 내가 알던 것보다 크면(다른 곳에서 저장함) 덮어쓰지 않고 위의 고르기 창 |

- Firestore 자체 오프라인 저장소(`persistentLocalCache`)는 **안 씀** — 이미 localStorage 사본이 있고, 두 곳에 사본이 생기면 헷갈려서.
- Firebase 라이브러리를 못 받으면(인터넷 없음 · CDN 막힘) 게임은 **지금과 똑같이 로컬 계정 방식**으로 동작(아래 6절).

---

## 4. 이 브라우저의 로컬 계정을 Firebase로 옮기기

1. Firebase로 **처음 로그인(또는 회원가입)** 했을 때, 서버에 내 구단이 아직 없고 이 브라우저에 예전 로컬 계정(`apexFootball.accounts.v1`)이 있으면 창을 띄움:
   > "이 브라우저에 예전 계정이 있어요. 가져올까요?"
   > [계정 목록: 아이디 · 구단 이름 · 코인 · 카드 수] → 하나 고르고 **예전 비밀번호 확인**(지금 해시로 맞는지 봄 — 다른 사람 계정을 가져가지 않게) → [가져오기] / [새로 시작]
2. 가져오면 그 `setup`을 그대로 서버 `users/{uid}.setup`에 씀 (`rev: 1`).
3. 가져온 로컬 계정에는 `migratedTo: uid` 표시 → 다음부터 다시 묻지 않음(로컬 데이터는 지우지 않고 남겨 둠 — 혹시 모를 때를 위해).
4. 로컬 계정 1개는 Firebase 계정 1개로만 옮길 수 있음.

---

## 5. Firestore 보안 규칙 (전체)

각 사용자는 **자기 문서만** 읽고 쓸 수 있어요. 다른 사람 문서 · 목록 보기는 모두 막음.

```js
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    // 내 구단 문서: users/{내 uid}
    match /users/{uid} {
      allow get: if isMe(uid);
      allow list: if false;                       // 다른 사람 목록 보기 금지
      allow create: if isMe(uid) && validDoc() && request.resource.data.rev == 1;
      allow update: if isMe(uid) && validDoc()
                    && request.resource.data.rev == resource.data.rev + 1   // 저장 번호는 1씩만
                    && coinsSane();
      allow delete: if false;                     // 게임 안에서 삭제 없음 (계정 삭제는 콘솔에서)
    }

    // 그 밖의 모든 곳은 금지
    match /{document=**} {
      allow read, write: if false;
    }

    function isMe(uid) {
      return request.auth != null && request.auth.uid == uid;
    }
    function validDoc() {
      let d = request.resource.data;
      return d.keys().hasOnly(['nick', 'schema', 'rev', 'updatedAt', 'setup'])
          && d.nick is string && d.nick.size() >= 1 && d.nick.size() <= 20
          && d.schema is int
          && d.rev is int
          && d.updatedAt == request.time                 // 시각은 서버 시각만
          && d.setup is map
          && (!('coins' in d.setup) || (d.setup.coins is int && d.setup.coins >= 0 && d.setup.coins <= 2000000000))
          && (!('scoins' in d.setup) || (d.setup.scoins is int && d.setup.scoins >= 0 && d.setup.scoins <= 100000000));
    }
    // 한 번 저장할 때 코인이 너무 많이 늘면 거부 (치트를 조금 어렵게 — 아래 7절)
    function coinsSane() {
      let a = resource.data.setup;
      let b = request.resource.data.setup;
      return (b.get('coins', 0) - a.get('coins', 0)) <= 3000000
          && (b.get('scoins', 0) - a.get('scoins', 0)) <= 2000;
    }
  }
}
```

- 숫자 한도(코인 20억 · S코인 1억 · 한 번 저장에 코인 +300만 · S코인 +2,000)는 **임의로 정한 값** — 지금 게임 보상(리그 우승 · APL 배율 ×4 등)보다 넉넉하게 잡음. 개발자 모드(M 7번 = 코인 1,000만)는 이 규칙에 걸리므로 **Firebase 계정에서는 개발자 모드를 끄거나**, 개발자 모드 지급만 여러 번에 나눠 저장해야 함 → 어떻게 할지 정해 주세요(추천: Firebase 로그인 중엔 개발자 모드 끔, 오프라인 · 로컬에서만).
- 규칙은 Firebase 콘솔 → Firestore → 규칙 탭에 붙여 넣고 「게시」. 저장소에도 `firestore.rules` 파일로 같이 둘게요.

---

## 6. Firebase 라이브러리 불러오기 (빌드 도구 없이)

지금 three.js처럼 **CDN의 ES 모듈**을 바로 불러와요. 설치 · 빌드 없음.

```js
// js/firebase.js (새 파일 · main.js가 import) — 버전 번호는 만들 때 최신으로 고정
const FB_VER = '11.x.x';
const FB_URL = `https://www.gstatic.com/firebasejs/${FB_VER}/`;
let FB = null; // 못 불러오면 null → 예전 로컬 계정 방식
try {
  const [{ initializeApp }, auth, store] = await Promise.all([
    import(FB_URL + 'firebase-app.js'),
    import(FB_URL + 'firebase-auth.js'),
    import(FB_URL + 'firebase-firestore.js'),
  ]);
  const app = initializeApp(FIREBASE_CONFIG);      // 콘솔의 firebaseConfig 그대로
  FB = { auth: auth.getAuth(app), db: store.getFirestore(app), ...auth, ...store };
} catch (e) { FB = null; }
```

- main.js가 지금처럼 글꼴 · 선수 파일과 함께 기다렸다가 `APEX_BOOT.FB`로 게임에 넘김 — 최대 **4초**(`FB_LOAD_TIMEOUT_MS`, 임의로 정한 값) 넘으면 기다리지 않고 오프라인으로 시작.
- 받는 크기: 약 200~300KB(처음 한 번, 그 뒤엔 브라우저 캐시).
- **인터넷이 없으면**: three.js도 CDN이라 지금도 게임 자체가 안 열림(이건 원래 그래요). 인터넷은 되는데 Firebase만 막히면 → 로컬 계정 방식으로 그대로 플레이.
- `firebaseConfig`(apiKey 등)는 **비밀이 아님** — 웹 앱에 그대로 들어가는 공개 값이고, 실제 보호는 5절 보안 규칙이 함. 그래서 `js/firebase.js` 맨 위 상수 `FIREBASE_CONFIG`에 그대로 넣어요.
  ※ 보내 주신 메시지에는 `firebaseConfig: [여기에 붙여넣기]`로 **비어 있었어요** — 만들 때 콘솔(프로젝트 설정 → 내 앱 → SDK 설정 및 구성 → 구성)의 값을 붙여 주세요.
- 승인된 도메인: `jseohyeon0121.github.io`(준비됨) + 시험용 `localhost`(기본으로 들어 있음).

---

## 7. 코인 치트는 어디까지 막을 수 있나 (솔직하게)

이 게임은 **모든 계산을 브라우저에서** 해요(경기 결과 · 보상 · 선수팩 뽑기). 그래서:

| 막을 수 있음 | 막을 수 없음 |
|---|---|
| 다른 사람 구단을 읽거나 고치기 (보안 규칙) | 내 브라우저에서 개발자 도구로 `userSetup.coins = 999999`처럼 바꾼 뒤 조금씩 저장하기 |
| 코인이 음수 · 엄청 큰 값 · 한 번에 너무 많이 늘기 (5절 `coinsSane`) | 선수팩 결과를 원하는 선수로 바꾸기 (뽑기를 브라우저가 하므로) |
| 저장 번호를 건너뛰거나 시각을 속이기 | 경기 결과를 바꾸기 |
| 비밀번호 훔쳐보기 (Firebase가 관리, 게임은 비밀번호를 모름) | |

- **완전히 막으려면** 보상 · 뽑기를 서버(Cloud Functions)에서 해야 하는데, Cloud Functions는 **유료(Blaze) 요금제**가 필요해요 → 이번 설계에서는 **하지 않음**.
- 지금 수준(친구들끼리 · 랭킹 없음)에선 "남의 데이터 보호 + 말도 안 되는 값 거부"로 충분하다고 봐요. 나중에 랭킹 · 실시간 매치를 만들면 그때 서버 검사를 다시 생각해야 해요.

---

## 8. 지금 코드에서 바뀌는 곳 (만들 때)

| 파일 | 바뀌는 것 |
|---|---|
| `js/firebase.js` (새) | 라이브러리 불러오기 · `FIREBASE_CONFIG` · 로그인/가입/로그아웃/재설정 · 서버 저장(모아 쓰기) · 불러오기 · 충돌 고르기 |
| `main.js` | `firebase.js`를 기다려 `APEX_BOOT.FB`에 담음 (못 받으면 null) |
| `js/05_account.js` | `saveSetup()` 끝에 "서버 저장 예약" 한 줄 · 로그인 상태에 따라 로컬/서버 고르기 · 옮기기(4절) |
| `js/21_intro_club.js` · `index.html` · `style.css` | 로그인 화면(이메일 · 비밀번호 · 회원가입 · 비밀번호 찾기 · 오프라인으로 계속) · 저장 상태 표시 · 고르기 창 |
| `js/26_start.js` | 로그인 버튼 연결 |
| `firestore.rules` (새) | 5절 규칙 (콘솔에 붙여 넣을 원본) |

- `ACCOUNT_RESET_V`(모든 계정 초기화)는 **브라우저 사본에만** 적용 — 서버 데이터를 한꺼번에 지우려면 콘솔에서 따로 해야 함(만들 때 같이 정리).
- 설정(`apexFootball.settings.v2` 볼륨 · 키 배치)은 그대로 브라우저에만.

---

## 9. 정해 주셔야 할 것

1. 저장 간격: 변경 뒤 8초 모아서 · 최소 30초 간격 · 중요한 순간은 바로 — 이대로 괜찮은지
2. 개발자 모드(M 7번): Firebase 로그인 중에는 **끔**(추천) / 그대로 둠(규칙의 코인 한도를 더 크게)
3. 닉네임: 회원가입 때 받음(추천) / 이메일 앞부분을 자동으로
4. 이메일 인증 메일: 안 넣음(지금 설계) / 넣음
5. 두 곳 데이터가 다를 때 고르기 창(지금 설계) / 항상 서버 우선
6. `firebaseConfig` 값 붙여 주기

### 임의로 정한 값 (이 설계 안)
- 서버 저장 모으기 8초(`CLOUD_SAVE_DEBOUNCE_MS`) · 최소 간격 30초(`CLOUD_SAVE_MIN_GAP_MS`) · Firebase 불러오기 최대 4초(`FB_LOAD_TIMEOUT_MS`)
- 보안 규칙 숫자: 코인 최대 20억 · S코인 최대 1억 · 한 번 저장에 코인 +300만 · S코인 +2,000 · 닉네임 1~20자
