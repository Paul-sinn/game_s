const ELEMENT_LABELS = {
  water: '물',
  fire: '불',
  wind: '바람',
  electric: '전기',
  earth: '땅'
};

const AUDIO = {
  ctx: null,
  masterGain: null,
  sfxGain: null,
  bgmGain: null,
  bgmTimer: null,
  bgmStep: 0,
  noiseBuffer: null,
  bgmEnabled: true,
  sfxEnabled: true,

  ensureContext() {
    if (this.ctx) {
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      return;
    }

    this.ctx = new AudioCtx();

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.7;
    this.masterGain.connect(this.ctx.destination);

    this.bgmGain = this.ctx.createGain();
    this.bgmGain.gain.value = 0.12;
    this.bgmGain.connect(this.masterGain);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 0.75;
    this.sfxGain.connect(this.masterGain);

    this.noiseBuffer = this.createNoiseBuffer(1.0);

    if (this.bgmEnabled) {
      this.startBgm();
    }
  },

  async resumeFromGesture() {
    this.ensureContext();
    if (!this.ctx) {
      return;
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    if (this.bgmEnabled && !this.bgmTimer) {
      this.startBgm();
    }
  },

  setVolume(value01) {
    this.ensureContext();
    if (!this.masterGain || !this.ctx) {
      return;
    }

    const vol = Math.max(0, Math.min(1, value01));
    this.masterGain.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.02);
  },

  setSfxEnabled(enabled) {
    this.sfxEnabled = enabled;
  },

  setBgmEnabled(enabled) {
    this.bgmEnabled = enabled;
    if (!this.ctx) {
      return;
    }

    if (enabled) {
      this.startBgm();
    } else {
      this.stopBgm();
    }
  },

  createNoiseBuffer(seconds) {
    if (!this.ctx) {
      return null;
    }

    const size = Math.floor(this.ctx.sampleRate * seconds);
    const buffer = this.ctx.createBuffer(1, size, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < size; i += 1) {
      data[i] = (Math.random() * 2 - 1) * 0.9;
    }
    return buffer;
  },

  playTone({ start, duration, fromFreq, toFreq, type, amp, target }) {
    if (!this.ctx) {
      return;
    }

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, fromFreq), start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, toFreq), start + duration);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, amp), start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    gain.connect(target || this.sfxGain);

    osc.start(start);
    osc.stop(start + duration + 0.04);
  },

  playEnhanceSuccess(element, level) {
    if (!this.sfxEnabled) {
      return;
    }

    this.ensureContext();
    if (!this.ctx) {
      return;
    }

    const now = this.ctx.currentTime;
    const levelScale = Math.max(1, Math.min(15, level || 1)) / 15;
    const baseByElement = {
      water: { freq: 380, type: 'sine' },
      fire: { freq: 260, type: 'sawtooth' },
      wind: { freq: 500, type: 'triangle' },
      electric: { freq: 620, type: 'square' },
      earth: { freq: 200, type: 'triangle' }
    };
    const profile = baseByElement[element] || { freq: 420, type: 'sine' };

    const firstDur = 0.16 + levelScale * 0.2;
    const secondDur = 0.14 + levelScale * 0.16;

    this.playTone({
      start: now,
      duration: firstDur,
      fromFreq: profile.freq,
      toFreq: profile.freq * (1.24 + levelScale * 0.4),
      type: profile.type,
      amp: 0.07 + levelScale * 0.04
    });

    this.playTone({
      start: now + 0.06,
      duration: secondDur,
      fromFreq: profile.freq * 1.4,
      toFreq: profile.freq * (2.0 + levelScale * 0.4),
      type: 'sine',
      amp: 0.06 + levelScale * 0.04
    });

    if (level >= 10) {
      this.playTone({
        start: now + 0.1,
        duration: 0.12,
        fromFreq: profile.freq * 2.5,
        toFreq: profile.freq * 3.1,
        type: 'triangle',
        amp: 0.05
      });
    }
  },

  playEnhanceFail(level) {
    if (!this.sfxEnabled) {
      return;
    }

    this.ensureContext();
    if (!this.ctx || !this.noiseBuffer) {
      return;
    }

    const now = this.ctx.currentTime;
    const safeLevel = Math.max(0, Math.min(15, level || 0));

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900 + safeLevel * 20, now);
    filter.frequency.exponentialRampToValueAtTime(150, now + 0.32);
    filter.Q.value = 0.9;

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.11, now + 0.015);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.sfxGain);

    noise.start(now);
    noise.stop(now + 0.36);

    this.playTone({
      start: now,
      duration: 0.34,
      fromFreq: 180 + safeLevel * 6,
      toFreq: 44,
      type: 'sawtooth',
      amp: 0.08
    });

    this.playTone({
      start: now + 0.02,
      duration: 0.2,
      fromFreq: 100,
      toFreq: 58,
      type: 'sine',
      amp: 0.06
    });
  },

  scheduleBgmStep() {
    if (!this.ctx || !this.bgmEnabled) {
      return;
    }

    const rootCycle = [130.81, 146.83, 164.81, 146.83];
    const melodyRatio = [1.0, 1.2, 1.34, 1.5, 1.34, 1.2, 1.68, 1.5];
    const step = this.bgmStep;
    const root = rootCycle[step % rootCycle.length];
    const ratio = melodyRatio[step % melodyRatio.length];
    const start = this.ctx.currentTime + 0.04;

    this.playTone({
      start,
      duration: 0.55,
      fromFreq: root,
      toFreq: root * 1.01,
      type: 'triangle',
      amp: 0.04,
      target: this.bgmGain
    });

    this.playTone({
      start: start + 0.04,
      duration: 0.22,
      fromFreq: root * 2.0 * ratio,
      toFreq: root * 2.02 * ratio,
      type: 'sine',
      amp: 0.03,
      target: this.bgmGain
    });

    if (step % 2 === 0) {
      this.playTone({
        start,
        duration: 0.1,
        fromFreq: root * 0.75,
        toFreq: root * 0.65,
        type: 'square',
        amp: 0.025,
        target: this.bgmGain
      });
    }

    this.bgmStep += 1;
  },

  startBgm() {
    if (!this.ctx || this.bgmTimer) {
      return;
    }

    this.scheduleBgmStep();
    this.bgmTimer = window.setInterval(() => {
      this.scheduleBgmStep();
    }, 520);
  },

  stopBgm() {
    if (!this.bgmTimer) {
      return;
    }

    window.clearInterval(this.bgmTimer);
    this.bgmTimer = null;
  }
};

