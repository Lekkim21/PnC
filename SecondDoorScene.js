import Phaser from "phaser";

const TARGET_PATTERN = [1, 0, 1, 1];

export class SecondDoorScene extends Phaser.Scene {
  constructor() {
    super("SecondDoorScene");
    this._rpcRegistered = false;
    this.sharedState = null;
    this.role = "puzzle";
    this.popupText = null;
    this._popupTween = null;
    this.door = null;
    this.runeButtons = [];
    this.clueObjects = [];
    this._victoryTransitionScheduled = false;
    this._hasTransitionedToVictory = false;
  }

  create() {
    const mp = this.game.registry.get("mp");
    this.role = mp.isHost() ? "answer" : "puzzle";
    this.sharedState = normalizeState(this.game.registry.get("sharedState"));

    this.cameras.main.setBackgroundColor("#1e2b33");
    const layout = drawRoom(this);
    this.drawClue(layout.centerX);
    this.createDoor(layout.doorX, layout.doorY);
    this.createButtons(layout.buttonX, layout.generatorY);

    if (!this._rpcRegistered) {
      this._rpcRegistered = true;
      mp.on("sync-state", (data) => {
        this.sharedState = normalizeState(data);
        this.game.registry.set("sharedState", this.sharedState);
        this.refreshView();
        if (this.sharedState.gameWon) this.scheduleVictoryTransition();
      });
      mp.on("request-room2-toggle", async (data) => this.handleHostAction("request-room2-toggle", data));
      mp.on("request-open-final-door", async () => this.handleHostAction("request-open-final-door"));
      mp.on("go-scene", (data) => {
        if (!this.scene.isActive()) return;
        const target = String(data?.scene ?? "");
        if (!target || target === this.scene.key) return;
        this.transitionToScene(target);
      });
    }

    this.refreshView();
    if (this.sharedState.gameWon) this.scheduleVictoryTransition();

    if (mp.isHost()) {
      // Heartbeat holder scene/state i sync ved netværks-glitches.
      this.time.addEvent({
        delay: 1200,
        loop: true,
        callback: () => {
          mp.callAll("sync-state", this.sharedState).catch(() => {});
          if (!this.sharedState.gameWon) {
            mp.callAll("go-scene", { scene: "SecondDoorScene" }).catch(() => {});
          }
        },
      });
    }
  }

  createDoor(x, y) {
    this.door = this.add.rectangle(x, y, 110, 180, 0x455a64, 1)
      .setStrokeStyle(3, 0x90a4ae)
      .setInteractive({ useHandCursor: true });
    this.add.circle(x + 35, y, 6, 0xffd166);

    this.door.on("pointerdown", async () => {
      if (!this.sharedState.roomTwoComplete) {
        this.showPopup("Døren er låst.");
        return;
      }
      // Lokal overgang med det samme, så klik føles responsivt.
      this.transitionToScene("VictoryScene");
      await mpRequest(this, "request-open-final-door");
    });
  }

  createButtons(x, centerY) {
    this.createRuneButton(x - 44, centerY - 44, 0);
    this.createRuneButton(x + 44, centerY - 44, 1);
    this.createRuneButton(x - 44, centerY + 44, 2);
    this.createRuneButton(x + 44, centerY + 44, 3);
  }

  createRuneButton(x, y, index) {
    const base = this.add.circle(x, y, 26, 0x546e7a, 0.95)
      .setStrokeStyle(3, 0x263238)
      .setInteractive({ useHandCursor: true });
    const core = this.add.circle(x, y, 9, 0x263238, 1);
    const mark = this.add.text(x, y, `${index + 1}`, {
      fontSize: "14px",
      color: "#ffffff",
    }).setOrigin(0.5);
    this.runeButtons.push({ index, base, core, mark });

    base.on("pointerdown", async () => {
      if (this.role !== "puzzle") {
        this.showPopup("Din makker skal bruge denne.");
        return;
      }
      await mpRequest(this, "request-room2-toggle", { index });
    });
  }

  refreshView() {
    if (this.door) {
      this.door.setFillStyle(this.sharedState.gameWon ? 0x4caf50 : 0x455a64, 1);
    }
    const switches = this.sharedState.roomTwoSwitches ?? [0, 0, 0, 0];
    for (const rune of this.runeButtons) {
      rune.base.setVisible(this.role === "puzzle");
      rune.core.setVisible(this.role === "puzzle");
      rune.mark.setVisible(this.role === "puzzle");
      const on = switches[rune.index] === 1;
      rune.base.setFillStyle(on ? 0x29b6f6 : 0x546e7a, 1);
      rune.base.setScale(on ? 1.08 : 1);
      rune.core.setFillStyle(on ? 0xffffff : 0x263238, 1);
      rune.mark.setAlpha(on ? 1 : 0.75);
    }
    for (const obj of this.clueObjects) obj.setVisible(this.role === "answer");
  }

  drawClue(centerX) {
    const panel = this.add.rectangle(centerX, 88, 360, 94, 0x000000, 0.28).setStrokeStyle(2, 0x8fa3b8);
    const title = this.add.text(centerX, 58, "Mønster", { fontSize: "18px", color: "#dbeafe" }).setOrigin(0.5);
    this.clueObjects.push(panel, title);
    const xs = [centerX - 120, centerX - 40, centerX + 40, centerX + 120];
    for (let i = 0; i < xs.length; i += 1) {
      const on = TARGET_PATTERN[i] === 1;
      const circle = this.add.circle(xs[i], 92, 14, on ? 0x29b6f6 : 0x546e7a).setStrokeStyle(3, 0x263238);
      const number = this.add.text(xs[i], 92, `${i + 1}`, { fontSize: "12px", color: "#ffffff" }).setOrigin(0.5);
      this.clueObjects.push(circle, number);
    }
  }

