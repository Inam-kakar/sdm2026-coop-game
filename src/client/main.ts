const app = document.querySelector<HTMLElement>("#app");
if (!app) throw new Error("index.html has no #app element");

const title = document.createElement("h1");
title.textContent = "Lantern";
app.append(title);