let gameId = null;
let selectedElement = 'water';
let currentLevels = {
  water: 0,
  fire: 0,
  wind: 0,
  electric: 0,
  earth: 0
};

const newGameBtn = document.getElementById('newGameBtn');
const messageEl = document.getElementById('message');
const statusEl = document.getElementById('status');
const rateHintEl = document.getElementById('rateHint');
const elementButtons = document.querySelectorAll('.element-btn');
const logList = document.getElementById('logList');
const toggleBgmBtn = document.getElementById('toggleBgmBtn');
const toggleSfxBtn = document.getElementById('toggleSfxBtn');
const volumeSlider = document.getElementById('volumeSlider');
const volumeLabel = document.getElementById('volumeLabel');
const swordPreviewEl = document.getElementById('swordPreview');
const previewLabelEl = document.getElementById('previewLabel');

function getSwordImagePath(element, level) {
  return `/images/swords/${element}/lv${level}.svg`;
}

function updatePreview() {
  const level = currentLevels[selectedElement] ?? 0;
  swordPreviewEl.src = getSwordImagePath(selectedElement, level);
  swordPreviewEl.alt = `${ELEMENT_LABELS[selectedElement]} 원소 검 +${level}`;
  previewLabelEl.textContent = `현재 검: ${ELEMENT_LABELS[selectedElement]} +${level}`;
}

