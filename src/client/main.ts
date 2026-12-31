import "./style.css";
import { joinProblem, joinRoom, roomCode, type Wish } from "./connect.ts";
import { startGameScreen } from "./game-screen.ts";
import { showHints } from "./hint-box.ts";
import { sendKeyboard } from "./keyboard.ts";
import { createMessage } from "./message.ts";
import { JOINING } from "./sentence.ts";
import { createStartScreen, savedName } from "./start-screen.ts";

const app = document.querySelector<HTMLElement>("#app");
if (!app) throw new Error("index.html has no #app element");

const message = createMessage(app);
const startScreen = createStartScreen(app, (wish) => play(app, wish));

async function play(app: HTMLElement, wish: Wish) {
  startScreen.hide();
  message.show(JOINING);
  try {
    const room = await joinRoom(wish);
    // The address is now the link for friends, and a reload comes back to this room.
    history.replaceState(null, "", `?room=${room.roomId}`);
    startGameScreen(app, room, message);
    sendKeyboard(window, room);
    showHints(app, room);
  } catch (error) {
    console.error(error);
    message.hide();
    startScreen.show(joinProblem(error, wish.code), wish.code);
  }
}

const code = roomCode(window.location.search);
if (code) play(app, { name: savedName(), code });
else startScreen.show();
