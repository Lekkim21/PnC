import Phaser from "phaser";

const EMPTY_SHARED_STATE = {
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

export class MainMenuScene extends Phaser.Scene {
  constructor() {
    super("MainMenuScene");
    this._rpcRegistered = false;
  }

  create() {
    const mp = this.game.registry.get("mp");

    const w = this.scale.width;
    const h = this.scale.height;

    this.add.text(w / 2, 90, "Point & Click Samarbejde", {
      fontSize: "34px",
      color: "#ffffff",
    }).setOrigin(0.5);

    this.add.text(w / 2, 145, "Playroom lobby er allerede startet.", {
      fontSize: "16px",
      color: "#cccccc",
    }).setOrigin(0.5);

    const roomText = this.add.text(w / 2, 190, `Room: ${mp.roomCode()}  |  Host: ${mp.isHost()}`, {
      fontSize: "16px",
      color: "#cccccc",
    }).setOrigin(0.5);

    const desc = this.add.text(
      w / 2,
      238,
      "Mål: Løs første rum og gå gennem dør 1. Løs derefter rum 2 med en ny dør for at vinde.",
      {
        fontSize: "16px",
        color: "#ffd166",
        align: "center",
        wordWrap: { width: 620 },
      }
    ).setOrigin(0.5);

    desc.setLineSpacing(6);

    const button = this.add.rectangle(w / 2, 320, 260, 60, 0x2b6cff).setInteractive({ useHandCursor: true });
    this.add.text(w / 2, 320, "Start spil", {
      fontSize: "22px",
      color: "#ffffff",
    }).setOrigin(0.5);

    if (!this._rpcRegistered) {
      this._rpcRegistered = true;

      mp.on("go-scene", (data) => {
        if (!this.scene.isActive()) return;
        const target = String(data?.scene ?? "");
        if (!target || target === this.scene.key) return;
        this.scene.start(target);
        if (target !== "VictoryScene") this.scene.launch("OverlayScene");
      });

      mp.on("sync-state", (data) => {
        this.game.registry.set("sharedState", data ?? EMPTY_SHARED_STATE);
      });

      mp.on("start-game", () => {
        if (!this.scene.isActive()) return;
        if (this.scene.isActive("GameScene")) return;
        this.scene.start("GameScene");
        this.scene.launch("OverlayScene");
      });

      mp.on("request-start-game", async () => {
        if (!mp.isHost()) return;
        await mp.callAll("start-game", {});
      });

      mp.on("request-return-menu", async () => {
        if (!mp.isHost()) return;
        await mp.callAll("go-scene", { scene: "MainMenuScene" });
      });
    }

    if (mp.isHost()) {
      // Nulstil ny runde for begge spillere, når menuen åbnes.
      mp.callAll("sync-state", EMPTY_SHARED_STATE).catch(console.error);
    }

    button.on("pointerdown", async () => {
      if (mp.isHost()) {
        await mp.callAll("start-game", {});
      } else {
        await mp.callHost("request-start-game", {});
      }
    });

    const copyBtn = this.add.rectangle(w / 2, 400, 320, 48, 0x333333).setInteractive({ useHandCursor: true });
    const copyLbl = this.add.text(w / 2, 400, "Kopiér invite-link", {
      fontSize: "18px",
      color: "#ffffff",
    }).setOrigin(0.5);

    copyBtn.on("pointerdown", async () => {
      try {
        await navigator.clipboard.writeText(mp.inviteUrl());
        copyLbl.setText("Kopieret!");
        this.time.delayedCall(900, () => copyLbl.setText("Kopiér invite-link"));
      } catch {
        copyLbl.setText("Kunne ikke kopiere");
        this.time.delayedCall(1200, () => copyLbl.setText("Kopiér invite-link"));
      }
    });

    this.time.addEvent({
      delay: 1000,
      loop: true,
      callback: () => {
        roomText.setText(`Room: ${mp.roomCode()}  |  Host: ${mp.isHost()}`);
      },
    });

    this.add.text(w / 2, h - 50, "Tip: Åbn invite-link i Incognito/anden browser for spiller 2.", {
      fontSize: "14px",
      color: "#bbbbbb",
    }).setOrigin(0.5);
  }
}