function prependLog(text) {
  const li = document.createElement('li');
  li.textContent = text;
  logList.prepend(li);
}

function renderLevels(levels) {
  elementButtons.forEach((btn) => {
    const element = btn.dataset.element;
    const level = levels[element] ?? 0;
    const imageEl = btn.querySelector('img');
    const labelEl = btn.querySelector('.element-label');
    if (imageEl) {
      imageEl.src = getSwordImagePath(element, level);
      imageEl.alt = `${ELEMENT_LABELS[element]} 원소 검 +${level}`;
    }
    if (labelEl) {
      labelEl.textContent = `${ELEMENT_LABELS[element]} +${level}`;
    }
    btn.disabled = level >= 15;
    btn.classList.toggle('selected', element === selectedElement);
  });
}

function renderProgress(data) {
  currentLevels = { ...data.levels };
  renderLevels(data.levels);
  statusEl.textContent = `완료 원소: ${data.completed_elements} / 5`;
  const selectedRate = data.next_success_rates?.[selectedElement] ?? 0;
  rateHintEl.textContent = `현재 강화 확률: ${ELEMENT_LABELS[selectedElement]} ${selectedRate}%`;
  updatePreview();
  if (data.all_completed) {
    messageEl.textContent = '축하합니다! 모든 원소를 +15 달성했습니다.';
  }
}

function renderAudioButtons() {
  toggleBgmBtn.textContent = `BGM: ${AUDIO.bgmEnabled ? 'ON' : 'OFF'}`;
  toggleSfxBtn.textContent = `효과음: ${AUDIO.sfxEnabled ? 'ON' : 'OFF'}`;
}

async function newGame() {
  await AUDIO.resumeFromGesture();

  const res = await fetch('/api/new-game', { method: 'POST' });
  if (!res.ok) {
    messageEl.textContent = '게임 시작 실패';
    return;
  }

  const data = await res.json();
  gameId = data.game_id;
  selectedElement = 'water';
  logList.innerHTML = '';
  messageEl.textContent = data.message;
  renderProgress(data);
}

async function enhanceElement(element) {
  await AUDIO.resumeFromGesture();

  if (!gameId) {
    messageEl.textContent = '먼저 새 게임을 시작하세요.';
    return;
  }
  selectedElement = element;

  const res = await fetch('/api/enhance', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ game_id: gameId, element })
  });

  const data = await res.json();
  if (!res.ok) {
    messageEl.textContent = data.detail || '강화 요청 실패';
    return;
  }

  messageEl.textContent = data.message;
  if (data.result === 'max') {
    rateHintEl.textContent = `현재 강화 확률: ${data.element_name}은 이미 +15`;
  } else {
    rateHintEl.textContent = `이번 강화 확률 ${data.success_rate}% (주사위 ${data.roll})`;
  }

  if (data.result === 'success') {
    AUDIO.playEnhanceSuccess(data.element, data.new_level);
  } else if (data.result === 'fail') {
    AUDIO.playEnhanceFail(data.new_level);
  }

  prependLog(data.message);
  renderProgress(data);
}

newGameBtn.addEventListener('click', newGame);
elementButtons.forEach((btn) => {
  btn.addEventListener('click', () => enhanceElement(btn.dataset.element));
});

toggleBgmBtn.addEventListener('click', async () => {
  await AUDIO.resumeFromGesture();
  AUDIO.setBgmEnabled(!AUDIO.bgmEnabled);
  renderAudioButtons();
});

toggleSfxBtn.addEventListener('click', async () => {
  await AUDIO.resumeFromGesture();
  AUDIO.setSfxEnabled(!AUDIO.sfxEnabled);
  renderAudioButtons();
});

volumeSlider.addEventListener('input', () => {
  const value = Number(volumeSlider.value);
  volumeLabel.textContent = `${value}%`;
  AUDIO.setVolume(value / 100);
});

volumeLabel.textContent = `${volumeSlider.value}%`;
renderAudioButtons();
