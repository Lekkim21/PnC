import Phaser from "phaser";

const SEQUENCE = ["blue", "red", "green", "gold"];
// Fælles startstate for rum 1.
const INITIAL_SHARED_STATE = {
  inventory: [],
  powerOn: false,
  sequenceProgress: 0,
  sequenceComplete: false,
  doorOpen: false,
  roomOneDone: false,
  roomTwoSwitches: [0, 0, 0, 0],
  roomTwoProgress: 0,
  roomTwoComplete: false,
  gameWon: false,
};

export class GameScene extends Phaser.Scene {
  constructor() {
    super("GameScene");
    this._rpcRegistered = false;
    this.sharedState = { ...INITIAL_SHARED_STATE };
    this.role = "player";
    this.popupText = null;
    this._popupTween = null;
    this.keyItem = null;
    this.keyContainer = null;
    this.keyLockContainer = null;
    this.fuseContainer = null;
    this.fuseHit = null;
    this.generator = null;
    this.door = null;
    this.guestSigils = [];
    this.hostSigils = [];
    this.sigilButtons = [];
    this.layout = null;
  }

  create() {
    const mp = this.game.registry.get("mp");

    // Brug eksisterende delt state, så scene-restarts ikke nulstiller inventory/progress.
    this.sharedState = normalizeState(this.game.registry.get("sharedState"));
    this.role = mp.isHost() ? "host" : "guest";
    this.game.registry.set("sharedState", this.sharedState);
    this.game.registry.set("roleName", this.role);

    this.cameras.main.setBackgroundColor("#1f2430");

    this.drawRoom();
    this.drawSequenceClue();
    this.createRoleObjects();

    if (!this._rpcRegistered) {
      this._rpcRegistered = true;

      // Alt i spillet kører via denne fælles state.
      mp.on("sync-state", (data) => {
        this.setSharedState(data);
        this.refreshView();
        if (this.sharedState.roomOneDone) {
          this.transitionToScene("SecondDoorScene");
        }
      });

      mp.on("request-pick-key", async () => this.handleHostAction("request-pick-key"));
      mp.on("request-open-door", async () => this.handleHostAction("request-open-door"));
      mp.on("request-pick-fuse", async () => this.handleHostAction("request-pick-fuse"));
      mp.on("request-power-generator", async () => this.handleHostAction("request-power-generator"));
      mp.on("request-sequence-step", async (data) => this.handleHostAction("request-sequence-step", data));
      // Bruges til fælles sceneskift for begge spillere.
      mp.on("go-scene", (data) => {
        if (!this.scene.isActive()) return;
        const target = String(data?.scene ?? "");
        this.transitionToScene(target);
      });
    }

    if (mp.isHost()) {
      mp.callAll("sync-state", this.sharedState).catch(console.error);
      // Heartbeat: hjælper ved refresh/sen join, så begge klienter lander samme sted.
      this.time.addEvent({
        delay: 1200,
        loop: true,
        callback: () => {
          mp.callAll("sync-state", this.sharedState).catch(() => {});
          mp.callAll("go-scene", { scene: "GameScene" }).catch(() => {});
        },
      });
    }

    this.refreshView();

    this.input.keyboard?.on("keydown-ESC", () => {
      this.scene.stop("OverlayScene");
      this.scene.start("MainMenuScene");
    });
  }

