import {
  insertCoin,
  onPlayerJoin,
  myPlayer,
  isHost,
  getRoomCode,
  RPC,
} from "playroomkit";

/**
 * Lille wrapper så scenes ikke skal kende PlayroomKit direkte.
 */
export async function initPlayroom() {
  // Join rum fra URL hvis der står #r=ABCD
  const roomFromUrl = window.location.hash.startsWith("#r=")
    ? window.location.hash.slice(3)
    : undefined;

  await insertCoin({ roomCode: roomFromUrl });

  // Put room code i URL så du kan copy/paste til spiller 2
  const code = getRoomCode();
  if (code && window.location.hash !== `#r=${code}`) {
    window.location.hash = `#r=${code}`;
  }

  const mp = {
    myId: () => myPlayer()?.id ?? "unknown",
    isHost: () => isHost(),
    roomCode: () => getRoomCode() ?? "",
    inviteUrl: () => `${window.location.origin}${window.location.pathname}#r=${getRoomCode()}`,

    onJoin: (fn) => onPlayerJoin(fn),

    // RPC helpers
    on: (name, fn) => RPC.register(name, fn),
    callAll: (name, data) => RPC.call(name, data, RPC.Mode.ALL),
    callHost: (name, data) => RPC.call(name, data, RPC.Mode.HOST),
  };

  console.log("Playroom ready:", { room: mp.roomCode(), host: mp.isHost(), me: mp.myId() });

  return mp;
}