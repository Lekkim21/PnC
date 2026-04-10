import Phaser from "phaser";

export class OverlayScene extends Phaser.Scene {
  constructor() {
    super("OverlayScene");
    this.panel = null;
    this.inventorySlotA = null;
    this.inventorySlotB = null;
    this.keyIcon = null;
    this.fuseIcon = null;
    this.copyButton = null;
  }

  create() {
    const mp = this.game.registry.get("mp");
    const w = this.scale.width;
    const h = this.scale.height;

    const baseX = 96;
    const baseY = h - 72;

    this.panel = this.add.rectangle(baseX, baseY, 184, 120, 0x000000, 0.45).setStrokeStyle(2, 0x5f6b7a);
    this.inventorySlotA = this.add.rectangle(baseX - 38, baseY, 70, 70, 0x1f2430, 0.95).setStrokeStyle(2, 0x8fa3b8);
    this.inventorySlotB = this.add.rectangle(baseX + 38, baseY, 70, 70, 0x1f2430, 0.95).setStrokeStyle(2, 0x8fa3b8);

    this.keyIcon = this.add.container(baseX - 38, baseY, [
      this.add.circle(-12, 0, 18, 0xffd166).setStrokeStyle(3, 0xe0b84d),
      this.add.circle(-20, 0, 6, 0x1f2430),
      this.add.rectangle(12, 0, 30, 8, 0xffd166),
      this.add.rectangle(24, -8, 8, 8, 0xffd166),
      this.add.rectangle(24, 8, 8, 8, 0xffd166),
    ]);
    this.keyIcon.setVisible(false);

    this.fuseIcon = this.add.container(baseX + 38, baseY, [
      this.add.rectangle(0, 0, 34, 22, 0xff6b6b).setStrokeStyle(2, 0xff9a9a),
      this.add.rectangle(0, -16, 20, 10, 0xb0bec5),
      this.add.circle(-7, 0, 3, 0x263238),
      this.add.circle(7, 0, 3, 0x263238),
    ]);
    this.fuseIcon.setVisible(false);

    this.copyButton = this.add.circle(w - 30, 30, 18, 0x2b6cff, 0.9)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    // Lille knap til at dele rummet hurtigt.
    this.copyButton.on("pointerdown", async () => {
      try {
        await navigator.clipboard.writeText(mp.inviteUrl());
      } catch {
        // Ignorer hvis browseren ikke giver clipboard-adgang.
      }
    });

    this.time.addEvent({
      delay: 200,
      loop: true,
      callback: () => {
        const state = this.game.registry.get("sharedState") ?? { inventory: [] };
        const hasKey = Array.isArray(state.inventory) && state.inventory.includes("key");
        const hasFuse = Array.isArray(state.inventory) && state.inventory.includes("fuse");
        this.keyIcon?.setVisible(hasKey);
        this.fuseIcon?.setVisible(hasFuse);
      },
    });
  }
}