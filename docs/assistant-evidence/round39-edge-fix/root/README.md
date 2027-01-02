# #39 合并焦点与 Edge 验收修订：根精确归档

所有者 04667b3c301d231fdfc4f96fdd7a150638eb0bab tree5cf0a08b6f9fce390093735d483524068fb9e0cb。合并两独立分工的冻结产品/测试 local 1e9a798ece1058e76ff14e109c27927743f70f18，tree8288fac477e803bb83aefaf9a40390bd8ea7d242。产品仅 reading-chapters.js 更正焦点世代和按压引用，SHA256 191a9890d2daee5e668faf52608e35c2e15a2f7ffbf4fb1fb71d483ba66b4fa4；Edge反馈修订仅测试/夹具。根独立git archive实际执行所有dist JS语法、Node75/75、跨两分工真实浏览器重点回归6/6（原5px失败、两故障定向、暗色双宽、私人打印/导出）、Python6/6，无失败或跳过。Linux Chromium，未复验Windows。远程完整CI预计75+363+6=444，待实际核对，不把分组重复计数当成全量。
