# Software Factory for BB

See which threads are running, which machine has the work and where an agent needs help. The floor uses the activity already recorded in your BB. Opening it does not start a job.

![Three active threads on the factory floor](screenshots/floor.png)

## Install

Use BB 0.51 or later with plugin SDK 0.6.255 or later. Find **Software Factory** by NavAIgate in BB Community, or run the command below and review the source when BB prompts you.

```sh
bb plugin install software-factory@bb-community
```

You can also install this version directly from its release tag.

```sh
bb plugin install git:https://github.com/skyremote/bb-plugin-software-factory.git@v0.7.0
```

Choose one installation method. If you already have this version from NavAIgate Console, you’re set. Reload BB after installing. You can turn the plugin off in **Settings → Plugins**.

## Start with the floor

Open **Plugins → Software Factory**. Each numbered station belongs to one active thread. Click a station or its title to inspect the board, or choose **Open thread** to join the conversation. Arrows step through three threads at a time. **List** shows all matching threads together. Pick a machine to narrow the view.

The moving balls show activity. The number in the round window counts running threads. The amber return belt highlights a retry recorded by BB. The station number tells you which thread is involved. The attempt number is shown by the title.

A task marked in progress can belong to a quiet thread. That is why the task count can differ from the running count. Unlinked tasks are shown under **All machines**. A machine that stops reporting shows its last known state when available. This view covers one BB server and the machines it knows about.

## Inspect a follow-up

![A thread board with work in progress, a follow-up and a returned result](screenshots/board.png)

1. In a thread, click **+** on the right and choose **Software Factory**. Leave that tab selected and the floor follows you to the next thread. Switch to another tab or close the panel to stop following.
2. On **Board**, choose the current thread or a workflow phase at the top. **Tasks** lists linked tasks. **Activity** and **Replay** let you trace recorded handovers.
3. Open an item under **Follow-up**. **Add to chat** appends a short request to this thread’s draft. Edit it and press **Send** when you are ready.

![Add an observed failure to the open thread's draft](screenshots/follow-up.png)

You can inspect a result in the overview or a replay. To put it in a message, open the live board in the thread itself. If BB has no recorded explanation for a failure, the draft says what is known and asks for an investigation.

## Data and performance

Software Factory uses BB’s plugin SDK to read the connected machines and open the correct thread or message box. Its server reads activity metadata from the local BB SQLite database in read-only mode. The **Tasks** and **Workflows** plugins add linked tasks and workflow calls when available. The plugin works without either. It uses no external service, telemetry, paid account or model of its own.

Thread titles, provider and model labels, task keys and titles, workflow labels, timestamps, machine names and activity status can be visible in the overview. Use it with people who are allowed to see work across this BB instance. The plugin does not change task state, run commands, retry work or submit messages. BB handles a message in the usual way when you send it.

Both views follow BB’s colour scheme. The factory uses a local image, vector paths and CSS. **Pause** stops the motion and keeps the data current. When you leave a thread board to type, the animation pauses. Click back into the board to resume it. The floor respects reduced motion and stops moving when hidden. The view requests updates only while visible. This plugin relies on the current BB database layout. After a BB upgrade, check the plugin version if a source appears unavailable.

## Build and test

Use Node.js 24 or later, npm and the BB CLI in the plugin directory.

```sh
npm ci
npm test
npm run check
npm run build
```

The build regenerates the embedded board and the shared photo module before it compiles the BB plugin. The screenshots use an isolated workspace with example tasks. Your installation shows your own activity.

[Licence](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md) · [NavAIgate](https://navaigate.dev)
