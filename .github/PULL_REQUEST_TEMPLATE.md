## 改动说明 / Summary

- **解决的问题 / Problem**：
- **最终行为 / Changes**：
- **影响范围 / Impact**（是否涉及数据迁移、UI 协议、Bridge 协议或权限边界）：

## 验证方式 / Verification

- [ ] `npm run format:check`
- [ ] `npm run build`（含 `typecheck` 与前端构建）
- [ ] `npm test`
- [ ] `npm run release:check`
- [ ] （如涉及界面或流程）`npm run test:e2e` 与截图核对
- [ ] （如修改 UI 协议）已运行 `npm run generate:ui` 且无额外生成差异
- [ ] （如修改 Rust / Tauri）`cargo check --manifest-path apps/desktop/src-tauri/Cargo.toml --locked`

## 安全与许可确认

- [ ] 本次提交不包含 `.env`、数据库、真实凭据、个人路径或临时构建产物
- [ ] 若新增依赖或参考第三方代码，已保留原许可并更新 `THIRD_PARTY_NOTICES.md`
