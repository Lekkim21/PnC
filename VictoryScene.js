import Phaser from "phaser";

export class VictoryScene extends Phaser.Scene {
  constructor() {
    super("VictoryScene");
    this._rpcRegistered = false;
  }

  create() {
    const mp = this.game.registry.get("mp");
    const w = this.scale.width;
    const h = this.scale.height;
    this.cameras.main.setBackgroundColor("#1a2d1e");

    if (!this._rpcRegistered) {
      this._rpcRegistered = true;
      mp.on("go-scene", (data) => {
        const target = String(data?.scene ?? "");
        if (!target || target === this.scene.key) return;
        this.transitionToScene(target);
      });
      mp.on("request-return-menu", async () => {
        if (!mp.isHost()) return;
        await mp.callAll("go-scene", { scene: "MainMenuScene" });
      });
    }

    this.add.text(w * 0.5, h * 0.35, "I vandt!", {
      fontSize: "64px",
      color: "#ffffff",
    }).setOrigin(0.5);

    this.add.text(w * 0.5, h * 0.45, "Begge døre er løst.", {
      fontSize: "28px",
      color: "#d7f7df",
    }).setOrigin(0.5);

    const btn = this.add.rectangle(w * 0.5, h * 0.62, 280, 58, 0x2b6cff).setInteractive({ useHandCursor: true });
    this.add.text(w * 0.5, h * 0.62, "Tilbage til menu", {
      fontSize: "24px",
      color: "#ffffff",
    }).setOrigin(0.5);

    btn.on("pointerdown", () => {
      if (mp.isHost()) {
        mp.callAll("go-scene", { scene: "MainMenuScene" }).catch(() => {});
      } else {
        mp.callHost("request-return-menu", {}).catch(() => {});
      }
      this.transitionToScene("MainMenuScene");
    });
  }

  transitionToScene(target) {
    if (!target || target === this.scene.key) return;
    this.scene.stop("OverlayScene");
    this.scene.stop("GameScene");
    this.scene.stop("SecondDoorScene");
    this.scene.stop("VictoryScene");
    this.scene.start(target);
  }
}
