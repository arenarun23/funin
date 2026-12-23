# funin — 과일 썰기

AIEDU 허브(`arenarun23/aiedu`)의 하위 앱. 허브 주소 `/funin/`. 허브 첫 화면에는 카드가 없고(`apps.json` 의 `hidden`), 놀이터 게임 모음(`arenarun23/game` 의 `js/games/fruit.js`) 카드로 들어온다. 게임 설명과 조절 값은 `README.md`.

지킬 규칙
- 정적 파일·**상대경로만**. 빌드 단계·외부 호스트 호출 금지(허브 CSP 가 막는다). 원본 상용 앱의 그림·소리·이름·코드를 가져오지 않는다.
- 복귀 아이콘 `a.aiedu-home`(왼쪽 위 44px)을 지우거나 옮기지 않고, 그 자리(52×52)에 다른 것을 두지 않는다.
- 모든 화면이 스크롤 없이 한 화면에 맞고, 단추는 44px 이상.
- `aieduLog` 에는 시작·완료 태그만 보낸다. 아이가 한 입력·점수는 보내지 않는다.
- 새 3D 물체는 `mold` 로 견본을 만들어 복제하고 `place` 로 놓는다(메모리 누적·파고듦 방지).
- Deploy Hook 주소·Secret 값은 파일·커밋·로그에 쓰지 않는다.

고친 뒤
1. `NODE_PATH=$(npm root -g) node .github/tests/run.js` (Playwright 필요, 약 1분) 가 모두 통과하는지 본다. 소리·촉감·기기 속도는 이 시험으로 알 수 없다.
2. `main` 에 올리면 Vercel 이 배포한다. 허브는 `HUB_DEPLOY_HOOK` Secret 이 있으면 바로, 없으면 허브의 `sync-apps` 가 몇 분 안에 반영한다. 허브 `apps.json` 의 `sha` 로 확인한다.
