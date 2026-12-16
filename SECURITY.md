# Security notes

作者：科学城春蕾学校 · 信息科技李老师 · 许可证：Apache-2.0


- Treat the teacher computer and student LAN as a trusted classroom network. The built-in HTTP service does not provide TLS.
- In teacher-gateway mode, keep the API key on the teacher computer and do not share its local data directory.
- In student-direct mode, the generated student ZIP contains the shared API key. Every recipient can extract it. Use a classroom-specific key with an appropriate spend limit and revoke it if the package leaks.
- Teacher controls in direct mode require the bundled Harness classroom plugin to be running. A student with the shared key can make requests outside that plugin, which the classroom quota cannot observe or block.
- Report suspected key exposure to the teacher and revoke the key in the provider console.
