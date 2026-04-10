import Phaser from "phaser";
import { initPlayroom } from "./multiplayer.js";

import { MainMenuScene } from "./MainMenuScene.js";
import { GameScene } from "./GameScene.js";
import { SecondDoorScene } from "./SecondDoorScene.js";
import { VictoryScene } from "./VictoryScene.js";
import { OverlayScene } from "./OverlayScene.js";

async function boot() {
  const mp = await initPlayroom();

  const config = {
    type: Phaser.AUTO,

    scale: {
      mode: Phaser.Scale.RESIZE,
      width: window.innerWidth,
      height: window.innerHeight,
    },

    backgroundColor: "#1e1e1e",
    scene: [MainMenuScene, GameScene, SecondDoorScene, VictoryScene, OverlayScene],
  };

  const game = new Phaser.Game(config);
  game.registry.set("mp", mp);
}

boot();