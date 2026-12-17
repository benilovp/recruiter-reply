# Recruiter Reply

A Chrome extension that drafts replies to recruiters on LinkedIn. It asks for whatever they left out (job description, salary, location, remote or hybrid), agrees to chat if the role meets your criteria, and politely declines if it doesn't. You always press Send yourself.

When you click, the open conversation is sent to Claude through Claude Code on your machine. The replies come from fixed templates, and your salary criteria stay in a local file that is never sent.

## Example

> **Sarah:** Hi! I have a Staff Engineer role with a leading fintech, hybrid in Boston with a competitive salary. Are you free for a quick call tomorrow?

Click the icon and this appears in the text box:

> Hi Sarah,
>
> Thanks for reaching out! Before we set up a call, could you please share the job description, the salary range and how many days a week are in the office?

## Install

You need Windows or macOS, Node.js and [Claude Code](https://claude.com/claude-code), signed in.

1. Clone or download this repo.
2. Copy `criteria.example.json` to `criteria.json` and set your currency and minimum salaries. `null` means never consider it.
3. In the repo folder, run the installer:
   - Windows: `powershell -ExecutionPolicy Bypass -File .\install.ps1`
   - Mac: `bash install.sh`
4. Open `chrome://extensions` and turn on **Developer mode**.
5. Click **Load unpacked** and select the `RecruiterReply/extension` folder in your home folder.

Open a LinkedIn conversation and click the icon or press **Alt+R** (**Option+R** on a Mac). To change the wording, right-click the icon and choose **Options**.
