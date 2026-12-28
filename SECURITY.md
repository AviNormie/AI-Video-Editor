# Security

Please report security problems privately: open the repository's **Security** tab and choose **Report a vulnerability**.
If that button is missing, open an issue that only asks for a private contact, without details.

Fixes go into the latest version on `main`.

## What the editor is meant to guarantee

- The server answers on `127.0.0.1` only and refuses requests coming from other websites.
- Nothing outside `videos/<name>` can be read or written through the page or the MCP connection. Linking a file with `new_project` is the one
  exception: it makes a file that you or your assistant name readable inside that video.
- The MCP connection offers fixed commands. It cannot run arbitrary shell commands and cannot approve a final export.

A coding assistant opened in this folder has whatever access you give it. That is controlled by the assistant's own settings, not by this project.
