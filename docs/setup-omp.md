# Setup: using omp

[日本語](setup-omp.ja.md) · [한국어](setup-omp.ko.md) · [简体中文](setup-omp.zh-CN.md) · [Using Claude Code instead](setup-claude.md) · [Using Codex instead](setup-codex.md) · [README](../README.md)

How to get ready to use Charakuru with omp. omp reads the kit's `AGENTS.md`. You do not need to install the Skills into omp: each request reads them directly from the kit's `skills/` folder.

## 1. What to install

| | What for |
| --- | --- |
| **Node.js 22 or later** | Runs the app. Install the LTS version from [nodejs.org](https://nodejs.org/). |
| **Blender 5.2 or later** | The agent uses it for bones, swaying parts, expressions and the VRM export. The kit finds it by itself; if it cannot, tell the agent where Blender is. |
| **VRM Add-on for Blender** | Lets Blender handle VRM. Install it from Blender's extensions. |
| **omp** | The agent that does the production work. Images are made with your own image generation. Install it from [oh-my-pi](https://github.com/can1357/oh-my-pi). |
| **A Tripo Studio account** | Making, splitting, texturing and rigging the 3D models (section 2). |

For finishing expressions and for free requests, the agent may look at and operate Blender's screen (Computer Use). If omp offers it, allow it to operate Blender.

## 2. Add the Tripo Studio MCP and sign in

Making, splitting, texturing and rigging the models all go through the Tripo Studio MCP (no browser pages are operated). These steps follow Tripo's official instructions ([Tripo-Studio-MCP](https://github.com/Tripo-Developer/Tripo-Studio-MCP)).

1. Start omp and run this in its input (the `user` scope writes omp's user-level MCP configuration):

   ```text
   /mcp add tripo --scope user --url https://msapi.tripo3d.ai/mcp --transport http
   ```

2. Sign in to your Tripo account in the browser that opens. If no browser opens, run `/mcp add` again. If the server is already added, run `/mcp reauth tripo` in omp.
3. Check the connection with `/mcp list`, or open a new conversation and ask "Use Tripo Studio MCP to list my recent models". A returned list (an empty one is normal for a new account) means it is connected.

You can also edit omp's user-level MCP configuration file directly:

```json
{
  "mcpServers": {
    "tripo": { "type": "http", "url": "https://msapi.tripo3d.ai/mcp" }
  }
}
```

Then run `/mcp reauth tripo` in omp and sign in.

- The Tripo Studio MCP works with your **personal account**. It is separate from team (workspace) assets and from API keys (OpenAPI).
- Generation, Smart UV and texturing use Tripo credits, and some features depend on your plan. If the agent reports a plan or credit problem, check your plan in Tripo Studio. The agent never buys plans or credits.
- Tripo's official Skill (`tripo-studio-mcp`) is not needed (the kit's `tripo-agent-workflow` has the calls and their order).

## 3. How images are made

omp has no built-in image generation, so Charakuru uses "your own image generation" for omp. The app does not show the image choice for omp. When you first request images, omp asks how to make them: you can generate the images and hand them over, or let omp operate a service you name. No extra setup is required.

## 4. Start the app

- Double-click `start-windows.cmd` (Windows) or `start-mac.command` (macOS) in the extracted folder. The app starts and opens in your browser.
  - If it is already running, the same app opens instead of a second one.
  - If the default port is used by another application, the next free port is used.
  - If Node.js is missing or older than 22, the launcher says so and stops.
  - Closing the window that opens with it stops the app.
- **On macOS**: `start-mac.command` extracted from a downloaded ZIP may be blocked the first time ("cannot verify the developer"). In Finder, right-click (Control-click) → **Open**. If it still does not open, run `chmod +x start-mac.command` in Terminal and open it again.
- The first time, the app asks for your agent. Choose **omp**.

## 5. Make a request

1. Open the **kit folder** in omp (the request's command runs in the kit folder).
2. In the app, click a step's request button, then **Copy the request**.
3. Paste it into the omp chat and send it. The agent runs the command in the request, reads the instructions and Skills its output names, and starts working. The app shows the progress.
4. When the agent asks for permission to run commands or use Blender, check what it wants to do and allow it.

If the app is not running, the agent says so and stops. Start the app and send the same request again.
