// Keyboard and mouse input. The game listens on the window so the canvas never
// needs focus; every action is also available as a click, for mouse players.

/** Actions the game understands. */
export const ACTIONS = ['jump', 'slide', 'dash', 'start', 'restart', 'pause', 'mute'];

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.pressed = new Set();
    this.queue = [];
    this.onAction = null;
    this.onPoint = null;

    window.addEventListener('keydown', (event) => {
      if (event.repeat) return;
      const action = Input.keyToAction(event.code);
      if (action) {
        event.preventDefault();
        this.queue.push(action);
        if (this.onAction) this.onAction(action);
      }
    });

    canvas.addEventListener('pointerdown', (event) => {
      const rect = canvas.getBoundingClientRect();
      const x = ((event.clientX - rect.left) / rect.width) * 1280;
      const y = ((event.clientY - rect.top) / rect.height) * 720;
      if (this.onPoint) this.onPoint(x, y);
    });
  }

  static keyToAction(code) {
    switch (code) {
      case 'Space':
      case 'ArrowUp':
      case 'KeyW':
        return 'jump';
      case 'ArrowDown':
      case 'KeyS':
        return 'slide';
      case 'ShiftLeft':
      case 'ShiftRight':
      case 'KeyX':
        return 'dash';
      case 'Enter':
        return 'start';
      case 'KeyR':
        return 'restart';
      case 'KeyP':
      case 'Escape':
        return 'pause';
      case 'KeyM':
        return 'mute';
      default:
        return null;
    }
  }

  /** Actions queued since the last frame; drains the queue. */
  drain() {
    const actions = this.queue;
    this.queue = [];
    return actions;
  }
}
