// Injected into the LinkedIn tab on click. Reads the open conversation and inserts drafts.
// It never presses Send.
(() => {
  // LinkedIn class names live here, so a site redesign means editing only this block.
  const SEL = {
    composer: ".msg-form__contenteditable[contenteditable='true'], div[role='textbox'][contenteditable='true'][aria-label*='message' i]",
    event: ".msg-s-event-listitem",
    otherPerson: "msg-s-event-listitem--other",
    body: ".msg-s-event-listitem__body",
    subject: ".msg-s-event-listitem__subject",
    attachment: ".msg-s-event-listitem__download-attachment-filename, [class*='attachment'] [class*='filename'], [class*='attachment'] [class*='file-name']",
    senderName: ".msg-s-message-group__name",
    overlay: ".msg-overlay-conversation-bubble",
  };

  // LinkedIn puts some of its messaging UI inside shadow roots, so search those too.
  function deepAll(selector, root = document) {
    const found = [...root.querySelectorAll(selector)];
    for (const el of root.querySelectorAll("*")) if (el.shadowRoot) found.push(...deepAll(selector, el.shadowRoot));
    return found;
  }
  const visible = (el) => el.getClientRects().length > 0;
  const parentOf = (el) => el.parentElement || (el.getRootNode() instanceof ShadowRoot ? el.getRootNode().host : null);
  const clean = (text) => (text || "").replace(/\s+/g, " ").trim();

  function findConversation() {
    const found = [];
    for (const composer of deepAll(SEL.composer).filter(visible)) {
      let box = parentOf(composer);
      while (box && !box.querySelector(SEL.event)) box = parentOf(box);
      // If the climb went past this chat into a page holding several, the messages aren't its own.
      if (box && [...box.querySelectorAll(SEL.composer)].filter(visible).length === 1) found.push({ composer, box });
    }
    const focused = found.find(({ composer }) => composer === composer.getRootNode().activeElement);
    const main = found.filter(({ composer }) => !composer.closest(SEL.overlay));
    if (focused) return focused;
    if (main.length === 1) return main[0];
    return found.length === 1 ? found[0] : null;
  }

  function read() {
    const convo = findConversation();
    const selected = String(window.getSelection() || "").trim();
    if (!convo && !selected) return null;

    const messages = [];
    let recruiterName = "";
    for (const event of convo ? convo.box.querySelectorAll(SEL.event) : []) {
      const fromThem = event.classList.contains(SEL.otherPerson);
      const parts = [...event.querySelectorAll(`${SEL.subject}, ${SEL.body}`)].map((el) => clean(el.innerText));
      for (const a of event.querySelectorAll(`${SEL.body} a[href]`)) parts.push(`[link: ${a.href}]`);
      for (const f of event.querySelectorAll(SEL.attachment)) parts.push(`[attached file: ${clean(f.textContent)}]`);
      const text = parts.filter(Boolean).join("\n");
      if (!text) continue;
      messages.push({ from: fromThem ? "THEM" : "ME", text });
      if (fromThem) recruiterName = clean(event.querySelector(SEL.senderName)?.textContent) || recruiterName;
    }
    if (!messages.length && !selected) return null;

    return {
      // Highlighted text wins: it's the manual override when the page can't be read properly.
      transcript: selected ? `THEM: ${selected}` : messages.map((m) => `${m.from}: ${m.text}`).join("\n\n"),
      usedSelection: Boolean(selected),
      recruiterName,
      iHaveReplied: messages.some((m) => m.from === "ME"),
      lastFromMe: messages.length > 0 && messages[messages.length - 1].from === "ME",
      // Identifies the chat, so a draft can't land in a different one you've since opened.
      fingerprint: JSON.stringify([recruiterName, messages]),
    };
  }

  // Returns "inserted", or why the draft was left for you to copy.
  function insert(draft, fingerprint) {
    const convo = findConversation();
    if (!convo) return "no-composer";
    window.getSelection().removeAllRanges();
    if (read()?.fingerprint !== fingerprint) return "changed";
    const { composer } = convo;
    if (composer.innerText.trim()) return "not-empty";
    composer.focus();
    const range = document.createRange();
    range.selectNodeContents(composer);
    range.collapse(false);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    // execCommand behaves like real typing, so LinkedIn notices it and enables Send.
    document.execCommand("insertText", false, draft);
    return clean(composer.innerText) === clean(draft) ? "inserted" : "failed";
  }

  function panel({ title, detail, draft, busy }) {
    document.getElementById("recruiter-reply-panel")?.remove();
    const host = document.createElement("div");
    host.id = "recruiter-reply-panel";
    const root = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = `
      .box { position: fixed; top: 72px; right: 24px; z-index: 2147483647; width: 320px; padding: 14px 16px;
        font: 14px/1.45 system-ui, sans-serif; color: #1d2226; background: #fff; border: 1px solid #c9cdd1;
        border-radius: 8px; box-shadow: 0 4px 16px rgba(0,0,0,.18); }
      strong { display: block; margin-right: 24px; }
      p { margin: 6px 0 0; overflow-wrap: anywhere; }
      .draft { white-space: pre-wrap; padding: 8px; background: #f3f5f7; border-radius: 4px; }
      button { font: inherit; cursor: pointer; }
      .copy { margin-top: 10px; padding: 4px 12px; }
      .close { position: absolute; top: 8px; right: 8px; border: 0; background: none; padding: 2px 8px; }`;
    const box = document.createElement("div");
    box.className = "box";
    box.setAttribute("role", "status");
    const add = (tag, text, className) => {
      const el = document.createElement(tag);
      el.textContent = text;
      if (className) el.className = className;
      box.append(el);
      return el;
    };
    add("strong", title);
    if (detail) add("p", detail);
    if (draft) {
      add("p", draft, "draft");
      const copy = add("button", "Copy reply", "copy");
      copy.onclick = async () => {
        await navigator.clipboard.writeText(draft);
        copy.textContent = "Copied";
      };
    }
    if (!busy) {
      const close = add("button", "×", "close");
      close.setAttribute("aria-label", "Close");
      close.onclick = () => host.remove();
    }
    root.append(style, box);
    document.body.append(host);
  }

  globalThis.RecruiterPage = { read, insert, panel };
})();
