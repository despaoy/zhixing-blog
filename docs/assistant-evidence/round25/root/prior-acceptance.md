# 第24轮验收基线

- 用户反馈 `fbb30f8787db6e384fc3ddba333e2efcb9a20c54`（仅反馈文件变化）：Windows x64 / Edge 159.0.4402.78 定向 51/51，无跳过，原配额测试先建立两份原数据，冷启动 1 B 实际导入中止、原文不变、缺锁拒绝、恢复后同文件仅新增一篇。用户未重新运行未变的 Node 测试。
- 修订提交 `427e73a75d9e3669bcc929272f31525dec5682a4` 的远程 [CI 53094501615](https://github.com/despaoy/zhixing-blog/actions/runs/53094501615) job 164413343851 成功，日志 56 Node + 233 Chromium + 6 Python = 295/295，0 失败或跳过。两份实际旧版页面同时通过；配额日志确认 `initialCanonicalBytes=263`, `initialLegacyBytes=3133786`, `quotaBytes=1`, `nativeTransactions=[{"event":"abort","error":"QuotaExceededError"}]`, `afterRetryRows=2`。
- 第25轮原始分支 tree `6a213c1d7997613bce34566e943447118ab16692`; 原始本地 Node 56/56 (`baseline-unit.log`)。本轮真实旧版浏览器回归仍用固定 `ad9e87889af92df8cd8299418b0446e15c789783`，tree `425e7ba8e56df9effff46fe61270a35064c93de1`，不跳过。
