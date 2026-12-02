# Bird Buffet (새들의 뷔페)

귀여운 새 캐릭터로 60초 동안 먹이를 가장 많이 먹는 실시간 멀티플레이 웹 게임입니다. (2~8명, PC/모바일)

- Frontend: React + Vite + SVG + CSS
- Backend: Node.js + Express + Socket.IO (서버 메모리에서 게임 상태 관리, DB 없음)

## 로컬 실행

Node.js 20 이상이 필요합니다.

```bash
npm install

# 개발 모드: 서버(3001)와 Vite(5173)를 함께 실행
npm run dev
# → http://localhost:5173
```

프론트와 백엔드를 따로 실행하려면:

```bash
npm run dev:server   # 게임 서버 (PORT 환경변수, 기본 3001)
npm run dev:client   # Vite 개발 서버 (/socket.io 요청을 게임 서버로 프록시)
```

서버를 다른 포트로 띄웠다면 `SERVER_PORT=4000 npm run dev:client` 처럼 알려 주세요.

### 휴대폰으로 함께 테스트하기

`npm run dev`는 같은 와이파이의 다른 기기에서도 접속할 수 있도록 열려 있습니다.
터미널에 표시되는 `Network:` 주소(예: `http://192.168.0.10:5173`)를 휴대폰 브라우저에서 열고,
PC에서 만든 방의 **초대 링크 복사** 또는 방 코드로 입장하세요.

### 프로덕션 방식으로 실행

```bash
npm run build   # client → dist/
npm start       # Express가 dist를 서빙하고 같은 포트에서 Socket.IO도 실행 (PORT 지원)
```

## 테스트

```bash
npm test
```

방 생성/입장, 최대 인원, 게임 시작·종료, 동시 이동, 맵 경계, 먹이 획득과 중복 획득 방지,
크기·속도 변화, 순위·칭호, 연결 해제, 터치 조이스틱 입력, 그리고 실제 Socket.IO 연결을 통한
멀티플레이 통합 테스트가 포함되어 있습니다.

## Render 배포

하나의 Web Service로 배포합니다. (`render.yaml` 블루프린트 포함)

1. GitHub에 저장소를 올립니다.
2. Render에서 **New → Blueprint**로 저장소를 연결하거나, **New → Web Service**에서 직접 설정합니다.
   - Build Command: `npm install && npm run build`
   - Start Command: `npm start`
   - Health Check Path: `/healthz`
3. `PORT`는 Render가 주입하므로 따로 설정하지 않아도 됩니다.

프로덕션에서는 페이지와 Socket.IO가 같은 Origin을 쓰므로 별도의 서버 주소 설정이 필요 없습니다.
Vite는 빌드에 필요해서 `dependencies`에 들어 있습니다.

> 무료 플랜은 한동안 접속이 없으면 서버가 잠들고, 재시작되면 메모리의 방이 모두 사라집니다.

## 조작법

- PC: 방향키 또는 WASD
- 모바일: 화면 아래쪽을 누르고 끌면 나타나는 가상 조이스틱
- PC와 모바일 사용자가 같은 방에서 함께 플레이할 수 있습니다.

## 게임 규칙 요약

- 먹이에 닿으면 자동으로 먹고 1점, 먹을수록 몸집이 커지고 느려집니다. (속도에는 최솟값이 있습니다.)
- 게임 중 먹이가 계속 생기고, 두 차례 "보너스 먹이" 이벤트가 3초 전 알림과 함께 쏟아집니다.
  위치는 모든 플레이어와의 거리 차이가 작은 곳으로 골라 한 명에게만 유리하지 않게 합니다.
- 플레이어끼리 부딪히거나 먹이를 빼앗을 수 없습니다.
- 동점은 공동 순위입니다. 칭호: 1위 오늘의 먹짱 / 2위 뷔페 단골 / 3위 야무진 한입 / 최하위(4위 이하) 소식좌.
  4~7위에는 순위별로 다른 칭호가 붙어 서로 겹치지 않습니다.
- 게임이 시작된 뒤에는 새로 입장할 수 없습니다. 게임 중 나간 사람은 결과에서 빠지며,
  방장이 나가면 다음 사람이 방장이 됩니다.

## 구조

```
shared/        서버·클라이언트 공용 상수 (맵 크기, 캐릭터, 규칙 수치)
server/        Express + Socket.IO
  game/        Room(게임 로직), RoomManager(방 관리), rules(순수 규칙 함수)
  app.js       소켓 핸들러와 게임 루프(약 60Hz 시뮬레이션, 20Hz 방송)
client/        React 앱
  src/game/    SVG 캐릭터/먹이, 렌더러(React 밖에서 DOM 직접 갱신), 입력 처리
  src/components/ 화면들
tests/         node:test 기반 테스트
```

서버가 게임 상태(위치, 먹이, 점수, 타이머)의 단일 진실 공급원이며, 클라이언트는 이동 방향만 보냅니다.
