# Simple Fullstack Web Game

Python(FastAPI) 백엔드와 JavaScript 프론트엔드로 만든 원소 검 강화 게임입니다.

## 1) 설치

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

## 2) 실행

```bash
uvicorn backend.main:app --reload
```

브라우저에서 아래 주소를 열면 됩니다.

- http://127.0.0.1:8000

## 오디오 기능

- 강화 성공 시: 원소별(물/불/바람/전기/땅) 톤이 다른 효과음 재생
- 강화 실패 시: 터지는 느낌의 실패 효과음 재생
- 배경음악(BGM): 브라우저 내장 합성(Web Audio API)으로 루프 재생
- 오디오 컨트롤: `BGM ON/OFF`, `효과음 ON/OFF`, `볼륨 슬라이더`

참고:
- 브라우저 자동재생 제한 때문에 첫 클릭(예: `새 게임 시작`) 이후 소리가 활성화됩니다.

## API 구조

- `POST /api/new-game`: 게임 시작 (game_id 발급)
- `GET /api/state/{game_id}`: 현재 강화 상태 조회
- `POST /api/enhance`: 원소 강화 시도

## 학습 포인트 (풀스택 흐름)

- 프론트가 `fetch`로 백엔드 API를 호출
- 백엔드가 게임 상태(원소별 강화 단계)를 메모리에 저장 후 응답
- 강화 단계가 오를수록 성공 확률이 감소
- `+0 ~ +9`: 단계당 5% 감소, `+10 ~ +14`: 단계당 9% 감소
- 강화 실패 시 해당 원소 강화 단계는 유지
- 원소 5종(물/불/바람/전기/땅)을 각각 +15까지 달성
- FastAPI가 정적 파일(`static`)과 API를 함께 서빙
# game_s
