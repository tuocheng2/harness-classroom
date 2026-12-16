# Harness Classroom

Harness Classroom adds teacher-managed classroom access to the native DeepSeek Harness web interface. Students use the regular Harness chat, workspace, tools, and project files. A small classroom panel handles name sign-in, teacher approval, usage display, and file submission.

The teacher client runs the classroom service, creates the student distribution ZIP, and provides a simple control page. Students extract the ZIP and open `启动.exe`.

## Requirements

- Windows 10 or 11 for the supplied teacher and student launchers.
- A teacher computer and student computers that can reach each other on the same trusted LAN.
- A DeepSeek API key configured by the teacher.
- For direct mode, students need outbound access to the official DeepSeek API endpoint.

## Build from source

Run PowerShell from this directory:

```powershell
.
scripts\setup.ps1
```

The setup downloads the pinned Node.js runtime, installs the pinned Harness dependencies, and compiles `教师端.exe` and `student\启动.exe`. It requires internet access, npm, and the .NET Framework C# compiler available on standard Windows installations.

For tests after setup:

```powershell
student\node.exe --test teacher\classroom-control\student-gateway.test.mjs teacher\classroom-control\test.mjs
```

## Run a class

1. Double-click `教师端.exe`.
2. In the teacher page, choose the connection mode, model, class API settings, default conversation-round limit, and optional token limit.
3. Add the student roster. The client builds `学生端-课堂版.zip` beside the teacher executable.
4. Send that ZIP to students. Students extract it and double-click `启动.exe`.
5. Students enter their name and the class code. Approve them in the teacher page.
6. Review submitted files in the teacher page.

The teacher executable should stay beside the `student` and `teacher` folders. Distribute only the generated student ZIP to student computers.

## Connection modes

**Teacher gateway** sends model traffic through the teacher computer. Students do not receive the API key. The gateway accepts request bodies up to 300 MiB so long Harness histories are not cut off by a small classroom-specific limit.

**Student direct** sends model traffic from each student computer to DeepSeek's official API. The teacher service issues a preflight approval for each Harness model call and receives usage reports afterward. The teacher client obtains the current model and shared API key while building the student ZIP. The student package contains that key so the local Harness can authenticate directly. Anyone who receives that package can extract the key. Share it only with the intended class and rotate it if the package is exposed.

Conversation rounds are counted once for the same Harness user prompt, even when the agent makes several model calls for that round. Token totals are optional and use usage values reported by DeepSeek. When the provider omits usage, the teacher service cannot calculate an exact token total.

## Data and secrets

- `teacher\data` contains the classroom database and is local runtime data.
- The teacher API key is held in the teacher process and is not written to the repository database.
- Direct-mode student ZIPs contain the shared key in `classroom.json` by design.
- Do not commit classroom ZIPs, API keys, runtime databases, `node_modules`, or downloaded `node.exe` files.

## Project layout

- `teacher\teacher-client.cs` is the Windows teacher launcher and student package builder.
- `teacher\classroom-control` contains the classroom HTTP service, teacher page, and tests.
- `student\student-launcher.cs` starts the local Harness web process.
- `student\launch.mjs` creates the student Harness profile for the selected connection mode.
- `student\plugin.mjs` adds classroom sign-in and direct-mode usage reporting to the Harness page.
- `scripts\setup.ps1` installs dependencies and builds the launchers.

## License

The classroom-specific source is provided under the MIT License. DeepSeek Harness and its bundled dependencies retain their respective licenses.
