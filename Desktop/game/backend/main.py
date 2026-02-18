from __future__ import annotations

import uuid
from dataclasses import dataclass
from random import randint
from typing import Dict

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel


ELEMENTS = ("water", "fire", "wind", "electric", "earth")
ELEMENT_NAMES = {
    "water": "물",
    "fire": "불",
    "wind": "바람",
    "electric": "전기",
    "earth": "땅",
}
MAX_LEVEL = 15
BASE_SUCCESS_RATE = 100
EARLY_SUCCESS_DROP_PER_LEVEL = 5
HARD_MODE_START_LEVEL = 10
HARD_MODE_SUCCESS_DROP_PER_LEVEL = 9

app = FastAPI(title="Elemental Sword Enhancement Game")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@dataclass
class GameState:
    levels: Dict[str, int]


class EnhanceRequest(BaseModel):
    game_id: str
    element: str


games: Dict[str, GameState] = {}


def new_levels() -> Dict[str, int]:
    return {element: 0 for element in ELEMENTS}


def get_success_rate(current_level: int) -> int:
    if current_level < HARD_MODE_START_LEVEL:
        return max(0, BASE_SUCCESS_RATE - (current_level * EARLY_SUCCESS_DROP_PER_LEVEL))

    hard_mode_base = BASE_SUCCESS_RATE - (HARD_MODE_START_LEVEL * EARLY_SUCCESS_DROP_PER_LEVEL)
    hard_mode_penalty = (current_level - HARD_MODE_START_LEVEL) * HARD_MODE_SUCCESS_DROP_PER_LEVEL
    return max(0, hard_mode_base - hard_mode_penalty)


def get_game_or_404(game_id: str) -> GameState:
    state = games.get(game_id)
    if not state:
        raise HTTPException(status_code=404, detail="게임을 찾을 수 없습니다. 새 게임을 시작하세요.")
    return state


def build_progress(state: GameState) -> dict:
    completed_count = sum(1 for level in state.levels.values() if level >= MAX_LEVEL)
    return {
        "levels": state.levels,
        "next_success_rates": {
            element: (0 if level >= MAX_LEVEL else get_success_rate(level))
            for element, level in state.levels.items()
        },
        "completed_elements": completed_count,
        "all_completed": completed_count == len(ELEMENTS),
    }


@app.post("/api/new-game")
def new_game() -> dict:
    game_id = str(uuid.uuid4())
    games[game_id] = GameState(levels=new_levels())
    return {
        "game_id": game_id,
        "message": "원소 검 강화 게임 시작! 각 원소를 +15까지 강화하세요.",
        **build_progress(games[game_id]),
    }


@app.get("/api/state/{game_id}")
def get_state(game_id: str) -> dict:
    state = get_game_or_404(game_id)
    return {"game_id": game_id, **build_progress(state)}


@app.post("/api/enhance")
def enhance(payload: EnhanceRequest) -> dict:
    state = get_game_or_404(payload.game_id)
    element = payload.element.strip().lower()

    if element not in ELEMENTS:
        raise HTTPException(status_code=400, detail="존재하지 않는 원소입니다.")

    current_level = state.levels[element]
    if current_level >= MAX_LEVEL:
        return {
            "result": "max",
            "element": element,
            "element_name": ELEMENT_NAMES[element],
            "message": f"{ELEMENT_NAMES[element]} 원소는 이미 +{MAX_LEVEL} 입니다.",
            "success_rate": 0,
            "roll": None,
            **build_progress(state),
        }

    success_rate = get_success_rate(current_level)
    roll = randint(1, 100)
    is_success = roll <= success_rate

    if is_success:
        state.levels[element] += 1
        new_level = state.levels[element]
        message = (
            f"[성공] {ELEMENT_NAMES[element]} 강화 성공! "
            f"+{new_level} 달성 (확률 {success_rate}%, 주사위 {roll})"
        )
    else:
        state.levels[element] = 0
        new_level = 0
        message = (
            f"[실패] {ELEMENT_NAMES[element]} 강화 터짐! "
            f"+0으로 초기화 (확률 {success_rate}%, 주사위 {roll})"
        )

    return {
        "result": "success" if is_success else "fail",
        "element": element,
        "element_name": ELEMENT_NAMES[element],
        "new_level": new_level,
        "success_rate": success_rate,
        "roll": roll,
        "message": message,
        **build_progress(state),
    }


app.mount("/", StaticFiles(directory="static", html=True), name="static")
