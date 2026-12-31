export interface Message {
  show(text: string): void;
  hide(): void;
}

/** A box in the middle of the page with one sentence, for example while the room waits. */
export function createMessage(parent: HTMLElement): Message {
  const box = document.createElement("div");
  box.className = "message";
  box.hidden = true;
  const title = document.createElement("h1");
  title.textContent = "Lantern";
  const sentence = document.createElement("p");
  // Screen readers read a new sentence aloud.
  sentence.role = "status";
  box.append(title, sentence);
  parent.append(box);

  return {
    show(text) {
      box.hidden = false;
      // The game shows the same sentence for every picture. Only a new one is a change.
      if (sentence.textContent !== text) sentence.textContent = text;
    },
    hide() {
      box.hidden = true;
    },
  };
}