  drawRoom() {
    const w = this.scale.width;
    const h = this.scale.height;
    const pad = 80;

    const roomCenterX = w * 0.5;
    const roomCenterY = h * 0.52;
    const roomWidth = Math.min(w - pad, Math.max(700, w * 0.74));
    const roomHeight = Math.min(h - pad, Math.max(360, h * 0.62));
    const floorY = roomCenterY + roomHeight * 0.34;
    const leftX = roomCenterX - roomWidth * 0.28;
    const doorX = roomCenterX + roomWidth * 0.25;
    const doorY = roomCenterY - roomHeight * 0.06;
    const itemY = roomCenterY + roomHeight * 0.06;
    const generatorX = roomCenterX - roomWidth * 0.02;
    const generatorY = roomCenterY - roomHeight * 0.06;

    this.layout = { leftX, doorX, doorY, itemY, generatorX, generatorY };

    this.add.rectangle(roomCenterX, roomCenterY, roomWidth, roomHeight, 0x2f3b52, 1).setStrokeStyle(3, 0x4c5d7a);
    this.add.rectangle(roomCenterX, floorY, roomWidth, 90, 0x6b4f3a, 1);

    this.door = this.add.rectangle(doorX, doorY, 110, 180, 0x455a64, 1)
      .setStrokeStyle(3, 0x90a4ae)
      .setInteractive({ useHandCursor: true });
    this.add.circle(doorX + 35, doorY, 6, 0xffd166);

    this.door.on("pointerdown", async () => {
      if (this.sharedState.gameWon) return;
      if (!this.hasItem("key")) {
        this.showPopup("Door is locked.");
        return;
      }
      if (!this.sharedState.powerOn) {
        this.showPopup("Ingen strøm.");
        return;
      }
      if (!this.sharedState.sequenceComplete) {
        this.showPopup("Døren er stadig sikret.");
        return;
      }
      await mpRequest(this, "request-open-door");
    });
  }

  createRoleObjects() {
    const { leftX, itemY, generatorX, generatorY } = this.layout;

    if (this.role === "guest") {
      this.keyContainer = this.add.container(leftX, itemY - 36);
      this.keyItem = this.add.circle(0, 0, 28, 0xffd166).setStrokeStyle(4, 0xe0b84d);
      const keyHole = this.add.circle(-16, 0, 9, 0x2f3b52);
      const shaft = this.add.rectangle(26, 0, 48, 10, 0xffd166);
      const toothTop = this.add.rectangle(44, -10, 10, 10, 0xffd166);
      const toothBottom = this.add.rectangle(44, 10, 10, 10, 0xffd166);
      this.keyContainer.add([this.keyItem, keyHole, shaft, toothTop, toothBottom]);
      this.keyItem.setInteractive({ useHandCursor: true });

      this.keyItem.on("pointerdown", async () => {
        if (!this.sharedState.sequenceComplete) {
          this.showPopup("Nøglen er låst.");
          return;
        }
        if (this.hasItem("key")) return;
        await mpRequest(this, "request-pick-key");
      });

      this.keyLockContainer = this.add.container(leftX, itemY - 36, [
        this.add.rectangle(0, 0, 86, 86, 0x37474f, 0.35).setStrokeStyle(2, 0x90a4ae),
        this.add.arc(0, -24, 16, 180, 360, false, 0x90a4ae, 1).setStrokeStyle(4, 0x90a4ae),
        this.add.rectangle(0, 8, 30, 26, 0x90a4ae, 1).setStrokeStyle(2, 0xcfd8dc),
        this.add.circle(0, 8, 4, 0x263238),
      ]);

      this.fuseContainer = this.add.container(leftX + 120, itemY + 30);
      const body = this.add.rectangle(0, 0, 54, 34, 0xff6b6b).setStrokeStyle(3, 0xff9a9a);
      const metalTop = this.add.rectangle(0, -24, 30, 14, 0xb0bec5);
      const boltL = this.add.circle(-12, 0, 4, 0x263238);
      const boltR = this.add.circle(12, 0, 4, 0x263238);
      this.fuseHit = this.add.rectangle(0, 0, 66, 46, 0xffffff, 0.001).setInteractive({ useHandCursor: true });
      this.fuseContainer.add([body, metalTop, boltL, boltR, this.fuseHit]);

      this.fuseHit.on("pointerdown", async () => {
        if (this.hasItem("fuse")) return;
        await mpRequest(this, "request-pick-fuse");
      });
    } else {
      this.generator = this.add.rectangle(generatorX, generatorY, 90, 140, 0x4e342e, 1)
        .setStrokeStyle(3, 0x8d6e63)
        .setInteractive({ useHandCursor: true });
      this.add.circle(generatorX, generatorY - 26, 10, 0x263238);
      this.add.rectangle(generatorX, generatorY + 28, 46, 14, 0x263238);

      this.generator.on("pointerdown", async () => {
        if (this.sharedState.powerOn) return;
        if (!this.hasItem("fuse")) {
          this.showPopup("Generatoren mangler en sikring.");
          return;
        }
        await mpRequest(this, "request-power-generator");
      });
    }

    // Same two button positions for both roles in room 1.
    const sigilX = generatorX + 160;
    const topY = generatorY - 44;
    const bottomY = generatorY + 42;
    if (this.role === "guest") {
      this.createSigilButton(sigilX, topY, 0x42a5f5, "blue", "guest");
      this.createSigilButton(sigilX, bottomY, 0x66bb6a, "green", "guest");
    } else {
      this.createSigilButton(sigilX, topY, 0xef5350, "red", "host");
      this.createSigilButton(sigilX, bottomY, 0xffd54f, "gold", "host");
    }
  }

