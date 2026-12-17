importScripts("rules.js");

const HOST = "com.recruiter_reply.host";

// Runs one RecruiterPage function in the page; frameId null means every frame.
async function inPage(tabId, frameId, method, ...args) {
  const target = frameId == null ? { tabId, allFrames: true } : { tabId, frameIds: [frameId] };
  return chrome.scripting.executeScript({
    target,
    func: (m, a) => globalThis.RecruiterPage?.[m](...a),
    args: [method, args],
  });
}

// An open port, unlike a one-off message, keeps this worker alive while Claude is thinking.
function askClaude(transcript) {
  return new Promise((resolve) => {
    const port = chrome.runtime.connectNative(HOST);
    port.onMessage.addListener((reply) => {
      resolve(reply);
      port.disconnect();
    });
    port.onDisconnect.addListener(() =>
      resolve({ error: `Couldn't reach the local script (${chrome.runtime.lastError?.message || "it closed early"}). Run the installer again.` })
    );
    port.postMessage({ transcript });
  });
}

const TITLES = { ask: "Asking for the missing details", chat: "Agreeing to chat", decline: "Declining politely" };
const NOT_INSERTED = {
  "not-empty": "The text box already has something in it, so I left it alone.",
  changed: "The conversation changed while I was working, so I didn't insert this.",
  "no-composer": "I couldn't find the text box, so copy the reply from here.",
  failed: "LinkedIn didn't accept the text properly. Check the box, or copy the reply from here.",
};

const running = new Set();

async function run(tab) {
  if (!/^https:\/\/www\.linkedin\.com\//.test(tab.url || "") || running.has(tab.id)) return;
  running.add(tab.id);
  const show = (frameId, content) => inPage(tab.id, frameId, "panel", content);
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, files: ["page.js"] });
    const hit = (await inPage(tab.id, null, "read")).find((r) => r.result);
    if (!hit)
      return await show(0, {
        title: "I couldn't read this conversation",
        detail: "Open a conversation, or highlight the recruiter's message and click again.",
      });
    const { frameId, result: convo } = hit;
    if (convo.lastFromMe && !convo.usedSelection)
      return await show(frameId, { title: "Nothing to do", detail: "You sent the last message in this conversation." });

    await show(frameId, { title: "Reading the conversation…", busy: true });
    const reply = await askClaude(convo.transcript);
    if (reply.error) return await show(frameId, { title: "That didn't work", detail: reply.error });

    const templates = await chrome.storage.sync.get(RecruiterRules.DEFAULTS);
    const decision = RecruiterRules.decide(reply.facts, convo, reply.criteria, templates);
    if (!decision.draft)
      return await show(frameId, {
        title: decision.kind === "review" ? "Check this one yourself" : "No reply drafted",
        detail: decision.reason,
      });

    const [{ result: outcome }] = await inPage(tab.id, frameId, "insert", decision.draft, convo.fingerprint);
    const inserted = outcome === "inserted";
    await show(frameId, {
      title: TITLES[decision.kind],
      detail: decision.reason + " " + (inserted ? "Check the reply, then click Send." : NOT_INSERTED[outcome]),
      draft: inserted ? undefined : decision.draft,
    });
  } catch (e) {
    await show(0, { title: "That didn't work", detail: e.message }).catch(() => console.error(e));
  } finally {
    running.delete(tab.id);
  }
}

chrome.action.onClicked.addListener(run);
