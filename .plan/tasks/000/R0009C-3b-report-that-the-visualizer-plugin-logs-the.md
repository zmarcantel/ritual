---
id: R0009C
title: Report that the Visualizer plugin logs the password
kind: task
status: dropped
parent: R0004F
labels: [decaid]
---

# R0009C: Report that the Visualizer plugin logs the password

Decaid's Visualizer plugin writes the Visualizer password to the log when it checks a login. It's only written when Decaid's log level is `FINEST` or `ALL`, and the default is `INFO`.

Found by reading version 1.5.11 of the plugin, on Decaid's `main` at `8756ab9` (2026-12-29). We haven't made it happen on a real Decaid. We found no report of it. The nearest is [decaid#1149](https://github.com/decentespresso/decaid/issues/1149), which wants the app to use this same check when somebody saves their login, and asks to keep secrets out of logs.

## Draft

**Visualizer plugin: `verifyCredentials` logs the password in plain text**

> The bundled Visualizer plugin (1.5.11) logs the whole request body when it checks a login, including the password:
>
> - `__httpRequestHandler`, endpoint `verifyCredentials`: ``log(`verifying ${JSON.stringify(request.body)}`)``
> - `checkCredentials`: ``log(`checking creds: ${JSON.stringify(body)}`)``
>
> Decaid logs plugin messages at `FINEST`, so this only reaches the log when the log level is `FINEST` or `ALL`. That's what somebody would choose to look into a problem with a plugin. The password is then:
>
> - in `log.txt`,
> - in the answer to `GET /api/v1/logs`, for anything that can reach port 8080,
> - in logs that are attached to feedback. `_scrubSensitive` in `feedback_service.dart` takes out serial numbers and GitHub tokens, but isn't told about this password.
>
> Nothing in Decaid itself seems to call this endpoint yet, but a skin or plugin can, and #1149 proposes to.
>
> **Suggested fix:** log only that a check started and whether it worked, and never the body.
>
> Found by reading the code on `main` at `8756ab9`. We haven't reproduced it on a device.

## Before reporting

- @zach approves the text, and where it goes. Decaid's repository takes private security reports, which suits a password better than a public issue.
- See that it's still there in the newest Decaid.

## Done when

- It's reported, and this links to it.

## Notes

Dropped on 2026-12-29: The password only reaches the log when Decaid's log level is FINEST or ALL. @zach decided on 2026-12-29 that this is too unusual to report.