  createSigilButton(x, y, color, step, ownerRole) {
    const base = this.add.circle(x, y, 24, color, 0.95)
      .setStrokeStyle(3, 0x263238)
      .setInteractive({ useHandCursor: true });
    const ring = this.add.circle(x, y, 10, 0x263238, 1);
    const hit = this.add.container(0, 0, [base, ring]);

    base.on("pointerdown", async () => {
      if (!this.sharedState.powerOn) {
        this.showPopup("Ingen strøm.");
        return;
      }
      if (this.sharedState.sequenceComplete) return;
      await mpRequest(this, "request-sequence-step", { step });
    });

    if (ownerRole === "guest") this.guestSigils.push(hit);
    if (ownerRole === "host") this.hostSigils.push(hit);
    this.sigilButtons.push({ step, base, ring, ownerRole });
  }

  refreshView() {
    const hasKey = this.sharedState.inventory.includes("key");
    const hasFuse = this.sharedState.inventory.includes("fuse");

    if (this.door) {
      this.door.setFillStyle(this.sharedState.doorOpen ? 0x4caf50 : 0x455a64, 1);
    }

    if (this.keyContainer) this.keyContainer.setVisible(!hasKey).setActive(!hasKey);
    if (this.keyLockContainer) this.keyLockContainer.setVisible(!this.sharedState.sequenceComplete && !hasKey);
    if (this.fuseContainer) this.fuseContainer.setVisible(!hasFuse).setActive(!hasFuse);
    if (this.generator) this.generator.setFillStyle(this.sharedState.powerOn ? 0x2e7d32 : 0x4e342e, 1);
    for (const s of this.guestSigils) s.setVisible(this.role === "guest");
    for (const s of this.hostSigils) s.setVisible(this.role === "host");

    // Tænd de farver der allerede er løst i rækkefølgen.
    for (const sigil of this.sigilButtons) {
      const index = SEQUENCE.indexOf(sigil.step);
      const isLit = this.sharedState.sequenceProgress > index;
      sigil.base.setAlpha(isLit ? 1 : 0.55);
      sigil.base.setScale(isLit ? 1.12 : 1);
      sigil.ring.setFillStyle(isLit ? 0xffffff : 0x263238, 1);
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

  transitionToScene(target) {
    if (!target || target === this.scene.key) return;
    this.scene.stop("OverlayScene");
    this.scene.start(target);
    if (target !== "VictoryScene") this.scene.launch("OverlayScene");
  }

  drawSequenceClue() {
    const w = this.scale.width;
    const panel = this.add.rectangle(w * 0.5, 88, 360, 92, 0x000000, 0.28).setStrokeStyle(2, 0x8fa3b8);
    panel.setDepth(3);

    const clue = [
      { x: w * 0.5 - 120, color: 0x42a5f5 },
      { x: w * 0.5 - 40, color: 0xef5350 },
      { x: w * 0.5 + 40, color: 0x66bb6a },
      { x: w * 0.5 + 120, color: 0xffd54f },
    ];

    for (let i = 0; i < clue.length; i += 1) {
      this.add.circle(clue[i].x, 88, 16, clue[i].color).setStrokeStyle(3, 0x263238).setDepth(4);
      if (i < clue.length - 1) {
        this.add.rectangle((clue[i].x + clue[i + 1].x) * 0.5, 88, 34, 3, 0xb0bec5).setDepth(4);
        this.add.triangle((clue[i].x + clue[i + 1].x) * 0.5 + 17, 88, 0, 0, 8, 4, 8, -4, 0xb0bec5).setDepth(4);
      }
    }
  }

  setSharedState(data) {
    this.sharedState = normalizeState(data);
    this.game.registry.set("sharedState", this.sharedState);
  }

  hasItem(itemName) {
    return this.sharedState.inventory.includes(itemName);
  }

  async syncSharedState() {
    const mp = this.game.registry.get("mp");
    await mp.callAll("sync-state", this.sharedState);
  }

  async handleHostAction(eventName, payload = {}) {
    const mp = this.game.registry.get("mp");
    if (!mp.isHost()) return;

    // Host er autoritet: kun host opdaterer state direkte.
    if (eventName === "request-pick-key") {
      if (this.hasItem("key")) return;
      this.sharedState = {
        ...this.sharedState,
        inventory: [...this.sharedState.inventory, "key"],
      };
      await this.syncSharedState();
      return;
    }

    if (eventName === "request-open-door") {
      if (
        !this.hasItem("key")
        || !this.sharedState.powerOn
        || !this.sharedState.sequenceComplete
        || this.sharedState.gameWon
      ) return;
      this.sharedState = {
        ...this.sharedState,
        doorOpen: true,
        roomOneDone: true,
      };
      await this.syncSharedState();
      await mp.callAll("go-scene", { scene: "SecondDoorScene" });
      return;
    }

    if (eventName === "request-pick-fuse") {
      if (this.hasItem("fuse")) return;
      this.sharedState = {
        ...this.sharedState,
        inventory: [...this.sharedState.inventory, "fuse"],
      };
      await this.syncSharedState();
      return;
    }

    if (eventName === "request-power-generator") {
      if (!this.hasItem("fuse") || this.sharedState.powerOn) return;
      this.sharedState = { ...this.sharedState, powerOn: true };
      await this.syncSharedState();
      return;
    }

    if (eventName === "request-sequence-step") {
      if (this.sharedState.sequenceComplete) return;
      const step = String(payload?.step ?? "");
      const expected = SEQUENCE[this.sharedState.sequenceProgress];

      if (step !== expected) {
        this.sharedState = {
          ...this.sharedState,
          sequenceProgress: 0,
          sequenceComplete: false,
        };
        await this.syncSharedState();
        return;
      }

      const nextProgress = this.sharedState.sequenceProgress + 1;
      this.sharedState = {
        ...this.sharedState,
        sequenceProgress: nextProgress,
        sequenceComplete: nextProgress >= SEQUENCE.length,
      };
      await this.syncSharedState();
    }
  }
}

async function mpRequest(scene, eventName, payload = {}) {
  const mp = scene.game.registry.get("mp");

  if (mp.isHost()) {
    await scene.handleHostAction(eventName, payload);
    return;
  }

  await mp.callHost(eventName, payload);
}

function normalizeState(data) {
  const source = data ?? {};
  const switches = Array.isArray(source.roomTwoSwitches) && source.roomTwoSwitches.length === 4
    ? source.roomTwoSwitches.map((v) => (v ? 1 : 0))
    : [0, 0, 0, 0];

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
    roomTwoComplete: Boolean(source.roomTwoComplete),
    gameWon: Boolean(source.gameWon),
  };
}