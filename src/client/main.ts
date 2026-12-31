import "./style.css";
import { joinProblem, joinRoom, roomCode } from "./connect.ts";
import { startGameScreen } from "./game-screen.ts";
import { sendKeyboard } from "./keyboard.ts";
import { createMessage } from "./message.ts";
import { JOINING } from "./sentence.ts";

const app = document.querySelector<HTMLElement>("#app");
if (!app) throw new Error("index.html has no #app element");

const message = createMessage(app);
message.show(JOINING);

const code = roomCode(window.location.search);
joinRoom(code).then(
  (room) => {
    startGameScreen(app, room, message);
    sendKeyboard(window, room);
  },
  (error) => {
    console.error(error);
    message.show(joinProblem(error, code));
  },
);