  showPopup(message) {
    if (this._popupTween) this._popupTween.remove();
    if (this.popupText) this.popupText.destroy();
    this.popupText = this.add.text(this.scale.width * 0.5, this.scale.height * 0.12, message, {
      fontSize: "28px",
      color: "#ffffff",
      backgroundColor: "#000000aa",
      padding: { x: 18, y: 10 },
    }).setOrigin(0.5).setDepth(1000);
    this._popupTween = this.tweens.add({
      targets: this.popupText,
      alpha: 0,
      delay: 900,
      duration: 1900,
      ease: "Sine.easeOut",
      onComplete: () => {
        this.popupText?.destroy();
        this.popupText = null;
      },
    });
  }

  async handleHostAction(eventName, payload = {}) {
    const mp = this.game.registry.get("mp");
    if (!mp.isHost()) return;

    if (eventName === "request-room2-toggle") {
      if (this.sharedState.roomTwoComplete) return;
      const index = Number(payload?.index);
      if (!Number.isInteger(index) || index < 0 || index > 3) return;
      const switches = Array.isArray(this.sharedState.roomTwoSwitches)
        ? [...this.sharedState.roomTwoSwitches]
        : [0, 0, 0, 0];
      switches[index] = switches[index] === 1 ? 0 : 1;
      const isSolved = switches.every((v, i) => v === TARGET_PATTERN[i]);
      this.sharedState = {
        ...this.sharedState,
        roomTwoSwitches: switches,
        roomTwoProgress: switches.filter((v) => v === 1).length,
        roomTwoComplete: isSolved,
      };
      this.game.registry.set("sharedState", this.sharedState);
      await mp.callAll("sync-state", this.sharedState);
      return;
    }

    if (eventName === "request-open-final-door") {
      if (!this.sharedState.roomTwoComplete || this.sharedState.gameWon) return;
      this.sharedState = { ...this.sharedState, gameWon: true };
      this.game.registry.set("sharedState", this.sharedState);
      await mp.callAll("sync-state", this.sharedState);
      this.scheduleVictoryTransition();
    }
  }

  scheduleVictoryTransition() {
    if (this._victoryTransitionScheduled) return;
    this._victoryTransitionScheduled = true;
    this.showPopup("Døren er åben.");
    this.time.delayedCall(1700, async () => {
      const mp = this.game.registry.get("mp");
      if (mp.isHost()) await mp.callAll("go-scene", { scene: "VictoryScene" });
      this.transitionToScene("VictoryScene");
    });
  }

  transitionToScene(target) {
    if (!target || target === this.scene.key) return;
    if (target === "VictoryScene" && this._hasTransitionedToVictory) return;
    if (target === "VictoryScene") this._hasTransitionedToVictory = true;
    this.scene.stop("OverlayScene");
    this.scene.start(target);
    if (target !== "VictoryScene") this.scene.launch("OverlayScene");
  }
}

function drawRoom(scene) {
  const w = scene.scale.width;
  const h = scene.scale.height;
  const pad = 80;
  const centerX = w * 0.5;
  const centerY = h * 0.52;
  const roomWidth = Math.min(w - pad, Math.max(700, w * 0.74));
  const roomHeight = Math.min(h - pad, Math.max(360, h * 0.62));
  const floorY = centerY + roomHeight * 0.34;
  const doorX = centerX + roomWidth * 0.25;
  const doorY = centerY - roomHeight * 0.06;
  const generatorY = centerY - roomHeight * 0.06;
  const buttonX = centerX;

  scene.add.rectangle(centerX, centerY, roomWidth, roomHeight, 0x2f3b52, 1).setStrokeStyle(3, 0x4c5d7a);
  scene.add.rectangle(centerX, floorY, roomWidth, 90, 0x6b4f3a, 1);
  return { centerX, doorX, doorY, generatorY, buttonX };
}

function normalizeState(data) {
  const source = data ?? {};
  const switches = Array.isArray(source.roomTwoSwitches) && source.roomTwoSwitches.length === 4
    ? source.roomTwoSwitches.map((v) => (v ? 1 : 0))
    : [0, 0, 0, 0];
  const solved = switches.every((v, i) => v === TARGET_PATTERN[i]);
  return {
    inventory: Array.isArray(source.inventory) ? [...source.inventory] : [],
    powerOn: Boolean(source.powerOn),
    sequenceProgress: Number.isFinite(source.sequenceProgress) ? source.sequenceProgress : 0,
    sequenceComplete: Boolean(source.sequenceComplete),
    doorOpen: Boolean(source.doorOpen),
    roomOneDone: Boolean(source.roomOneDone),
    roomTwoSwitches: switches,
    roomTwoProgress: Number.isFinite(source.roomTwoProgress)
      ? source.roomTwoProgress
      : switches.filter((v) => v === 1).length,
    roomTwoComplete: Boolean(source.roomTwoComplete) || solved,
    gameWon: Boolean(source.gameWon),
  };
}

async function mpRequest(scene, eventName, payload = {}) {
  const mp = scene.game.registry.get("mp");
  if (mp.isHost()) {
    await scene.handleHostAction(eventName, payload);
    return;
  }
  await mp.callHost(eventName, payload);
}
