# Repository guidance

- Keep the student UI on the native DeepSeek Harness web application. Add classroom behavior through `student/plugin.mjs`.
- The teacher service owns student approval, conversation-round quotas, optional token quotas, and submission storage.
- Never commit API keys, generated student packages, `classroom.json`, runtime data, `node_modules`, or downloaded Node.js binaries.
- Direct mode deliberately includes the shared teacher API key in the generated student package. Preserve the warning in the teacher UI and generated instructions.
- Run `npm ci --prefix student --ignore-scripts --registry=https://registry.npmjs.org/`, `npm test --prefix student`, JavaScript syntax checks, and `scripts/build-launchers.ps1` before publishing.
