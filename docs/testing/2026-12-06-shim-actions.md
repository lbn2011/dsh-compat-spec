# 2026-12-06 · Shim 的 GitHub Actions 实测

**整体失败，13 批中 12 批通过。** 两版真实 std 探针、scoped shim、全部 115 个 `src/test` 用例、schema 同步与已实现的 conformance 向量均通过。跨仓集成 4 项中 1 项失败。[Actions run 47561107844](https://github.com/lbn2011/dsh-compat-spec/actions/runs/47561107844) · [逐批日志](https://github.com/lbn2011/dsh-compat-spec/actions/runs/47561107844/job/145802345953)

事件为 `push`，分支 `ci/shim-20261206`，受测提交 `0061725f50a6037cd0e0136df8d815ec5dc7ac98`，父提交为远端 main `2698e8a3e8ea3447fe58a0cda36a9a7a14c6cdb2`。带 `slot` 的正式校验器、schema、向量及相应回归按需取自本地 spec `aa94996ee782c27ae29c084262d73e34219c37d1`。std 适配器、探针和研究夹具来自该本地工作目录。推送前按路径清单核对 27 个文件，保留原始断言，未纳入既有文档、整段提交或其他研究项目。本机仅准备和读取记录，执行环境为 GitHub `ubuntu-24.04`、Node `v24.13.0`。

## 资源与结果

全部 13 批串行，每批独立 transient service，实际 unit 名为 `shim-47561107844-1-<批次>.service`。每批进入 payload 前从 `/proc/self/cgroup` 定位 `/system.slice/<unit>`，在 cgroup v2 中读回 `memory.max=402653184`、`memory.swap.max=0`、`pids.max=32`、`cpu.max=50000 100000`。systemd 对同一 unit 的 `RuntimeMaxUSec` 读回 `2min`。Node 老生代设为 192 MiB。[限制及断言](../../scripts/shim-ci/bounded.sh) · [批次命令](../../.github/workflows/shim-ci.yml)

| 批次 | rc | 实测 |
|---|---:|---|
| admission-evidence | 0 | 43/43 |
| conformance | 0 | 11/11 |
| package | 0 | 8/8 |
| revisions | 0 | 12/12 |
| schema | 0 | 11/11 |
| std-manifest | 0 | 4/4，通过包子路径加载 |
| validate | 0 | 26/26 |
| scoped | 0 | 1/1，目标得到 adapted 入口，对照保持 native，子路径保持 extra，注销后新导入保持 native |
| schema-sync | 0 | 发布 schema 同步 |
| corpus | 0 | 46 个已实现向量全部通过，另外 4 个结构向量未实现 |
| std-a | 0 | 合法注册、无效嵌套版本、注销后的未知扩展三项断言通过 |
| std-b | 0 | 同上 |
| integration | 1 | 3 通过、1 失败、0 跳过 |

## 两版 std 的入口指纹

各自检出固定 SHA，用 Node 的 `stripTypeScriptTypes` 转译本提交的 core 和 manifest 源码，保留包导出及同提交 core 依赖。随后加载实际 JS 入口，运行同一份[探针](../../tools/verify-std-manifest.mjs)。覆盖的是源码转译后的运行行为，不涵盖上游发行打包流程。下表入口相对 `file:///home/runner/work/dsh-compat-spec/dsh-compat-spec/`。

| std SHA | 入口 | JS SHA-256 |
|---|---|---|
| `37e9c35b953f0dccaad089df6e68e4f00daae7bd` | `inputs/std-a/packages/manifest/lib/index.js` | `6466cec76676f28f4450a75c653708d4df885f48623c857d113c084edc2797d4` |
| `c99b7e7b4c8542482f1710e99bc696f520fbd8d5` | `inputs/std-b/packages/manifest/lib/index.js` | `0957d22af022fec97f7049a7bf5ded218aba48d60c6b9f573ffd675cb538e6ac` |

## 唯一失败及复测条件

`every declaration the kit renders is accepted by this validator` 报 `rendered 3 templates`。公开 kit `77be50b27c46be7631b7b1151ceae08cb3a4edba` 的三个模板均已渲染并通过声明校验，随后用例要求至少六个模板而失败。缺少 `host-test-driver`、`client-slot`、`combined`。`git ls-remote` 只列出 main 和指向同一提交的发行标签。包含所需模板的本地 kit 提交 `3d727dee9881c63775fe220b096b9ea468747b53` 经 GitHub commits API 查询返回 HTTP 422。待 kit 仓提供对应可检出的 revision 后，更新工作流的 kit pin 并按原断言复测。[正式断言](../../tests/integration/declaration-contract.test.js#L116-L119) · [公开模板目录](https://github.com/lbn2011/dsh-plugin-kit/tree/77be50b27c46be7631b7b1151ceae08cb3a4edba/templates)
