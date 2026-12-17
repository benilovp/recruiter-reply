const field = (key) => document.getElementById(key);
const { DEFAULTS } = RecruiterRules;

chrome.storage.sync.get(DEFAULTS).then((saved) => {
  for (const key in DEFAULTS) field(key).value = saved[key];
});

document.querySelector("form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const values = {};
  for (const key in DEFAULTS)
    values[key] = field(key).value.trim();
  await chrome.storage.sync.set(values);
  field("status").textContent = "Saved";
});
